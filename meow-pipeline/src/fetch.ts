import { resolve4 } from 'dns/promises';

const PRIVATE_RANGES = [
  [ipToNum('10.0.0.0'), ipToNum('10.255.255.255')],
  [ipToNum('172.16.0.0'), ipToNum('172.31.255.255')],
  [ipToNum('192.168.0.0'), ipToNum('192.168.255.255')],
  [ipToNum('127.0.0.0'), ipToNum('127.255.255.255')],
  [ipToNum('169.254.0.0'), ipToNum('169.254.255.255')],
];

function ipToNum(ip: string): number {
  return ip.split('.').reduce((n, o) => (n << 8) | (+o), 0) >>> 0;
}

function isPrivateIp(ip: string): boolean {
  const n = ipToNum(ip);
  return PRIVATE_RANGES.some(([s, e]) => n >= s && n <= e);
}

export class SafeFetchError extends Error {
  constructor(public reason: string, message: string) {
    super(message);
    this.name = 'SafeFetchError';
  }
}

export async function ssrfCheck(domain: string): Promise<void> {
  const ips = await resolve4(domain);
  if (!ips || ips.length === 0) throw new SafeFetchError('dns_failed', `Could not resolve ${domain}`);
  if (isPrivateIp(ips[0])) throw new SafeFetchError('ssrf_blocked', `Private IP ${ips[0]} blocked for ${domain}`);
}

let lastReq = 0;

export async function politeDelay(): Promise<void> {
  const jitter = 300 + Math.random() * 500;
  const elapsed = Date.now() - lastReq;
  if (elapsed < jitter) await new Promise(r => setTimeout(r, jitter - elapsed));
  lastReq = Date.now();
}

export const USER_AGENT = 'MeowBot/1.0 (+https://github.com/DataIncluderProjects)';

const MAX_BODY = 2 * 1024 * 1024;

export async function safeFetch(url: string, options?: RequestInit & { maxBytes?: number }): Promise<Response> {
  await politeDelay();

  const maxBytes = options?.maxBytes ?? MAX_BODY;

  const res = await fetch(url, {
    ...options,
    signal: options?.signal ?? AbortSignal.timeout(10000),
    headers: {
      'User-Agent': USER_AGENT,
      ...(options?.headers as Record<string, string>),
    },
  });

  const origText = res.text.bind(res);
  res.text = async () => {
    const cl = res.headers.get('content-length');
    if (cl && +cl > maxBytes) throw new SafeFetchError('response_too_large', `Content-Length ${cl} exceeds ${maxBytes} limit`);

    const reader = res.body?.getReader();
    if (!reader) return origText();

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) { reader.cancel(); throw new SafeFetchError('response_too_large', `Response exceeded ${maxBytes} byte limit`); }
      chunks.push(value);
    }
    return new TextDecoder().decode(Buffer.concat(chunks));
  };

  return res;
}

const robotsCache = new Map<string, { allowed: boolean; at: number }>();
const ROBOTS_TTL = 3600_000;

export async function isRobotsAllowed(domain: string, path: string): Promise<boolean> {
  const key = `${domain}:${path}`;
  const cached = robotsCache.get(key);
  if (cached && Date.now() - cached.at < ROBOTS_TTL) return cached.allowed;

  try {
    const res = await fetch(`https://${domain}/robots.txt`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) { robotsCache.set(key, { allowed: true, at: Date.now() }); return true; }
    const text = await res.text();
    const lines = text.split('\n').map(l => l.trim().toLowerCase());
    let matchingUa = false;
    for (const line of lines) {
      if (line.startsWith('user-agent:')) {
        const ua = line.split(':')[1]?.trim() || '';
        matchingUa = ua === '*' || ua === 'meowbot';
      } else if (matchingUa && line.startsWith('disallow:')) {
        const rule = line.substring(9).trim();
        if (rule === '' || rule === '/') { robotsCache.set(key, { allowed: false, at: Date.now() }); return false; }
        if (path.startsWith(rule.replace(/\*$/, ''))) { robotsCache.set(key, { allowed: false, at: Date.now() }); return false; }
      }
    }
    robotsCache.set(key, { allowed: true, at: Date.now() });
    return true;
  } catch {
    return true;
  }
}

export function classifyError(err: unknown): string {
  if (err instanceof SafeFetchError) return err.reason;
  const msg = String(err);
  if (/timeout|abort/i.test(msg)) return 'timeout';
  if (/dns|resolve|enotfound|eai_again/i.test(msg)) return 'dns_failed';
  if (/fetch|network|econnrefused|econnreset|socket/i.test(msg)) return 'http_error';
  if (/parse|json|cheerio|syntax/i.test(msg)) return 'parse_error';
  return 'unknown';
}

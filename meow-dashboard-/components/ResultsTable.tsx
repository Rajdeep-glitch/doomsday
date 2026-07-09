'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { ExternalLink, Globe, Info, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';

export interface CompanyResult {
  domain: string;
  name: string | null;
  industry: string | null;
  country: string | null;
  countrySource?: string | null;
  state: string | null;
  confidence: number;
  confidenceTier?: 'Verified' | 'Likely' | 'Low';
  corroboratedSources?: number;
  sourceType: string;
  detectedAt?: string;
  logoUrl?: string;
}

interface ResultsTableProps {
  results: CompanyResult[];
  loading: boolean;
  techName: string;
  totalCount?: number;
  showAll?: boolean;
  onToggleShowAll?: () => void;
  page?: number;
  limit?: number;
  onPageChange?: (page: number) => void;
}

/** Format an ISO timestamp as "X days ago" / "X weeks ago" etc. */
function relativeTime(isoDate: string | undefined): string {
  if (!isoDate) return '—';
  const diff = Date.now() - new Date(isoDate).getTime();
  const secs = Math.floor(diff / 1000);
  if (secs < 60) return 'just now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days !== 1 ? 's' : ''} ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} week${weeks !== 1 ? 's' : ''} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months !== 1 ? 's' : ''} ago`;
  const years = Math.floor(days / 365);
  return `${years} year${years !== 1 ? 's' : ''} ago`;
}

/* ─── Country flag helper ────────────────────────────────────── */
const COUNTRY_FLAGS: Record<string, string> = {
  'United States': '🇺🇸', 'India': '🇮🇳', 'United Kingdom': '🇬🇧', 'Germany': '🇩🇪',
  'Canada': '🇨🇦', 'Australia': '🇦🇺', 'France': '🇫🇷', 'Netherlands': '🇳🇱',
  'Singapore': '🇸🇬', 'Brazil': '🇧🇷', 'Japan': '🇯🇵', 'China': '🇨🇳',
  'Israel': '🇮🇱', 'Sweden': '🇸🇪', 'Norway': '🇳🇴', 'Finland': '🇫🇮',
  'Denmark': '🇩🇰', 'Ireland': '🇮🇪', 'Switzerland': '🇨🇭', 'Spain': '🇪🇸',
  'Italy': '🇮🇹', 'Poland': '🇵🇱', 'Portugal': '🇵🇹', 'Czech Republic': '🇨🇿',
  'Mexico': '🇲🇽', 'South Korea': '🇰🇷', 'Argentina': '🇦🇷', 'Chile': '🇨🇱',
  'New Zealand': '🇳🇿', 'Unknown': '🌐',
};

function countryFlag(country: string) {
  return COUNTRY_FLAGS[country] ?? '🌐';
}

function getTierStyle(tier: 'Verified' | 'Likely' | 'Low' | undefined, confidence: number) {
  const t = tier ?? (confidence >= 90 ? 'Verified' : confidence >= 70 ? 'Likely' : 'Low');
  switch (t) {
    case 'Verified':
      return { color: '#4ade80', bg: 'rgba(74,222,128,0.12)', border: 'rgba(74,222,128,0.3)', icon: '✦' };
    case 'Likely':
      return { color: '#60a5fa', bg: 'rgba(96,165,250,0.12)', border: 'rgba(96,165,250,0.3)', icon: '◆' };
    default:
      return { color: 'var(--text-muted)', bg: 'rgba(255,255,255,0.04)', border: 'rgba(255,255,255,0.1)', icon: '◇' };
  }
}

function TierBadge({ tier, confidence }: { tier?: 'Verified' | 'Likely' | 'Low'; confidence: number }) {
  const effectiveTier = tier ?? (confidence >= 90 ? 'Verified' : confidence >= 70 ? 'Likely' : 'Low');
  const style = getTierStyle(effectiveTier, confidence);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{
        fontSize: 11, fontWeight: 700, color: style.color,
        background: style.bg, border: `1px solid ${style.border}`,
        padding: '3px 9px', borderRadius: 100, letterSpacing: '0.04em',
        display: 'inline-flex', alignItems: 'center', gap: 4,
      }}>
        <span style={{ fontSize: 8 }}>{style.icon}</span>
        {effectiveTier}
      </span>
      <span style={{
        fontSize: 10, fontWeight: 600, color: style.color, opacity: 0.75,
        fontFamily: 'JetBrains Mono, monospace',
      }}>
        {confidence}
      </span>
    </div>
  );
}

/* ─── Country Source Badge ──────────────────────────────────── */
const SOURCE_CONFIG: Record<string, { tier: string; message: string; color: string; bg: string; border: string; icon: string }> = {
  uk_companies_house: {
    tier: 'Verified',
    message: "Verified via UK Companies House official company registry — reflects the company's registered address.",
    color: '#4ade80', bg: 'rgba(74,222,128,0.12)', border: 'rgba(74,222,128,0.3)', icon: '✓',
  },
  france_sirene: {
    tier: 'Verified',
    message: "Verified via France Sirene official company registry — reflects the company's registered address.",
    color: '#4ade80', bg: 'rgba(74,222,128,0.12)', border: 'rgba(74,222,128,0.3)', icon: '✓',
  },
  swiss_zefix: {
    tier: 'Verified',
    message: "Verified via Swiss Zefix official company registry — reflects the company's registered address.",
    color: '#4ade80', bg: 'rgba(74,222,128,0.12)', border: 'rgba(74,222,128,0.3)', icon: '✓',
  },
  cctld: {
    tier: 'Inferred',
    message: 'Inferred from country-code domain — generally reliable but not independently verified.',
    color: '#60a5fa', bg: 'rgba(96,165,250,0.12)', border: 'rgba(96,165,250,0.3)', icon: '◇',
  },
  whois: {
    tier: 'Inferred',
    message: 'From domain registration records — may reflect registrar location rather than company headquarters in some cases.',
    color: '#60a5fa', bg: 'rgba(96,165,250,0.12)', border: 'rgba(96,165,250,0.3)', icon: '◇',
  },
  ip_geolocation: {
    tier: 'Estimated',
    message: 'Estimated from server location, not company headquarters — may reflect a cloud hosting region or CDN node rather than where the company is actually based.',
    color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.3)', icon: '⚠',
  },
};

function CountrySourceBadge({ source }: { source: string }) {
  const [hovered, setHovered] = useState(false);
  const cfg = SOURCE_CONFIG[source];
  if (!cfg) return null;
  return (
    <span
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 12,
        height: 12,
        borderRadius: '50%',
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        color: cfg.color,
        fontSize: 7,
        fontWeight: 'bold',
        cursor: 'help',
        marginLeft: 6,
        lineHeight: 1,
      }}
    >
      {cfg.icon}
      {hovered && (
        <span style={{
          position: 'absolute',
          bottom: '140%',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 260,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-default)',
          borderRadius: 'var(--radius-sm)',
          padding: '8px 10px',
          fontSize: 11,
          color: 'var(--text-secondary)',
          lineHeight: 1.4,
          boxShadow: 'var(--shadow-md)',
          zIndex: 50,
          pointerEvents: 'none',
          whiteSpace: 'normal',
          textAlign: 'left',
          fontWeight: 'normal',
        }}>
          <strong style={{ color: cfg.color, display: 'block', marginBottom: 3, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {cfg.icon} {cfg.tier}
          </strong>
          {cfg.message}
        </span>
      )}
    </span>
  );
}

/* ─── Evidence Popover (Purely summary/metadata, no snippet/URL) ─── */
interface EvidencePopoverProps {
  company: CompanyResult;
  techName: string;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}

function EvidencePopover({ company, techName, anchorRef, onClose }: EvidencePopoverProps) {
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!anchorRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    const pw = 280;
    const ph = 150;
    let left = rect.left + window.scrollX;
    let top = rect.bottom + window.scrollY + 6;
    if (left + pw > window.innerWidth + window.scrollX - 12) {
      left = window.innerWidth + window.scrollX - pw - 12;
    }
    if (rect.bottom + ph > window.innerHeight) {
      top = rect.top + window.scrollY - ph - 6;
    }
    setPos({ top, left });
  }, [anchorRef]);

  const style = getTierStyle(company.confidenceTier, company.confidence);

  return (
    <div
      ref={popoverRef}
      onMouseLeave={onClose}
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        width: 280,
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-default)',
        borderRadius: 'var(--radius-md)',
        boxShadow: 'var(--shadow-lg)',
        zIndex: 9999,
        padding: '12px 14px',
        fontSize: 12,
        color: 'var(--text-secondary)',
      }}
    >
      <div style={{ marginBottom: 12 }}>
        <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: 13 }}>
          {techName}
        </span>
        <span style={{ color: 'var(--text-muted)', marginLeft: 6, fontFamily: 'JetBrains Mono, monospace', fontSize: 11 }}>
          @ {company.domain}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--text-muted)' }}>Confidence:</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{
              fontSize: 9, fontWeight: 700, color: style.color,
              background: style.bg, border: `1px solid ${style.border}`,
              padding: '1px 6px', borderRadius: 100,
            }}>{company.confidenceTier || 'Verified'}</span>
            <span style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 600 }}>{company.confidence}%</span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--text-muted)' }}>Signals:</span>
          <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
            {company.corroboratedSources && company.corroboratedSources > 1
              ? `${company.corroboratedSources} independent signals`
              : '1 direct signal'}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--text-muted)' }}>Detection Source:</span>
          <span style={{ textTransform: 'uppercase', fontSize: 9, fontWeight: 700, color: 'var(--accent-amber)', background: 'var(--accent-amber-bg)', padding: '1px 6px', borderRadius: 100 }}>
            {company.sourceType}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--text-muted)' }}>Last Detected:</span>
          <span style={{ fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-primary)' }}>
            {relativeTime(company.detectedAt)}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ─── Hoverable Cell ─────────────────────────────────────────── */
function HoverableCell({
  company, techName, children,
}: { company: CompanyResult; techName: string; children: React.ReactNode }) {
  const [showPopover, setShowPopover] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const enterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseEnter = useCallback(() => {
    if (leaveTimer.current) { clearTimeout(leaveTimer.current); leaveTimer.current = null; }
    enterTimer.current = setTimeout(() => {
      setShowPopover(true);
    }, 200);
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (enterTimer.current) { clearTimeout(enterTimer.current); enterTimer.current = null; }
    leaveTimer.current = setTimeout(() => setShowPopover(false), 150);
  }, []);

  return (
    <div
      ref={anchorRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{ display: 'inline-flex', cursor: 'default' }}
    >
      {children}
      {showPopover && (
        <EvidencePopover
          company={company}
          techName={techName}
          anchorRef={anchorRef}
          onClose={() => setShowPopover(false)}
        />
      )}
    </div>
  );
}

/* ─── Company Logo with local fallback ──────────────────────── */
function CompanyLogo({ domain, name, logoUrl }: { domain: string; name: string | null; logoUrl?: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const cleanName = name || domain.split('.')[0];
  const initials = cleanName.slice(0, 2).toUpperCase();

  if (logoUrl && !imgFailed) {
    return (
      <img
        src={logoUrl}
        alt={name || domain}
        width={28} height={28}
        onError={() => setImgFailed(true)}
        style={{ borderRadius: 6, objectFit: 'contain', background: 'var(--bg-elevated)', flexShrink: 0 }}
      />
    );
  }

  let hash = 0;
  const cleanDomain = domain.split('.')[0];
  for (let i = 0; i < cleanDomain.length; i++) hash = cleanDomain.charCodeAt(i) + ((hash << 5) - hash);
  const hue = ((hash % 360) + 360) % 360;

  return (
    <div style={{
      width: 28, height: 28, borderRadius: 6,
      background: `hsl(${hue}, 40%, 25%)`,
      border: `1px solid hsl(${hue}, 40%, 35%)`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 10, fontWeight: 700, color: `hsl(${hue}, 80%, 75%)`,
      fontFamily: 'JetBrains Mono, monospace', flexShrink: 0
    }}>
      {initials}
    </div>
  );
}

/* ─── CompanyRow ──────────────────────────────────────────────── */
function CompanyRow({ company, techName }: { company: CompanyResult; techName: string }) {
  const country = company.country ?? 'Unknown';
  const flag = countryFlag(country);
  const relTime = relativeTime(company.detectedAt);
  return (
    <tr
      style={{ borderBottom: '1px solid var(--border-subtle)', transition: 'background 0.1s ease' }}
      onMouseEnter={e => (e.currentTarget as HTMLTableRowElement).style.background = 'var(--bg-hover)'}
      onMouseLeave={e => (e.currentTarget as HTMLTableRowElement).style.background = 'transparent'}
    >
      {/* Logo */}
      <td style={{ padding: '14px 16px', width: 60 }}>
        <CompanyLogo domain={company.domain} name={company.name} logoUrl={company.logoUrl} />
      </td>

      {/* Domain / Company Name */}
      <td style={{ padding: '14px 8px' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Link href={`/company/${company.domain}`}
              style={{
                color: 'var(--accent-blue)', fontWeight: 700, fontSize: 14, textDecoration: 'none',
                fontFamily: 'JetBrains Mono, monospace', transition: 'color 0.15s ease',
              }}
              onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)'}
              onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = 'var(--accent-blue)'}
            >
              {company.domain}
            </Link>
            <a href={`https://${company.domain}`} target="_blank" rel="noopener noreferrer"
              style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', transition: 'color 0.15s' }}
              onMouseEnter={e => (e.currentTarget as HTMLAnchorElement).style.color = 'var(--text-secondary)'}
              onMouseLeave={e => (e.currentTarget as HTMLAnchorElement).style.color = 'var(--text-muted)'}
            >
              <ExternalLink size={10} />
            </a>
          </div>
          {company.name && (
            <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              {company.name}
            </span>
          )}
        </div>
      </td>

      {/* Country (flag + name + source badge) */}
      <td style={{ padding: '14px 8px' }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <span style={{ fontSize: 16, lineHeight: 1, marginRight: 6 }}>{flag}</span>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{country}</span>
          {company.countrySource && <CountrySourceBadge source={company.countrySource} />}
        </div>
      </td>

      {/* Confidence tier — hoverable */}
      <td style={{ padding: '14px 8px' }}>
        <HoverableCell company={company} techName={techName}>
          <TierBadge tier={company.confidenceTier} confidence={company.confidence} />
        </HoverableCell>
      </td>

      {/* Detected at */}
      <td style={{ padding: '14px 8px', whiteSpace: 'nowrap' }}>
        <span title={company.detectedAt ? new Date(company.detectedAt).toLocaleString() : ''}
          style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
          {relTime}
        </span>
      </td>

      {/* Source type — hoverable */}
      <td style={{ padding: '14px 16px 14px 8px' }}>
        <HoverableCell company={company} techName={techName}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{
              fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em',
              color: 'var(--text-muted)', background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)', padding: '2px 7px', borderRadius: 100,
            }}>
              {company.sourceType}
            </span>
            {company.corroboratedSources && company.corroboratedSources > 1 && (
              <span title={`Confirmed via ${company.corroboratedSources} sources`} style={{
                fontSize: 9, fontWeight: 700, color: '#4ade80', background: 'rgba(74,222,128,0.1)',
                border: '1px solid rgba(74,222,128,0.25)', padding: '1px 5px', borderRadius: 100,
              }}>
                {company.corroboratedSources}×
              </span>
            )}
          </div>
        </HoverableCell>
      </td>
    </tr>
  );
}

/* ─── Skeletons ───────────────────────────────────────────────── */
function SkeletonRow() {
  return (
    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
      <td style={{ padding: '14px 16px', width: 60 }}>
        <div className="skeleton" style={{ width: 28, height: 28, borderRadius: 6 }} />
      </td>
      <td style={{ padding: '14px 8px' }}>
        <div className="skeleton" style={{ width: 140, height: 14, marginBottom: 6 }} />
        <div className="skeleton" style={{ width: 90, height: 11 }} />
      </td>
      <td style={{ padding: '14px 8px' }}><div className="skeleton" style={{ width: 100, height: 13 }} /></td>
      <td style={{ padding: '14px 8px' }}><div className="skeleton" style={{ width: 72, height: 22, borderRadius: 100 }} /></td>
      <td style={{ padding: '14px 8px' }}><div className="skeleton" style={{ width: 60, height: 12 }} /></td>
      <td style={{ padding: '14px 16px 14px 8px' }}><div className="skeleton" style={{ width: 60, height: 20, borderRadius: 100 }} /></td>
    </tr>
  );
}

function DisclaimerBadge() {
  const [show, setShow] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShow(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <button type="button"
        onClick={() => setShow(s => !s)}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 4,
          fontSize: 11, color: 'var(--text-muted)', background: 'none',
          border: '1px solid var(--border-subtle)', borderRadius: 100,
          padding: '3px 10px', cursor: 'pointer', fontFamily: 'inherit',
          transition: 'all 0.15s ease',
        }}
        onMouseEnter={e => {
          e.currentTarget.style.borderColor = 'var(--border-strong)';
          e.currentTarget.style.color = 'var(--text-secondary)';
        }}
        onMouseLeave={e => {
          e.currentTarget.style.borderColor = 'var(--border-subtle)';
          e.currentTarget.style.color = 'var(--text-muted)';
        }}
      >
        <Info size={11} /> About confidence
      </button>
      {show && (
        <div style={{
          position: 'absolute', bottom: '130%', left: '50%', transform: 'translateX(-50%)',
          width: 260, background: 'var(--bg-elevated)', border: '1px solid var(--border-default)',
          borderRadius: 'var(--radius-md)', padding: '12px 14px', fontSize: 12,
          color: 'var(--text-secondary)', lineHeight: 1.55, boxShadow: 'var(--shadow-lg)',
          zIndex: 1000,
        }}>
          <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: 4 }}>Confidence explained</strong>
          <p style={{ margin: 0 }}>
            Confidence reflects the likelihood of technology usage based on detected signals (job posts, DNS records, HTTP headers) — not confirmed vendor relationships.
          </p>
          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span style={{ color: '#4ade80', fontSize: 11 }}>✦ <strong>Verified</strong> — 90+: DNS/MX record or 3+ sources</span>
            <span style={{ color: '#60a5fa', fontSize: 11 }}>◆ <strong>Likely</strong> — 70–89: 2 hits or 1 strong context</span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Main Export ─────────────────────────────────────────────── */
export function ResultsTable({
  results, loading, techName, totalCount = 0, showAll, onToggleShowAll,
  page = 1, limit = 25, onPageChange
}: ResultsTableProps) {
  if (loading) {
    return (
      <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)' }}>
          <div className="skeleton" style={{ width: 200, height: 16 }} />
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <tbody>{Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}</tbody>
        </table>
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <div style={{
        background: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border-subtle)', padding: '48px 24px', textAlign: 'center',
      }}>
        <Globe size={36} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
          No companies found using <strong style={{ color: 'var(--text-secondary)' }}>{techName}</strong> with the current filters.
        </p>
      </div>
    );
  }

  // Handle counts & toggle label
  let countText = `${results.length} results`;
  let toggleLink = null;

  if (totalCount > 0) {
    const verifiedCount = results.filter(r => r.confidence >= 70).length;
    if (!showAll && totalCount > results.length) {
      countText = `${results.length} of ${totalCount} shown (Verified only)`;
      toggleLink = (
        <button
          onClick={onToggleShowAll}
          style={{
            background: 'none', border: 'none', color: 'var(--accent-blue)',
            fontSize: 11, fontWeight: 600, cursor: 'pointer', textDecoration: 'underline',
            padding: 0, marginLeft: 8, fontFamily: 'inherit'
          }}
        >
          Show all
        </button>
      );
    } else if (showAll && totalCount > verifiedCount) {
      countText = `${results.length} of ${totalCount} shown`;
      toggleLink = (
        <button
          onClick={onToggleShowAll}
          style={{
            background: 'none', border: 'none', color: 'var(--accent-blue)',
            fontSize: 11, fontWeight: 600, cursor: 'pointer', textDecoration: 'underline',
            padding: 0, marginLeft: 8, fontFamily: 'inherit'
          }}
        >
          Show verified only
        </button>
      );
    }
  }

  const totalPages = Math.ceil(totalCount / limit);
  const hasNext = page < totalPages;
  const hasPrev = page > 1;

  return (
    <div className="animate-fade-in-up" style={{
      background: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)',
      border: '1px solid var(--border-subtle)', overflow: 'hidden',
      display: 'flex', flexDirection: 'column',
    }}>
      {/* Table header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
            Companies using{' '}<span style={{ color: 'var(--accent-blue)' }}>{techName}</span>
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center' }}>
            <span style={{
              fontSize: 11, fontWeight: 700, background: 'var(--accent-blue-bg)',
              color: 'var(--accent-blue)', padding: '2px 8px', borderRadius: 100,
            }}>
              {countText}
            </span>
            {toggleLink}
          </div>
          <DisclaimerBadge />
        </div>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Sorted by confidence ↓</span>
      </div>

      {/* Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              {['Logo', 'Company', 'Country', 'Confidence', 'Detected', 'Source'].map((h, i) => (
                <th key={i} style={{
                  padding: i === 0 ? '10px 16px' : '10px 8px', paddingRight: i === 5 ? 16 : 8,
                  textAlign: 'left', fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
                  letterSpacing: '0.06em', color: 'var(--text-muted)', whiteSpace: 'nowrap',
                }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => (
              <CompanyRow key={`${r.domain}-${i}`} company={r} techName={techName} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls footer */}
      {onPageChange && totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 20px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-elevated)',
          }}
        >
          <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
            Page {page} of {totalPages} ({totalCount} total)
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              disabled={!hasPrev}
              onClick={() => onPageChange(page - 1)}
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontSize: 12, fontWeight: 600, padding: '6px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-default)',
                background: hasPrev ? 'var(--bg-surface)' : 'transparent',
                color: hasPrev ? 'var(--text-primary)' : 'var(--text-muted)',
                cursor: hasPrev ? 'pointer' : 'not-allowed',
                opacity: hasPrev ? 1 : 0.5,
                fontFamily: 'inherit',
                transition: 'all 0.15s ease',
              }}
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              disabled={!hasNext}
              onClick={() => onPageChange(page + 1)}
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontSize: 12, fontWeight: 600, padding: '6px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-default)',
                background: hasNext ? 'var(--bg-surface)' : 'transparent',
                color: hasNext ? 'var(--text-primary)' : 'var(--text-muted)',
                cursor: hasNext ? 'pointer' : 'not-allowed',
                opacity: hasNext ? 1 : 0.5,
                fontFamily: 'inherit',
                transition: 'all 0.15s ease',
              }}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

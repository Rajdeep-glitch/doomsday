"""
core/constants.py
-----------------
System-wide constants. No imports from other application layers.
"""

# ── Network ────────────────────────────────────────────────────────────────────
DEFAULT_REQUEST_TIMEOUT_S: float = 10.0
ROBOTS_TXT_TIMEOUT_S: float = 3.0
DNS_TIMEOUT_S: float = 5.0
MAX_RESPONSE_BYTES: int = 2 * 1024 * 1024        # 2 MB safety cap on response bodies

# ── Politeness / rate-limit ────────────────────────────────────────────────────
MIN_DELAY_MS: int = 300                            # minimum inter-request delay per domain
MAX_JITTER_MS: int = 500                           # random jitter on top of MIN_DELAY_MS
ROBOTS_TTL_S: int = 3_600                          # cache robots.txt for 1 hour

# ── Detection scoring ──────────────────────────────────────────────────────────
CONFIDENCE_BASE: int = 60                          # score awarded on first keyword hit
CONFIDENCE_KEYWORD_BONUS: int = 15                 # extra per additional distinct keyword hit
CONFIDENCE_CAP_PER_JOB: int = 95                  # ceiling within a single job post
CONFIDENCE_TITLE_MULTIPLIER: float = 1.2           # boost when tech appears in job title
CONFIDENCE_DECAY: float = 0.5                      # weight decay for older evidence items
CONFIDENCE_DIRECT_DETECTION: int = 90              # score for DNS / HTTP-header detections
MAX_EVIDENCE_ITEMS: int = 5                        # evidence records kept per detection

# ── Idempotency ────────────────────────────────────────────────────────────────
DEDUPE_TEXT_CHARS: int = 500                       # prefix of job text used for SHA-256 hash

# ── Pipeline concurrency ───────────────────────────────────────────────────────
DEFAULT_CONCURRENCY: int = 10                      # max simultaneous company crawls
PER_COMPANY_TIMEOUT_S: float = 60.0               # hard wall-clock limit per company job

# ── Circuit-breaker defaults ───────────────────────────────────────────────────
CB_FAILURE_THRESHOLD: int = 5                      # consecutive failures before open
CB_RECOVERY_TIMEOUT_S: float = 300.0              # seconds before half-open probe

# ── Crawl-job retry ───────────────────────────────────────────────────────────
MAX_JOB_ATTEMPTS: int = 3

# ── ATS / job board ───────────────────────────────────────────────────────────
MAX_JOBS_PER_COMPANY: int = 200                    # ceiling on job posts fetched

# ── User-agent ────────────────────────────────────────────────────────────────
USER_AGENT: str = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/125.0.0.0 Safari/537.36"
)
BOT_CREDIT_URL: str = "https://github.com/DataIncluderProjects"

# ── Private IP ranges (SSRF guard) ─────────────────────────────────────────────
PRIVATE_IP_RANGES: list[tuple[str, str]] = [
    ("10.0.0.0", "10.255.255.255"),
    ("172.16.0.0", "172.31.255.255"),
    ("192.168.0.0", "192.168.255.255"),
    ("127.0.0.0", "127.255.255.255"),
    ("169.254.0.0", "169.254.255.255"),
    ("::1", "::1"),
]

# ── Rule version (tagged in evidence JSON) ─────────────────────────────────────
RULE_VERSION: str = "1.0.0"

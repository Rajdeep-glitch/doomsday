'use client';
export const runtime = 'edge';

import { useState, useEffect, useCallback, use } from 'react';
import { NavBar } from '@/components/NavBar';
import { FilterBar, type Filters } from '@/components/FilterBar';
import { ResultsTable, type CompanyResult } from '@/components/ResultsTable';
import { ArrowLeft, Globe, AlertCircle, Star } from 'lucide-react';
import Link from 'next/link';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const DEFAULT_FILTERS: Filters = { country: '', state: '', industry: '', minConfidence: 0 };

/* ─── Types ─────────────────────────────────────────────────── */
interface TechStats {
  technology: { name: string; category: string | null };
  totalCompanies: number;
  avgConfidence: number | null;
  byCountry: { country: string; count: number }[];
  byIndustry: { industry: string; count: number }[];
  recentlyDetected: { domain: string; name: string | null; confidence: number; detectedAt: string }[];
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

/* ─── Tech Logo / Icon ───────────────────────────────────────── */
function TechIcon({ name }: { name: string }) {
  const initials = name.slice(0, 2).toUpperCase();
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const hue = ((hash % 360) + 360) % 360;

  return (
    <div style={{
      width: 56, height: 56, borderRadius: 14, flexShrink: 0,
      background: `hsl(${hue}, 40%, 22%)`,
      border: `1px solid hsl(${hue}, 40%, 32%)`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 18, fontWeight: 800, color: `hsl(${hue}, 70%, 70%)`,
      fontFamily: 'JetBrains Mono, monospace',
    }}>
      {initials}
    </div>
  );
}

/* ─── Sidebar Country Breakdown ──────────────────────────────── */
function CountrySidebar({ items }: { items: { country: string; count: number }[] }) {
  const total = items.reduce((s, i) => s + Number(i.count), 0);
  return (
    <div style={{
      background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
      borderRadius: 'var(--radius-lg)', padding: '18px 20px',
      position: 'sticky', top: 24, alignSelf: 'flex-start',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <Globe size={13} color="var(--text-muted)" />
        <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
          By Country
        </span>
      </div>
      {items.length === 0 ? (
        <p style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>No country data yet</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.slice(0, 12).map(item => (
            <div key={item.country} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 13, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span style={{ fontSize: 16, lineHeight: 1 }}>{countryFlag(item.country)}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {item.country}
                </span>
              </span>
              <span style={{
                fontSize: 11, fontWeight: 700, color: 'var(--accent-blue)',
                background: 'var(--accent-blue-bg)', padding: '1px 7px',
                borderRadius: 100, fontFamily: 'JetBrains Mono, monospace', flexShrink: 0,
              }}>
                {item.count}
              </span>
            </div>
          ))}
          {total > 0 && (
            <div style={{ marginTop: 8, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {total} total detection{total !== 1 ? 's' : ''}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── Main Page ─────────────────────────────────────────────── */
export default function TechnologyDetailPage({ params }: { params: Promise<{ name: string }> }) {
  const { name: encodedName } = use(params);
  const techName = decodeURIComponent(encodedName);

  const [stats, setStats] = useState<TechStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  const [companies, setCompanies] = useState<CompanyResult[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [showAllLowConfidence, setShowAllLowConfidence] = useState(false);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 25;
  const [isTechBookmarked, setIsTechBookmarked] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('bookmarked_technologies');
    if (saved) {
      const arr = JSON.parse(saved);
      setIsTechBookmarked(arr.includes(techName));
    }
  }, [techName]);

  const toggleTechBookmark = () => {
    const saved = localStorage.getItem('bookmarked_technologies');
    let arr = saved ? JSON.parse(saved) : [];
    if (arr.includes(techName)) {
      arr = arr.filter((t: string) => t !== techName);
      setIsTechBookmarked(false);
    } else {
      arr.push(techName);
      setIsTechBookmarked(true);
    }
    localStorage.setItem('bookmarked_technologies', JSON.stringify(arr));
  };

  // Fetch stats
  useEffect(() => {
    setStatsLoading(true);
    setStatsError(null);
    fetch(`${API}/technologies/${encodeURIComponent(techName)}/stats`)
      .then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); })
      .then(d => setStats(d))
      .catch(e => setStatsError(e.message))
      .finally(() => setStatsLoading(false));
  }, [techName]);

  // Fetch companies
  const fetchCompanies = useCallback(async (f: Filters, showLowConf: boolean, currentPage: number) => {
    setCompaniesLoading(true);
    try {
      const p = new URLSearchParams();
      if (f.country) p.set('country', f.country);
      if (f.state) p.set('state', f.state);
      if (f.industry) p.set('industry', f.industry);
      if (f.minConfidence > 0) p.set('minConfidence', String(f.minConfidence));
      p.set('includeLowConfidence', showLowConf ? 'true' : 'false');
      p.set('limit', String(limit));
      p.set('offset', String((currentPage - 1) * limit));
      const qs = p.toString();
      const res = await fetch(`${API}/technologies/${encodeURIComponent(techName)}/companies?${qs}`);
      if (!res.ok) throw new Error(`${res.status}`);
      const data = await res.json();
      setCompanies(data.results || []);
      setTotalCount(data.total || 0);
    } catch {
      setCompanies([]);
    } finally {
      setCompaniesLoading(false);
    }
  }, [techName]);

  // Reset page when filters or low confidence toggle changes
  useEffect(() => {
    setPage(1);
  }, [filters, showAllLowConfidence]);

  useEffect(() => {
    fetchCompanies(filters, showAllLowConfidence, page);
  }, [filters, showAllLowConfidence, page, fetchCompanies]);

  const handleExportCSV = async () => {
    try {
      const p = new URLSearchParams();
      if (filters.country) p.set('country', filters.country);
      if (filters.state) p.set('state', filters.state);
      if (filters.industry) p.set('industry', filters.industry);
      if (filters.minConfidence > 0) p.set('minConfidence', String(filters.minConfidence));
      p.set('includeLowConfidence', showAllLowConfidence ? 'true' : 'false');
      p.set('limit', '1000'); // Export max 1000 items
      const res = await fetch(`${API}/technologies/${encodeURIComponent(techName)}/companies?${p.toString()}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      const items = data.results || [];
      if (items.length === 0) {
        alert('No companies found to export.');
        return;
      }
      
      const headers = ['domain', 'name', 'country', 'state', 'industry', 'confidence', 'source_type', 'detected_at'];
      const csvContent = [
        headers.join(','),
        ...items.map((c: any) => [
          `"${c.domain}"`,
          `"${(c.name || '').replace(/"/g, '""')}"`,
          `"${c.country || ''}"`,
          `"${c.state || ''}"`,
          `"${c.industry || ''}"`,
          c.confidence,
          `"${c.sourceType}"`,
          `"${c.detectedAt ? new Date(c.detectedAt).toISOString() : ''}"`
        ].join(','))
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `${techName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_users.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      alert('Failed to generate export file.');
    }
  };

  /* ── Not found ── */
  if (!statsLoading && statsError?.includes('404')) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-base)' }}>
        <NavBar />
        <main style={{ maxWidth: 700, margin: '0 auto', padding: '80px 24px', textAlign: 'center' }}>
          <AlertCircle size={40} color="var(--text-muted)" style={{ margin: '0 auto 16px' }} />
          <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
            Technology not found
          </h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 24 }}>
            &ldquo;{techName}&rdquo; doesn&apos;t exist in the database yet.
          </p>
          <Link href="/technologies" style={{ fontSize: 13, color: 'var(--accent-blue)', textDecoration: 'none', fontWeight: 600 }}>
            ← Browse all technologies
          </Link>
        </main>
      </div>
    );
  }

  const category = stats?.technology?.category;
  const resolvedName = stats?.technology.name ?? techName;
  const byCountry = (stats?.byCountry ?? []).map(r => ({ country: r.country, count: Number(r.count) }));
  const displayCompanies = showAllLowConfidence
    ? companies
    : companies.filter(c => c.confidence >= 70);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)' }}>
      <NavBar />

      <main style={{ maxWidth: 1100, margin: '0 auto', padding: 'clamp(28px, 5vw, 52px) 24px 80px' }}>

        {/* Back link */}
        <Link href="/technologies" style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13,
          color: 'var(--text-muted)', textDecoration: 'none', marginBottom: 24, transition: 'color 0.15s',
        }}
          onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = 'var(--text-primary)')}
          onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = 'var(--text-muted)')}
        >
          <ArrowLeft size={14} /> All Technologies
        </Link>

        {/* ── Header Card ── */}
        <div style={{
          background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)', padding: '24px 28px',
          display: 'flex', alignItems: 'center', gap: 20, marginBottom: 28, flexWrap: 'wrap',
        }}>
          {statsLoading ? (
            <>
              <div className="skeleton" style={{ width: 56, height: 56, borderRadius: 14 }} />
              <div>
                <div className="skeleton" style={{ width: 200, height: 32, marginBottom: 10 }} />
                <div className="skeleton" style={{ width: 80, height: 20, borderRadius: 100 }} />
              </div>
              <div style={{ marginLeft: 'auto' }}>
                <div className="skeleton" style={{ width: 80, height: 52 }} />
              </div>
            </>
          ) : (
            <>
              <TechIcon name={resolvedName} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h1 style={{
                    fontSize: 'clamp(22px, 4vw, 34px)', fontWeight: 800,
                    color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1.1,
                  }}>
                    {resolvedName}
                  </h1>
                  <button
                    onClick={toggleTechBookmark}
                    style={{
                      background: 'none', border: 'none', color: isTechBookmarked ? 'var(--accent-amber)' : 'var(--text-muted)',
                      cursor: 'pointer', display: 'flex', alignItems: 'center', transition: 'color 0.15s',
                    }}
                  >
                    <Star size={20} fill={isTechBookmarked ? 'var(--accent-amber)' : 'none'} />
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                  {category && (
                    <span style={{
                      fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em',
                      color: 'var(--accent-blue)', background: 'var(--accent-blue-bg)',
                      border: '1px solid rgba(59,130,246,0.2)', padding: '4px 12px', borderRadius: 100,
                    }}>
                      {category}
                    </span>
                  )}
                  <button
                    onClick={handleExportCSV}
                    style={{
                      fontSize: 11, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.04em',
                      color: 'var(--text-secondary)', background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)', padding: '4px 12px', borderRadius: 100,
                      cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
                      display: 'flex', alignItems: 'center', gap: 4,
                    }}
                    onMouseEnter={e => {
                      (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent-blue)';
                      (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)';
                    }}
                    onMouseLeave={e => {
                      (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-subtle)';
                      (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)';
                    }}
                  >
                    📥 Export CSV
                  </button>
                </div>
              </div>
              {/* Big stat */}
              <div style={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-end',
                padding: '0 4px', marginLeft: 'auto', flexShrink: 0,
              }}>
                <span style={{
                  fontSize: 52, fontWeight: 900, color: 'var(--accent-blue)',
                  fontFamily: 'JetBrains Mono, monospace', letterSpacing: '-0.04em', lineHeight: 1,
                }}>
                  {stats?.totalCompanies ?? 0}
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: 4 }}>
                  companies detected
                </span>
              </div>
            </>
          )}
        </div>

        {/* ── Two-column layout ── */}
        <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>

          {/* Main content */}
          <div style={{ flex: '3 1 500px', minWidth: 0 }}>
            <div style={{ marginBottom: 16 }}>
              <FilterBar filters={filters} onChange={setFilters} />
            </div>
            <ResultsTable
              results={displayCompanies}
              loading={companiesLoading}
              techName={resolvedName}
              totalCount={totalCount}
              showAll={showAllLowConfidence}
              onToggleShowAll={() => setShowAllLowConfidence(s => !s)}
              page={page}
              limit={limit}
              onPageChange={setPage}
            />
          </div>

          {/* Sidebar */}
          <div style={{ flex: '1 1 200px', minWidth: 180 }}>
            {statsLoading ? (
              <div style={{
                background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)', padding: '18px 20px',
              }}>
                <div className="skeleton" style={{ width: 80, height: 12, marginBottom: 16 }} />
                {[100, 80, 60, 90, 70].map((w, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                    <div className="skeleton" style={{ width: w, height: 13 }} />
                    <div className="skeleton" style={{ width: 24, height: 13 }} />
                  </div>
                ))}
              </div>
            ) : (
              <CountrySidebar items={byCountry} />
            )}
          </div>
        </div>

      </main>
    </div>
  );
}

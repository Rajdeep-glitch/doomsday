'use client';
export const runtime = 'edge';

import { useState, useEffect, use } from 'react';
import { NavBar } from '@/components/NavBar';
import { ArrowLeft, Globe, Star, RefreshCw, Layers, CheckCircle, Database, Calendar } from 'lucide-react';
import Link from 'next/link';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface TechDetection {
  technology: {
    id: string;
    name: string;
    category: string | null;
  };
  confidence: number;
  confidenceTier: 'Verified' | 'Likely' | 'Low';
  corroboratedSources: number;
  sourceType: string;
  detectedAt: string;
}

interface CompanyDetails {
  id: string;
  domain: string;
  name: string | null;
  industry: string | null;
  employeeCount: number | null;
  country: string | null;
  countrySource: string | null;
  state: string | null;
  createdAt: string;
  technologies: TechDetection[];
}

const COUNTRY_FLAGS: Record<string, string> = {
  'United States': '🇺🇸', 'India': '🇮🇳', 'United Kingdom': '🇬🇧', 'Germany': '🇩🇪',
  'Canada': '🇨🇦', 'Australia': '🇦🇺', 'France': '🇫🇷', 'Netherlands': '🇳🇱',
  'Singapore': '🇸🇬', 'Brazil': '🇧🇷', 'Japan': '🇯🇵', 'China': '🇨🇳',
  'Israel': '🇮🇱', 'Unknown': '🌐',
};

function countryFlag(country: string | null) {
  if (!country) return '🌐';
  return COUNTRY_FLAGS[country] ?? '🌐';
}

export default function CompanyDetailPage({ params }: { params: Promise<{ domain: string }> }) {
  const { domain: encodedDomain } = use(params);
  const domain = decodeURIComponent(encodedDomain);

  const [company, setCompany] = useState<CompanyDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scanStatus, setScanStatus] = useState<'idle' | 'scanning' | 'done'>('idle');
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');

  // Load company details and check bookmarks
  const loadData = () => {
    setLoading(true);
    setError(null);
    fetch(`${API}/company/${encodeURIComponent(domain)}?includeLowConfidence=true`)
      .then(r => {
        if (!r.ok) {
          if (r.status === 404) {
            // Not tracked yet — let's render a scan prompt page
            throw new Error('404');
          }
          throw new Error('Failed to load company');
        }
        return r.json();
      })
      .then(data => setCompany(data))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();

    // Check localStorage bookmarks
    const saved = localStorage.getItem('bookmarked_companies');
    if (saved) {
      const arr = JSON.parse(saved);
      setIsBookmarked(arr.includes(domain));
    }
  }, [domain]);

  const toggleBookmark = () => {
    const saved = localStorage.getItem('bookmarked_companies');
    let arr = saved ? JSON.parse(saved) : [];
    if (arr.includes(domain)) {
      arr = arr.filter((d: string) => d !== domain);
      setIsBookmarked(false);
    } else {
      arr.push(domain);
      setIsBookmarked(true);
    }
    localStorage.setItem('bookmarked_companies', JSON.stringify(arr));
  };

  const handleRequestScan = async () => {
    setScanStatus('scanning');
    try {
      const res = await fetch(`${API}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain }),
      });
      if (!res.ok) throw new Error();
      setScanStatus('done');
      setTimeout(() => {
        setScanStatus('idle');
        loadData();
      }, 3000);
    } catch {
      setScanStatus('idle');
      alert('Failed to schedule crawl job.');
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-base)' }}>
        <NavBar />
        <main style={{ maxWidth: 900, margin: '0 auto', padding: '60px 24px', display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div className="skeleton" style={{ width: 120, height: 16 }} />
          <div className="card-glass" style={{ padding: 32, display: 'flex', gap: 24, alignItems: 'center' }}>
            <div className="skeleton" style={{ width: 64, height: 64, borderRadius: 12 }} />
            <div style={{ flex: 1 }}>
              <div className="skeleton" style={{ width: 240, height: 28, marginBottom: 8 }} />
              <div className="skeleton" style={{ width: 120, height: 16 }} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 20 }}>
            <div className="skeleton" style={{ flex: 1, height: 300 }} />
            <div className="skeleton" style={{ width: 260, height: 200 }} />
          </div>
        </main>
      </div>
    );
  }

  // Render scan prompt if the company is not tracked
  if (error === '404') {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-base)' }}>
        <NavBar />
        <main style={{ maxWidth: 640, margin: '0 auto', padding: '100px 24px', textAlign: 'center' }}>
          <div style={{
            width: 72, height: 72, borderRadius: '50%', background: 'var(--accent-blue-bg)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-blue)',
            marginBottom: 20, border: '1px solid rgba(79, 142, 247, 0.15)',
          }}>
            <Globe size={32} />
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 12 }}>
            Company untracked
          </h1>
          <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 28 }}>
            Domain <strong style={{ color: 'var(--text-primary)' }}>{domain}</strong> is not present in our database yet. Click below to add it to our crawler queue.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button
              onClick={handleRequestScan}
              disabled={scanStatus === 'scanning'}
              style={{
                background: 'var(--accent-blue)', border: 'none', color: '#fff',
                padding: '10px 24px', borderRadius: 'var(--radius-md)', fontWeight: 600,
                cursor: 'pointer', transition: 'all 0.15s', fontSize: 14,
                display: 'flex', alignItems: 'center', gap: 8,
              }}
            >
              {scanStatus === 'scanning' ? (
                <>
                  <RefreshCw size={14} className="spinner" /> Queuing Crawl...
                </>
              ) : (
                '🔍 Schedule Scan'
              )}
            </button>
            <Link href="/" style={{
              background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)',
              padding: '10px 24px', borderRadius: 'var(--radius-md)', fontWeight: 600,
              textDecoration: 'none', transition: 'all 0.15s', fontSize: 14,
            }}
              onMouseEnter={e => {
                (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)';
                (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)';
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLElement).style.background = 'var(--bg-surface)';
                (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)';
              }}
            >
              Back to Home
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (error || !company) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-base)' }}>
        <NavBar />
        <main style={{ maxWidth: 640, margin: '0 auto', padding: '80px 24px', textAlign: 'center' }}>
          <h1 style={{ fontSize: 20, color: 'var(--error)', marginBottom: 12 }}>An error occurred</h1>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 24 }}>{error || 'Could not fetch company details.'}</p>
          <Link href="/" style={{ color: 'var(--accent-blue)', textDecoration: 'none', fontWeight: 600 }}>
            ← Back to search
          </Link>
        </main>
      </div>
    );
  }

  // Group technologies by category
  const categories = ['All', ...new Set(company.technologies.map(t => t.technology.category || 'Uncategorized'))];
  
  const filteredTechs = company.technologies.filter(t => {
    const matchesSearch = t.technology.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = activeCategory === 'All' || (t.technology.category || 'Uncategorized') === activeCategory;
    return matchesSearch && matchesCategory;
  });

  const getTierStyle = (tier: string) => {
    switch (tier) {
      case 'Verified': return { color: '#4ade80', bg: 'rgba(74,222,128,0.1)' };
      case 'Likely': return { color: '#60a5fa', bg: 'rgba(96,165,250,0.1)' };
      default: return { color: 'var(--text-muted)', bg: 'rgba(255,255,255,0.04)' };
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)' }}>
      <NavBar />
      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '40px 24px 80px' }}>
        
        {/* Back Link */}
        <Link href="/" style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13,
          color: 'var(--text-muted)', textDecoration: 'none', marginBottom: 24, transition: 'color 0.15s',
        }}
          onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = 'var(--text-primary)')}
          onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = 'var(--text-muted)')}
        >
          <ArrowLeft size={14} /> Back to Search
        </Link>

        {/* ── Header Jumbotron Card ── */}
        <div className="card-glass" style={{
          padding: '28px 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: 20, marginBottom: 28,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            {/* Logo initials placeholder */}
            <div style={{
              width: 56, height: 56, borderRadius: 14,
              background: 'var(--accent-blue-bg)', border: '1px solid rgba(79,142,247,0.2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, fontWeight: 800, color: 'var(--accent-blue)',
              fontFamily: 'JetBrains Mono, monospace',
            }}>
              {(company.name || domain).slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h1 style={{ fontSize: 'clamp(20px, 4vw, 28px)', fontWeight: 850, color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                  {company.name || domain}
                </h1>
                <button
                  onClick={toggleBookmark}
                  style={{
                    background: 'none', border: 'none', color: isBookmarked ? 'var(--accent-amber)' : 'var(--text-muted)',
                    cursor: 'pointer', display: 'flex', alignItems: 'center', transition: 'color 0.15s',
                  }}
                >
                  <Star size={20} fill={isBookmarked ? 'var(--accent-amber)' : 'none'} />
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span>{countryFlag(company.country)}</span> {company.country || 'Unknown Location'}
                </span>
                {company.state && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>· {company.state}</span>}
                {company.industry && (
                  <span style={{
                    fontSize: 10, fontWeight: 700, color: 'var(--accent-blue)',
                    background: 'var(--accent-blue-bg)', padding: '2px 8px', borderRadius: 4,
                    textTransform: 'uppercase', letterSpacing: '0.04em', marginLeft: 4,
                  }}>
                    {company.industry}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            {scanStatus === 'done' ? (
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13,
                color: 'var(--accent-green)', background: 'var(--accent-green-bg)',
                padding: '8px 16px', borderRadius: 'var(--radius-md)', fontWeight: 600,
                border: '1px solid rgba(52,211,153,0.2)',
              }}>
                <CheckCircle size={14} /> Scan Queued Successfully
              </span>
            ) : (
              <button
                onClick={handleRequestScan}
                disabled={scanStatus === 'scanning'}
                style={{
                  background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)', padding: '8px 16px', borderRadius: 'var(--radius-md)',
                  fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s', fontSize: 13,
                  display: 'flex', alignItems: 'center', gap: 6,
                }}
                onMouseEnter={e => {
                  if (scanStatus === 'idle') {
                    (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent-blue)';
                    (e.currentTarget as HTMLElement).style.color = 'var(--accent-blue)';
                  }
                }}
                onMouseLeave={e => {
                  if (scanStatus === 'idle') {
                    (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-subtle)';
                    (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)';
                  }
                }}
              >
                <RefreshCw size={14} className={scanStatus === 'scanning' ? 'spinner' : ''} />
                {scanStatus === 'scanning' ? 'Requesting Scan...' : 'Request Re-scan'}
              </button>
            )}
            <a
              href={`https://${company.domain}`} target="_blank" rel="noopener noreferrer"
              style={{
                background: 'var(--accent-blue)', color: '#fff', padding: '8px 16px',
                borderRadius: 'var(--radius-md)', fontWeight: 600, textDecoration: 'none',
                transition: 'opacity 0.15s', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6,
              }}
              onMouseEnter={e => (e.currentTarget.style.opacity = '0.9')}
              onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
            >
              <Globe size={14} /> Visit Website
            </a>
          </div>
        </div>

        {/* ── Two-column layout ── */}
        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          
          {/* Left panel: Filters / Categories list */}
          <div style={{ flex: '1 1 240px', minWidth: 200, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card-glass" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <Layers size={13} color="var(--text-muted)" />
                <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
                  Stack Categories
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {categories.map(cat => {
                  const active = cat === activeCategory;
                  const count = cat === 'All' 
                    ? company.technologies.length 
                    : company.technologies.filter(t => (t.technology.category || 'Uncategorized') === cat).length;
                  return (
                    <button
                      key={cat}
                      onClick={() => setActiveCategory(cat)}
                      style={{
                        padding: '8px 12px', width: '100%', border: 'none', background: active ? 'var(--accent-blue-bg)' : 'transparent',
                        borderRadius: 'var(--radius-sm)', color: active ? 'var(--accent-blue)' : 'var(--text-secondary)',
                        fontSize: 13, fontWeight: active ? 600 : 400, cursor: 'pointer',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        textAlign: 'left', transition: 'all 0.1s ease',
                      }}
                      onMouseEnter={e => {
                        if (!active) {
                          (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)';
                          (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)';
                        }
                      }}
                      onMouseLeave={e => {
                        if (!active) {
                          (e.currentTarget as HTMLElement).style.background = 'transparent';
                          (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)';
                        }
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: 8 }}>{cat}</span>
                      <span style={{
                        fontSize: 10, fontWeight: 700, opacity: 0.75,
                        fontFamily: 'JetBrains Mono, monospace', background: active ? 'var(--accent-blue-bg)' : 'var(--bg-elevated)',
                        padding: '1px 6px', borderRadius: 4,
                      }}>{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right panel: Tech stack table/list */}
          <div style={{ flex: '3 1 600px', minWidth: 320, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Search filter row */}
            <div style={{ display: 'flex', gap: 12 }}>
              <input
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search technology by name..."
                style={{
                  flex: 1, padding: '10px 16px', background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)', outline: 'none', fontFamily: 'inherit',
                  fontSize: 13,
                }}
              />
            </div>

            {/* Grid display */}
            {filteredTechs.length === 0 ? (
              <div className="card-glass" style={{ padding: '64px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <Database size={32} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
                No technologies matching criteria detected.
              </div>
            ) : (
              <div className="card-glass" style={{ overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                      {['Technology', 'Category', 'Confidence', 'Signal Source', 'Last Detected'].map((h, idx) => (
                        <th key={idx} style={{
                          padding: '12px 20px', textAlign: 'left', fontSize: 11, fontWeight: 700,
                          textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)',
                        }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTechs.map((item, idx) => {
                      const tierCfg = getTierStyle(item.confidenceTier);
                      return (
                        <tr
                          key={item.technology.id}
                          style={{
                            borderBottom: idx < filteredTechs.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                            transition: 'background 0.15s ease',
                          }}
                          onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                        >
                          {/* Technology Name */}
                          <td style={{ padding: '14px 20px' }}>
                            <Link href={`/technology/${encodeURIComponent(item.technology.name)}`}
                              style={{ color: 'var(--accent-blue)', fontWeight: 600, textDecoration: 'none' }}
                              onMouseEnter={e => (e.currentTarget.style.textDecoration = 'underline')}
                              onMouseLeave={e => (e.currentTarget.style.textDecoration = 'none')}
                            >
                              {item.technology.name}
                            </Link>
                          </td>

                          {/* Category */}
                          <td style={{ padding: '14px 20px' }}>
                            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                              {item.technology.category || 'Uncategorized'}
                            </span>
                          </td>

                          {/* Confidence Tier */}
                          <td style={{ padding: '14px 20px' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <span style={{
                                fontSize: 10, fontWeight: 700, color: tierCfg.color,
                                background: tierCfg.bg, padding: '2px 8px', borderRadius: 100,
                              }}>
                                {item.confidenceTier}
                              </span>
                              <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
                                {item.confidence}%
                              </span>
                            </div>
                          </td>

                          {/* Signal Source */}
                          <td style={{ padding: '14px 20px' }}>
                            <span style={{
                              fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em',
                              color: 'var(--text-secondary)', background: 'var(--bg-elevated)',
                              border: '1px solid var(--border-subtle)', padding: '2px 8px', borderRadius: 4,
                            }}>
                              {item.sourceType}
                            </span>
                          </td>

                          {/* Last Detected date */}
                          <td style={{ padding: '14px 20px', whiteSpace: 'nowrap' }}>
                            <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: 'JetBrains Mono, monospace' }}>
                              <Calendar size={12} />
                              {new Date(item.detectedAt).toLocaleDateString()}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

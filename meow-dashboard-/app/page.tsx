'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { NavBar } from '@/components/NavBar';
import { SearchBar, type TechSuggestion } from '@/components/SearchBar';
import { Cat, ArrowRight, Database, CheckCircle, BarChart3, TrendingUp, Globe, Sparkles, AlertCircle } from 'lucide-react';
import Link from 'next/link';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface DBStats {
  companiesCount: number;
  techsCount: number;
  detectionsCount: number;
  pendingCrawlsCount: number;
}

interface RecentDetection {
  id: string;
  companyDomain: string;
  companyName: string | null;
  techName: string;
  confidence: number;
  detectedAt: string;
  sourceType: string;
}

function StatsCard({ title, value, icon: Icon, loading }: { title: string; value: number; icon: any; loading: boolean }) {
  return (
    <div className="card-glass animate-fade-in-up" style={{ padding: '20px 24px', flex: '1 1 200px', display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{
        width: 44, height: 44, borderRadius: 'var(--radius-md)',
        background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-blue)',
      }}>
        <Icon size={20} />
      </div>
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>
          {title}
        </div>
        <div style={{ fontSize: 24, fontWeight: 850, color: 'var(--text-primary)', fontFamily: 'JetBrains Mono, monospace', letterSpacing: '-0.02em', lineHeight: 1 }}>
          {loading ? '...' : value.toLocaleString()}
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [stats, setStats] = useState<DBStats | null>(null);
  const [recent, setRecent] = useState<RecentDetection[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingRecent, setLoadingRecent] = useState(true);

  useEffect(() => {
    // Fetch stats
    fetch(`${API}/stats`)
      .then(r => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(data => setStats(data))
      .catch(() => {})
      .finally(() => setLoadingStats(false));

    // Fetch recent detections
    fetch(`${API}/detections/recent`)
      .then(r => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(data => setRecent(data))
      .catch(() => {})
      .finally(() => setLoadingRecent(false));
  }, []);

  const handleSelectTech = (tech: any) => {
    if (tech.isDomain) {
      router.push(`/company/${encodeURIComponent(tech.name)}`);
    } else {
      router.push(`/technology/${encodeURIComponent(tech.name)}`);
    }
  };

  const EXAMPLE_TECHS = ['Stripe', 'MongoDB', 'Kubernetes', 'AWS', 'PostgreSQL'];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)', display: 'flex', flexDirection: 'column' }}>
      <NavBar />

      <main style={{
        flex: 1,
        maxWidth: 1200,
        width: '100%',
        margin: '0 auto',
        padding: '40px 24px 80px',
        display: 'flex',
        flexDirection: 'column',
        gap: 40,
      }}>
        {/* Hero Jumbotron Section */}
        <div className="hero-bg card-glass animate-fade-in" style={{
          padding: '48px 32px',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: 'var(--shadow-blue-glow)',
          border: '1px solid rgba(79, 142, 247, 0.15)',
        }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 56,
            height: 56,
            borderRadius: 'var(--radius-lg)',
            background: 'var(--accent-blue)',
            marginBottom: 16,
            boxShadow: '0 0 20px var(--accent-blue-glow)',
          }}>
            <Cat size={28} color="#fff" />
          </div>

          <div style={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.25em',
            textTransform: 'uppercase',
            color: 'var(--accent-amber)',
            marginBottom: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}>
            <Sparkles size={12} /> Technographic Intelligence Platform
          </div>

          <h1 style={{
            fontSize: 'clamp(28px, 4vw, 44px)',
            fontWeight: 900,
            color: 'var(--text-primary)',
            lineHeight: 1.1,
            letterSpacing: '-0.03em',
            marginBottom: 12,
            maxWidth: 600,
          }}>
            Discover who runs <span className="gradient-text">which technologies</span>
          </h1>

          <p style={{
            fontSize: 15,
            color: 'var(--text-secondary)',
            maxWidth: 520,
            lineHeight: 1.6,
            marginBottom: 28,
          }}>
            Identify prospects, monitor competitors, and analyze technographic trends by searching for systems or domain URLs instantly.
          </p>

          <div style={{ width: '100%', maxWidth: 640 }}>
            <SearchBar onSelect={handleSelectTech} />
          </div>

          {/* Example pills */}
          <div style={{
            marginTop: 18,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Try searching:</span>
            {EXAMPLE_TECHS.map(tech => (
              <button
                key={tech}
                onClick={() => router.push(`/technology/${encodeURIComponent(tech)}`)}
                style={{
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  padding: '4px 12px',
                  borderRadius: 100,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontWeight: 500,
                  transition: 'all 0.15s ease',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent-blue)';
                  (e.currentTarget as HTMLElement).style.color = 'var(--accent-blue)';
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-subtle)';
                  (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)';
                }}
              >
                {tech}
                <ArrowRight size={10} />
              </button>
            ))}
          </div>
        </div>

        {/* Dashboard Grid */}
        <div style={{
          display: 'flex',
          gap: 24,
          flexWrap: 'wrap',
          alignItems: 'flex-start',
        }}>
          {/* Left Column: Stats & Browsing */}
          <div style={{ flex: '2 1 600px', display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* Stats Summary Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
              <StatsCard
                title="Companies Tracked"
                value={stats?.companiesCount ?? 0}
                icon={Globe}
                loading={loadingStats}
              />
              <StatsCard
                title="Detections Signal"
                value={stats?.detectionsCount ?? 0}
                icon={Database}
                loading={loadingStats}
              />
              <StatsCard
                title="Monitored Tech"
                value={stats?.techsCount ?? 0}
                icon={TrendingUp}
                loading={loadingStats}
              />
              <StatsCard
                title="Crawl Jobs Scheduled"
                value={stats?.pendingCrawlsCount ?? 0}
                icon={CheckCircle}
                loading={loadingStats}
              />
            </div>

            {/* Explanatory Callout */}
            <div className="card-glass" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Analyze Technographic Signals</h3>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                Our crawler processes domain configurations, DNS setups, MX server configurations, web tech footprints, and active hiring advertisements to capture real-time technology stack changes. Search for a company domain above to view its comprehensive profile, or query technologies to generate exportable client target lists.
              </p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
                <Link href="/technologies" style={{
                  fontSize: 13, color: '#fff', background: 'var(--accent-blue)',
                  padding: '8px 18px', borderRadius: 'var(--radius-md)', fontWeight: 600,
                  textDecoration: 'none', transition: 'opacity 0.15s',
                }}
                  onMouseEnter={e => (e.currentTarget.style.opacity = '0.9')}
                  onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
                >
                  Explore Technologies →
                </Link>
                <Link href="/settings" style={{
                  fontSize: 13, color: 'var(--text-secondary)', background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)', padding: '8px 18px', borderRadius: 'var(--radius-md)',
                  fontWeight: 600, textDecoration: 'none', transition: 'all 0.15s',
                }}
                  onMouseEnter={e => {
                    (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)';
                    (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)';
                  }}
                  onMouseLeave={e => {
                    (e.currentTarget as HTMLElement).style.background = 'var(--bg-elevated)';
                    (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)';
                  }}
                >
                  API REST Integrations
                </Link>
              </div>
            </div>
          </div>

          {/* Right Column: Live Detections Feed */}
          <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="live-dot" /> Live Detection Stream
              </span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Realtime logs</span>
            </div>

            <div className="card-glass" style={{ padding: '16px 0', display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 375, overflowY: 'auto' }}>
              {loadingRecent ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} style={{ padding: '12px 18px', borderBottom: '1px solid var(--border-subtle)' }}>
                    <div className="skeleton" style={{ width: '80%', height: 14, marginBottom: 8 }} />
                    <div className="skeleton" style={{ width: '40%', height: 10 }} />
                  </div>
                ))
              ) : recent.length === 0 ? (
                <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                  <AlertCircle size={20} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                  No crawl signals detected recently.
                </div>
              ) : (
                recent.map((item, idx) => (
                  <div
                    key={item.id}
                    style={{
                      padding: '12px 18px',
                      borderBottom: idx < recent.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                      transition: 'background 0.15s ease',
                      cursor: 'pointer',
                    }}
                    onClick={() => router.push(`/company/${item.companyDomain}`)}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 3 }}>
                      <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--accent-blue)', fontFamily: 'JetBrains Mono, monospace' }}>
                        {item.companyDomain}
                      </span>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
                        {new Date(item.detectedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Detected stack:</span>
                      <span style={{
                        fontSize: 10, fontWeight: 700, color: '#fff',
                        background: 'var(--accent-blue-bg)', border: '1px solid rgba(79, 142, 247, 0.25)',
                        padding: '1px 6px', borderRadius: 4,
                      }}>
                        {item.techName}
                      </span>
                      <span style={{
                        fontSize: 9, fontWeight: 650, color: 'var(--text-muted)', textTransform: 'uppercase',
                        background: 'var(--bg-elevated)', padding: '1px 5px', borderRadius: 4,
                      }}>
                        {item.sourceType}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer style={{
        borderTop: '1px solid var(--border-subtle)',
        padding: '24px',
        textAlign: 'center',
        background: 'var(--bg-surface)',
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>
            Daddy&apos;s Data © 2026 · Technographic Intelligence Platform
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Enterprise search crawling engine and database metrics dashboard.
          </span>
        </div>
      </footer>
    </div>
  );
}

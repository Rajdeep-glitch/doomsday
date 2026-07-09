'use client';

import { useState, useEffect } from 'react';
import { NavBar } from '@/components/NavBar';
import { Star, Trash2, Globe, ArrowRight, Database, ExternalLink, Bookmark } from 'lucide-react';
import Link from 'next/link';

export default function FavoritesPage() {
  const [companies, setCompanies] = useState<string[]>([]);
  const [technologies, setTechnologies] = useState<string[]>([]);

  // Load from localStorage
  const loadFavorites = () => {
    const savedCompanies = localStorage.getItem('bookmarked_companies');
    if (savedCompanies) {
      setCompanies(JSON.parse(savedCompanies));
    }

    const savedTechs = localStorage.getItem('bookmarked_technologies');
    if (savedTechs) {
      setTechnologies(JSON.parse(savedTechs));
    }
  };

  useEffect(() => {
    loadFavorites();
  }, []);

  const removeCompany = (domain: string) => {
    const updated = companies.filter(d => d !== domain);
    setCompanies(updated);
    localStorage.setItem('bookmarked_companies', JSON.stringify(updated));
  };

  const removeTech = (name: string) => {
    const updated = technologies.filter(n => n !== name);
    setTechnologies(updated);
    localStorage.setItem('bookmarked_technologies', JSON.stringify(updated));
  };

  const clearAllCompanies = () => {
    if (confirm('Clear all bookmarked companies?')) {
      setCompanies([]);
      localStorage.setItem('bookmarked_companies', JSON.stringify([]));
    }
  };

  const clearAllTechs = () => {
    if (confirm('Clear all bookmarked technologies?')) {
      setTechnologies([]);
      localStorage.setItem('bookmarked_technologies', JSON.stringify([]));
    }
  };

  const hasBookmarks = companies.length > 0 || technologies.length > 0;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)', display: 'flex', flexDirection: 'column' }}>
      <NavBar />

      <main style={{
        flex: 1,
        maxWidth: 960,
        width: '100%',
        margin: '0 auto',
        padding: '40px 24px 80px',
        display: 'flex',
        flexDirection: 'column',
        gap: 36,
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 'var(--radius-md)',
            background: 'var(--accent-amber-bg)', border: '1px solid rgba(245,158,11,0.2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-amber)',
          }}>
            <Star size={20} fill="var(--accent-amber)" />
          </div>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', marginBottom: 2 }}>
              Bookmarked Favorites
            </h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Quick access to companies and technologies you are monitoring. Saved in your local browser.
            </p>
          </div>
        </div>

        {!hasBookmarks ? (
          /* Empty state */
          <div className="card-glass animate-fade-in-up" style={{ padding: '64px 24px', textAlign: 'center' }}>
            <Bookmark size={40} color="var(--text-muted)" style={{ margin: '0 auto 16px', opacity: 0.5 }} />
            <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
              No bookmarks yet
            </h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 360, margin: '0 auto 24px', lineHeight: 1.6 }}>
              Add companies to your monitoring list by searching, or bookmark core technographic software profiles.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
              <Link href="/" style={{
                background: 'var(--accent-blue)', color: '#fff', padding: '8px 18px',
                borderRadius: 'var(--radius-md)', fontWeight: 600, textDecoration: 'none',
                transition: 'opacity 0.15s', fontSize: 13,
              }}
                onMouseEnter={e => (e.currentTarget.style.opacity = '0.9')}
                onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
              >
                Search Companies
              </Link>
              <Link href="/technologies" style={{
                background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)',
                padding: '8px 18px', borderRadius: 'var(--radius-md)', fontWeight: 600,
                textDecoration: 'none', transition: 'all 0.15s', fontSize: 13,
              }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                Explore Tech
              </Link>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24, alignItems: 'flex-start' }}>
            {/* Bookmarked Companies Column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
                  Companies ({companies.length})
                </span>
                {companies.length > 0 && (
                  <button onClick={clearAllCompanies} style={{ fontSize: 11, background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontWeight: 600 }}>
                    Clear all
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {companies.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic', padding: 8 }}>
                    No companies bookmarked.
                  </div>
                ) : (
                  companies.map(domain => {
                    const initials = domain.slice(0, 2).toUpperCase();
                    let hash = 0;
                    const cleanDomain = domain.split('.')[0];
                    for (let i = 0; i < cleanDomain.length; i++) hash = cleanDomain.charCodeAt(i) + ((hash << 5) - hash);
                    const hue = ((hash % 360) + 360) % 360;
                    return (
                      <div key={domain} className="card-glass" style={{
                        padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)',
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                          <div style={{
                            width: 32, height: 32, borderRadius: 8,
                            background: `hsl(${hue}, 40%, 25%)`, border: `1px solid hsl(${hue}, 40%, 35%)`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 12, fontWeight: 700, color: `hsl(${hue}, 80%, 75%)`,
                            fontFamily: 'JetBrains Mono, monospace', flexShrink: 0,
                          }}>
                            {initials}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <Link href={`/company/${domain}`} style={{
                              fontSize: 14, fontWeight: 650, color: 'var(--text-primary)',
                              textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                              display: 'block', transition: 'color 0.15s',
                            }}
                              onMouseEnter={e => (e.currentTarget.style.color = 'var(--accent-blue)')}
                              onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-primary)')}
                            >
                              {domain}
                            </Link>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <a href={`https://${domain}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
                            <ExternalLink size={14} />
                          </a>
                          <button
                            onClick={() => removeCompany(domain)}
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
                            onMouseEnter={e => (e.currentTarget.style.color = 'var(--error)')}
                            onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Bookmarked Technologies Column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
                  Technologies ({technologies.length})
                </span>
                {technologies.length > 0 && (
                  <button onClick={clearAllTechs} style={{ fontSize: 11, background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontWeight: 600 }}>
                    Clear all
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {technologies.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic', padding: 8 }}>
                    No technologies bookmarked.
                  </div>
                ) : (
                  technologies.map(name => {
                    const initials = name.slice(0, 2).toUpperCase();
                    let hash = 0;
                    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
                    const hue = ((hash % 360) + 360) % 360;
                    return (
                      <div key={name} className="card-glass" style={{
                        padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)',
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                          <div style={{
                            width: 32, height: 32, borderRadius: 8,
                            background: `hsl(${hue}, 40%, 25%)`, border: `1px solid hsl(${hue}, 40%, 35%)`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 12, fontWeight: 700, color: `hsl(${hue}, 80%, 75%)`,
                            fontFamily: 'JetBrains Mono, monospace', flexShrink: 0,
                          }}>
                            {initials}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <Link href={`/technology/${encodeURIComponent(name)}`} style={{
                              fontSize: 14, fontWeight: 650, color: 'var(--text-primary)',
                              textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                              display: 'block', transition: 'color 0.15s',
                            }}
                              onMouseEnter={e => (e.currentTarget.style.color = 'var(--accent-blue)')}
                              onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-primary)')}
                            >
                              {name}
                            </Link>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <button
                            onClick={() => removeTech(name)}
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
                            onMouseEnter={e => (e.currentTarget.style.color = 'var(--error)')}
                            onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

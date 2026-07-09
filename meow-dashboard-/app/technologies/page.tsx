'use client';
export const runtime = 'edge';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { use } from 'react';
import { NavBar } from '@/components/NavBar';
import { Grid3X3, List, ChevronDown, Search } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface TechItem {
  id: string;
  name: string;
  category: string | null;
  companyCount: number;
}

const CATEGORIES = ['All', 'Cloud', 'Database', 'Payments', 'DevOps', 'Analytics', 'CRM', 'Security', 'AI/ML'];
const SORT_OPTIONS = [
  { label: 'Most used', value: 'companyCount' },
  { label: 'Name A–Z', value: 'name' },
];

function CategoryPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '6px 14px',
        borderRadius: 100,
        border: `1px solid ${active ? 'var(--accent-blue)' : 'var(--border-default)'}`,
        background: active ? 'var(--accent-blue-bg)' : 'var(--bg-elevated)',
        color: active ? 'var(--accent-blue)' : 'var(--text-secondary)',
        fontSize: 13,
        fontWeight: active ? 600 : 400,
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        fontFamily: 'Inter, sans-serif',
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </button>
  );
}

function TechCard({ tech, onClick }: { tech: TechItem; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: '20px',
        background: hovered ? 'var(--bg-hover)' : 'var(--bg-surface)',
        border: `1px solid ${hovered ? 'var(--accent-blue)' : 'var(--border-subtle)'}`,
        borderRadius: 'var(--radius-lg)',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
        fontFamily: 'Inter, sans-serif',
        width: '100%',
        transform: hovered ? 'translateY(-3px)' : 'translateY(0)',
        boxShadow: hovered ? 'var(--shadow-md)' : 'var(--shadow-xs)',
      }}
    >
      {/* Category badge */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        {tech.category ? (
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--accent-blue)',
              background: 'var(--accent-blue-bg)',
              padding: '2px 8px',
              borderRadius: 100,
            }}
          >
            {tech.category}
          </span>
        ) : (
          <span style={{ fontSize: 10, color: 'var(--text-muted)', fontStyle: 'italic' }}>Uncategorised</span>
        )}
      </div>

      {/* Name */}
      <div>
        <span
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: hovered ? 'var(--accent-blue)' : 'var(--text-primary)',
            letterSpacing: '-0.01em',
            transition: 'color 0.15s ease',
          }}
        >
          {tech.name}
        </span>
      </div>

      {/* Company count */}
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 5,
          borderTop: '1px solid var(--border-subtle)',
          paddingTop: 12,
          marginTop: 4,
        }}
      >
        <span
          style={{
            fontSize: 22,
            fontWeight: 800,
            color: 'var(--accent-blue)',
            letterSpacing: '-0.02em',
            fontFamily: 'JetBrains Mono, monospace',
          }}
        >
          {tech.companyCount}
        </span>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {tech.companyCount === 1 ? 'company' : 'companies'}
        </span>
      </div>
    </button>
  );
}

function SkeletonCard() {
  return (
    <div
      style={{
        padding: 20,
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div className="skeleton" style={{ width: 60, height: 18, borderRadius: 100 }} />
      <div className="skeleton" style={{ width: '65%', height: 20 }} />
      <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12, marginTop: 4 }}>
        <div className="skeleton" style={{ width: 40, height: 22 }} />
      </div>
    </div>
  );
}

export default function TechnologiesPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; category?: string }>;
}) {
  const params = use(searchParams);
  const router = useRouter();
  const [techs, setTechs] = useState<TechItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<string>(params.sort || 'companyCount');
  const [category, setCategory] = useState<string>(params.category || '');
  const [search, setSearch] = useState('');
  const [sortOpen, setSortOpen] = useState(false);

  const fetchTechs = useCallback(async (sortVal: string, catVal: string) => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ sort: sortVal, limit: '200' });
      if (catVal) p.set('category', catVal);
      const res = await fetch(`${API}/technologies?${p}`);
      if (!res.ok) throw new Error('Failed');
      const data = await res.json();
      // Normalise — API returns companyCount as string from SQL
      setTechs(
        (Array.isArray(data) ? data : data.value ?? []).map((t: TechItem) => ({
          ...t,
          companyCount: Number(t.companyCount),
        }))
      );
    } catch {
      setTechs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTechs(sort, category);
  }, [sort, category, fetchTechs]);

  const displayed = techs.filter(
    (t) => !search || t.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleSort = (v: string) => {
    setSort(v);
    setSortOpen(false);
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)' }}>
      <NavBar />

      <main style={{ maxWidth: 1100, margin: '0 auto', padding: 'clamp(32px, 5vw, 56px) 24px 80px' }}>
        {/* Page header */}
        <div style={{ marginBottom: 36 }}>
          <h1
            style={{
              fontSize: 'clamp(24px, 4vw, 36px)',
              fontWeight: 800,
              color: 'var(--text-primary)',
              letterSpacing: '-0.02em',
              marginBottom: 6,
            }}
          >
            All Technologies
          </h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
            {loading ? 'Loading…' : `${techs.length} technologies tracked`}
          </p>
        </div>

        {/* Controls row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            marginBottom: 28,
            flexWrap: 'wrap',
          }}
        >
          {/* Search */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 14px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-default)',
              borderRadius: 'var(--radius-md)',
              flex: '1 1 180px',
              maxWidth: 260,
            }}
          >
            <Search size={14} color="var(--text-muted)" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by name…"
              style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                background: 'transparent',
                color: 'var(--text-primary)',
                fontSize: 13,
                fontFamily: 'Inter, sans-serif',
              }}
            />
          </div>

          {/* Sort dropdown */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setSortOpen((o) => !o)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 12px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-secondary)',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
                fontFamily: 'Inter, sans-serif',
                whiteSpace: 'nowrap',
              }}
            >
              {SORT_OPTIONS.find((o) => o.value === sort)?.label ?? 'Sort'}
              <ChevronDown
                size={13}
                style={{ transition: 'transform 0.15s', transform: sortOpen ? 'rotate(180deg)' : 'none' }}
              />
            </button>
            {sortOpen && (
              <div
                className="animate-fade-in-down"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 4px)',
                  left: 0,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-default)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  zIndex: 50,
                  minWidth: 150,
                  boxShadow: 'var(--shadow-md)',
                }}
              >
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleSort(opt.value)}
                    style={{
                      width: '100%',
                      padding: '9px 14px',
                      background: sort === opt.value ? 'var(--bg-active)' : 'transparent',
                      border: 'none',
                      color: sort === opt.value ? 'var(--accent-blue)' : 'var(--text-primary)',
                      fontSize: 13,
                      fontWeight: sort === opt.value ? 600 : 400,
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontFamily: 'Inter, sans-serif',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Category pills */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 28,
          }}
        >
          {CATEGORIES.map((cat) => (
            <CategoryPill
              key={cat}
              label={cat}
              active={cat === 'All' ? !category : category === cat}
              onClick={() => setCategory(cat === 'All' ? '' : cat)}
            />
          ))}
        </div>

        {/* Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: 16,
          }}
        >
          {loading
            ? Array.from({ length: 12 }).map((_, i) => <SkeletonCard key={i} />)
            : displayed.length === 0
            ? (
              <div
                style={{
                  gridColumn: '1 / -1',
                  textAlign: 'center',
                  padding: '60px 24px',
                  color: 'var(--text-muted)',
                  fontSize: 14,
                }}
              >
                No technologies found.
              </div>
            )
            : displayed.map((tech) => (
                <TechCard
                  key={tech.id}
                  tech={tech}
                  onClick={() => router.push(`/technology/${encodeURIComponent(tech.name)}`)}
                />
              ))}
        </div>
      </main>
    </div>
  );
}


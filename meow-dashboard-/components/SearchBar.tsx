'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Search, X } from 'lucide-react';

export interface TechSuggestion {
  id: string;
  name: string;
  category: string | null;
}

interface SearchBarProps {
  onSelect: (tech: TechSuggestion) => void;
  onQueryChange?: (q: string) => void;
}

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export function SearchBar({ onSelect, onQueryChange }: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<TechSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Debounced fetch
  const fetchSuggestions = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) { setSuggestions([]); setOpen(false); return; }
    
    const isDomainPattern = trimmed.includes('.') && trimmed.length > 3 && !trimmed.startsWith('.') && !trimmed.endsWith('.');
    
    setLoading(true);
    try {
      const res = await fetch(`${API}/technologies/search?q=${encodeURIComponent(trimmed)}`);
      const data: TechSuggestion[] = await res.json();
      
      const finalSuggestions = [...data];
      if (isDomainPattern) {
        // Add custom domain analysis suggestion at the top
        finalSuggestions.unshift({
          id: 'domain-analysis-item',
          name: trimmed.toLowerCase(),
          category: 'Company Profile',
          isDomain: true,
        } as any);
      }
      
      setSuggestions(finalSuggestions);
      setOpen(finalSuggestions.length > 0);
      setHighlighted(-1);
    } catch {
      if (isDomainPattern) {
        setSuggestions([{
          id: 'domain-analysis-item',
          name: trimmed.toLowerCase(),
          category: 'Company Profile',
          isDomain: true,
        } as any]);
        setOpen(true);
      } else {
        setSuggestions([]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => fetchSuggestions(query), 250);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [query, fetchSuggestions]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlighted(h => Math.min(h + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const idx = highlighted >= 0 ? highlighted : 0;
      if (suggestions[idx]) selectTech(suggestions[idx]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const selectTech = (tech: TechSuggestion) => {
    setQuery(tech.name);
    setOpen(false);
    setSuggestions([]);
    onSelect(tech);
    onQueryChange?.(tech.name);
  };

  const clearSearch = () => {
    setQuery('');
    setSuggestions([]);
    setOpen(false);
    inputRef.current?.focus();
    onQueryChange?.('');
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      {/* Input wrapper */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          background: 'var(--bg-surface)',
          border: `2px solid ${open || query ? 'var(--accent-blue)' : 'var(--border-default)'}`,
          borderRadius: 'var(--radius-lg)',
          padding: '14px 18px',
          transition: 'border-color 0.15s ease',
          boxShadow: open || query ? '0 0 0 3px rgba(59,130,246,0.12)' : 'none',
        }}
      >
        {loading
          ? <span className="spinner" style={{ flexShrink: 0 }} />
          : <Search size={20} color="var(--text-muted)" style={{ flexShrink: 0 }} />
        }
        <input
          ref={inputRef}
          value={query}
          onChange={e => { setQuery(e.target.value); onQueryChange?.(e.target.value); }}
          onKeyDown={handleKeyDown}
          onFocus={() => { if (suggestions.length > 0) setOpen(true); }}
          placeholder="Search a technology, e.g. Oracle, MongoDB, Stripe..."
          autoComplete="off"
          spellCheck={false}
          style={{
            flex: 1,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: 'var(--text-primary)',
            fontSize: 17,
            fontFamily: 'Inter, sans-serif',
            fontWeight: 500,
          }}
        />
        {query && (
          <button
            onClick={clearSearch}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              flexShrink: 0,
              padding: 2,
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {open && suggestions.length > 0 && (
        <div
          className="animate-fade-in-down"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-default)',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            zIndex: 100,
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          {suggestions.map((s, i) => (
            <button
              key={s.id}
              onMouseDown={() => selectTech(s)}
              onMouseEnter={() => setHighlighted(i)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '11px 18px',
                background: highlighted === i ? 'var(--bg-hover)' : 'transparent',
                border: 'none',
                borderBottom: i < suggestions.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                cursor: 'pointer',
                color: 'var(--text-primary)',
                fontFamily: 'Inter, sans-serif',
                textAlign: 'left',
                transition: 'background 0.1s ease',
              }}
            >
              <span style={{ fontWeight: 500, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                {(s as any).isDomain ? `🔍 Analyze domain: ` : ''}
                <span style={{ color: (s as any).isDomain ? 'var(--accent-blue)' : 'inherit', fontWeight: (s as any).isDomain ? 600 : 500 }}>
                  {s.name}
                </span>
              </span>
              {s.category && (
                <span style={{
                  fontSize: 11,
                  fontWeight: 500,
                  color: (s as any).isDomain ? 'var(--accent-amber)' : 'var(--accent-blue)',
                  background: (s as any).isDomain ? 'var(--accent-amber-bg)' : 'var(--accent-blue-bg)',
                  border: (s as any).isDomain ? '1px solid rgba(245,158,11,0.2)' : '1px solid rgba(79,142,247,0.2)',
                  padding: '2px 8px',
                  borderRadius: 100,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}>
                  {s.category}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

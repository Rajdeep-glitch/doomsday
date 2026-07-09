'use client';

import { useState } from 'react';
import { ChevronDown, X, SlidersHorizontal } from 'lucide-react';

export interface Filters {
  country: string;
  state: string;
  industry: string;
  minConfidence: number;
}

interface FilterBarProps {
  filters: Filters;
  onChange: (f: Filters) => void;
}

type FilterKey = keyof Filters;

const CONFIDENCE_OPTIONS = [
  { label: 'Any', value: 0 },
  { label: '25+', value: 25 },
  { label: '50+', value: 50 },
  { label: '75+', value: 75 },
  { label: '90+', value: 90 },
];

function FilterChip({
  label,
  value,
  children,
  onClear,
}: {
  label: string;
  value: string | number;
  children: React.ReactNode;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const isActive = Boolean(value && value !== 0);

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '7px 12px',
          borderRadius: 100,
          border: `1px solid ${isActive ? 'var(--accent-amber)' : 'var(--border-default)'}`,
          background: isActive ? 'var(--accent-amber-bg)' : 'var(--bg-elevated)',
          color: isActive ? 'var(--accent-amber)' : 'var(--text-secondary)',
          fontSize: 13,
          fontWeight: 500,
          cursor: 'pointer',
          transition: 'all 0.15s ease',
          fontFamily: 'Inter, sans-serif',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
        {isActive && (
          <span style={{
            background: 'var(--accent-amber)',
            color: '#000',
            borderRadius: 100,
            padding: '1px 7px',
            fontSize: 11,
            fontWeight: 700,
          }}>
            {value}
          </span>
        )}
        <ChevronDown
          size={13}
          style={{
            transition: 'transform 0.15s ease',
            transform: open ? 'rotate(180deg)' : 'none',
          }}
        />
      </button>

      {open && (
        <div
          className="animate-fade-in-down"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-default)',
            borderRadius: 'var(--radius-md)',
            padding: 12,
            zIndex: 50,
            minWidth: 200,
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          {children}
          <div style={{ display: 'flex', gap: 8, marginTop: 10, justifyContent: 'flex-end' }}>
            {isActive && (
              <button
                onClick={() => { onClear(); setOpen(false); }}
                style={{
                  padding: '5px 10px', fontSize: 12, borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-default)', background: 'none',
                  color: 'var(--text-muted)', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                }}
              >
                Clear
              </button>
            )}
            <button
              onClick={() => setOpen(false)}
              style={{
                padding: '5px 10px', fontSize: 12, borderRadius: 'var(--radius-sm)',
                border: 'none', background: 'var(--accent-blue)', color: '#fff',
                cursor: 'pointer', fontFamily: 'Inter, sans-serif', fontWeight: 600,
              }}
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TextFilterContent({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 6 }}>
        {label}
      </label>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={`e.g. ${label === 'Country' ? 'United States' : label === 'State' ? 'California' : 'SaaS'}`}
        style={{
          width: '100%',
          padding: '8px 10px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-default)',
          borderRadius: 'var(--radius-sm)',
          color: 'var(--text-primary)',
          fontSize: 13,
          outline: 'none',
          fontFamily: 'Inter, sans-serif',
        }}
      />
    </div>
  );
}

export function FilterBar({ filters, onChange }: FilterBarProps) {
  const update = (key: FilterKey, value: string | number) =>
    onChange({ ...filters, [key]: value });

  const hasActiveFilters = filters.country || filters.state || filters.industry || filters.minConfidence > 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <SlidersHorizontal size={15} color="var(--text-muted)" />

      <FilterChip
        label="Country"
        value={filters.country}
        onClear={() => update('country', '')}
      >
        <TextFilterContent
          label="Country"
          value={filters.country}
          onChange={v => update('country', v)}
        />
      </FilterChip>

      <FilterChip
        label="State"
        value={filters.state}
        onClear={() => update('state', '')}
      >
        <TextFilterContent
          label="State"
          value={filters.state}
          onChange={v => update('state', v)}
        />
      </FilterChip>

      <FilterChip
        label="Industry"
        value={filters.industry}
        onClear={() => update('industry', '')}
      >
        <TextFilterContent
          label="Industry"
          value={filters.industry}
          onChange={v => update('industry', v)}
        />
      </FilterChip>

      <FilterChip
        label="Min Confidence"
        value={filters.minConfidence > 0 ? `${filters.minConfidence}+` : 0}
        onClear={() => update('minConfidence', 0)}
      >
        <div>
          <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 8 }}>
            Authenticity Threshold
          </label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {CONFIDENCE_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => update('minConfidence', opt.value)}
                style={{
                  padding: '5px 12px',
                  borderRadius: 100,
                  border: `1px solid ${filters.minConfidence === opt.value ? 'var(--accent-blue)' : 'var(--border-default)'}`,
                  background: filters.minConfidence === opt.value ? 'var(--accent-blue-bg)' : 'transparent',
                  color: filters.minConfidence === opt.value ? 'var(--accent-blue)' : 'var(--text-secondary)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </FilterChip>

      {hasActiveFilters && (
        <button
          onClick={() => onChange({ country: '', state: '', industry: '', minConfidence: 0 })}
          style={{
            display: 'flex', alignItems: 'center', gap: 4,
            padding: '6px 10px',
            borderRadius: 100,
            border: 'none',
            background: 'none',
            color: 'var(--text-muted)',
            fontSize: 12,
            cursor: 'pointer',
            fontFamily: 'Inter, sans-serif',
          }}
        >
          <X size={12} />
          Clear all
        </button>
      )}
    </div>
  );
}

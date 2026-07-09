'use client';

interface ConfidenceBadgeProps {
  score: number; // 0–100
  showLabel?: boolean;
}

function getConfidenceColor(score: number): string {
  if (score >= 90) return '#93c5fd';
  if (score >= 75) return '#60a5fa';
  if (score >= 60) return '#3b82f6';
  if (score >= 40) return '#2563eb';
  if (score >= 20) return '#1d4ed8';
  return '#1e3a5f';
}

function getConfidenceBg(score: number): string {
  if (score >= 75) return 'rgba(59,130,246,0.15)';
  if (score >= 50) return 'rgba(59,130,246,0.10)';
  if (score >= 25) return 'rgba(59,130,246,0.07)';
  return 'rgba(59,130,246,0.04)';
}

function getConfidenceLabel(score: number): string {
  if (score >= 90) return 'Verified';
  if (score >= 70) return 'Likely';
  if (score >= 50) return 'Moderate';
  return 'Low';
}

export function ConfidenceBadge({ score, showLabel = true }: ConfidenceBadgeProps) {
  const color = getConfidenceColor(score);
  const bg = getConfidenceBg(score);
  const pct = Math.min(100, Math.max(0, score));

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {/* Bar */}
      <div style={{
        width: 56,
        height: 5,
        borderRadius: 100,
        background: 'var(--border-subtle)',
        overflow: 'hidden',
        flexShrink: 0,
      }}>
        <div style={{
          width: `${pct}%`,
          height: '100%',
          background: color,
          borderRadius: 100,
          transition: 'width 0.3s ease',
        }} />
      </div>

      {/* Badge */}
      <span style={{
        fontSize: 11,
        fontWeight: 700,
        color,
        background: bg,
        border: `1px solid ${color}30`,
        padding: '2px 7px',
        borderRadius: 100,
        fontFamily: 'JetBrains Mono, monospace',
        letterSpacing: '0.02em',
        flexShrink: 0,
        minWidth: 30,
        textAlign: 'center',
      }}>
        {pct}
      </span>

      {showLabel && (
        <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>
          {getConfidenceLabel(pct)}
        </span>
      )}
    </div>
  );
}


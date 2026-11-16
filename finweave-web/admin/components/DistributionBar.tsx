import React from 'react';

export interface DistributionSegment {
  label: string;
  value: number;
  pct: number;
  color: string;
}

interface DistributionBarProps {
  title: string;
  segments: DistributionSegment[];
  totalLabel?: string;
}

export function DistributionBar({ title, segments, totalLabel }: DistributionBarProps) {
  const ariaDescription = segments.map(s => `${s.label}: ${s.value} (${s.pct}%)`).join(', ');

  return (
    <div className="distribution-block">
      <div className="row between">
        <strong>{title}</strong>
        {totalLabel && <span className="small muted">{totalLabel}</span>}
      </div>
      <div
        className="distribution-bar"
        role="meter"
        aria-label={`${title}: ${ariaDescription}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={100}
      >
        {segments.map((seg, idx) => (
          <div
            key={idx}
            className="distribution-seg"
            style={{ width: `${Math.max(seg.pct, seg.value > 0 ? 3 : 0)}%`, backgroundColor: seg.color }}
            title={`${seg.label}: ${seg.value} (${seg.pct}%)`}
          />
        ))}
      </div>
      <div className="distribution-legend row wrap">
        {segments.map((seg, idx) => (
          <div key={idx} className="legend-item row">
            <span className="legend-dot" style={{ backgroundColor: seg.color }} />
            <span className="small">
              {seg.label}: <strong>{seg.value}</strong> ({seg.pct}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

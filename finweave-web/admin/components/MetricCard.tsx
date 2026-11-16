import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: LucideIcon;
  tone?: 'normal' | 'healthy' | 'warning' | 'error';
}

export function MetricCard({ label, value, subtext, icon: Icon, tone = 'normal' }: MetricCardProps) {
  const toneClass =
    tone === 'healthy'
      ? 'metric-healthy'
      : tone === 'warning'
        ? 'metric-warning'
        : tone === 'error'
          ? 'metric-error'
          : '';

  return (
    <article className={`card metric-card ${toneClass}`}>
      <div className="row between">
        <span className="small muted">{label}</span>
        {Icon && <Icon size={20} className="muted" />}
      </div>
      <strong className="metric-val">{value}</strong>
      {subtext && <p className="small muted metric-subtext">{subtext}</p>}
    </article>
  );
}

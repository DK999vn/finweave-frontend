import React from 'react';

interface SparklineProps {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
  label?: string;
}

export function Sparkline({ data, width = 160, height = 36, color = '#9a261f', label = 'Lưu lượng RPS' }: SparklineProps) {
  if (!data.length) {
    return <div className="sparkline-empty small muted">Đang thu thập dữ liệu…</div>;
  }

  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;

  const points = data
    .map((val, idx) => {
      const x = (idx / Math.max(data.length - 1, 1)) * (width - 8) + 4;
      const y = height - 4 - ((val - min) / range) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const currentVal = data[data.length - 1] ?? 0;

  return (
    <div className="sparkline-wrap" title={`${label}: hiện tại ${currentVal} req/s`}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${label} biểu đồ: hiện tại ${currentVal} req/s`}
      >
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
        {data.length > 0 && (
          <circle
            cx={((data.length - 1) / Math.max(data.length - 1, 1)) * (width - 8) + 4}
            cy={height - 4 - ((currentVal - min) / range) * (height - 8)}
            r="3"
            fill={color}
          />
        )}
      </svg>
      <span className="sparkline-badge small">
        <strong>{currentVal}</strong> rps
      </span>
    </div>
  );
}

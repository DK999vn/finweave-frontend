import { lazy, Suspense } from 'react';
import type { ComponentProps } from 'react';

const Renderer = lazy(() => import('./ForecastChart').then(({ ForecastChart }) => ({ default: ForecastChart })));

export function ForecastChart(props: ComponentProps<typeof Renderer>) {
  return <Suspense fallback={<div className="chart" role="status">Đang tải biểu đồ…</div>}>
    <Renderer {...props} />
  </Suspense>;
}

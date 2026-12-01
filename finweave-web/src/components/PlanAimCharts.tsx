import { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';
import type { EvaluatedWorkbook, GoalRoadmapResult, PlanAimSheetKey } from '../domain/plan-aim-engine';

interface PlanAimChartsProps {
  sheet: PlanAimSheetKey;
  evaluated: EvaluatedWorkbook;
  goalPlan?: GoalRoadmapResult | null;
  masked?: boolean;
}

const PALETTE = {
  emerald: '#c83228',
  emeraldBright: '#e5b24c',
  teal: '#269b86',
  ocean: '#5c7ce0',
  gold: '#c28a22',
  crimson: '#a3203f',
  slate: '#475569',
};

function useThemeColors() {
  const [isDark, setIsDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark',
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const sync = () => setIsDark(document.documentElement.dataset.theme === 'dark');
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  return {
    isDark,
    text: isDark ? '#efeae6' : '#241a18',
    muted: isDark ? '#ada094' : '#6f615e',
    grid: isDark ? 'rgba(173, 159, 147, 0.16)' : 'rgba(70, 22, 17, 0.1)',
    tooltipBg: isDark ? '#211412' : '#ffffff',
    tooltipBorder: isDark ? '#442e28' : '#e1dad4',
  };
}

function fmtCompactVnd(val: number, masked?: boolean) {
  if (masked) return '••• ₫';
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)} tỷ`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)} tr`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}k`;
  return `${sign}${Math.round(abs)} đ`;
}

function fmtFullVnd(val: number, masked?: boolean) {
  if (masked) return '•••••• ₫';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(val))} ₫`;
}

function escHtml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function axisTooltipFormatter(params: any, masked?: boolean, prefix = ''): string {
  const list = Array.isArray(params) ? params : [params];
  const heading = escHtml(`${prefix}${list[0]?.axisValue ?? ''}`);
  const rows = list
    .map(
      (p: any) =>
        `${p.marker ?? ''} ${escHtml(p.seriesName)}: <strong>${escHtml(fmtFullVnd(Number(p.value), masked))}</strong>`,
    )
    .join('<br/>');
  return `<div><strong>${heading}</strong><br/>${rows}</div>`;
}

function ChartBox({
  title,
  subtitle,
  option,
  height = 280,
}: {
  title: string;
  subtitle?: string;
  option: echarts.EChartsOption;
  height?: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const chart = echarts.init(el);
    chartRef.current = chart;
    chart.setOption(option, true);
    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (chartRef.current) {
      chartRef.current.setOption(option, true);
    }
  }, [option]);

  return (
    <div className="pa-chart-card">
      <div className="pa-chart-head">
        <strong>{title}</strong>
        {subtitle && <span>{subtitle}</span>}
      </div>
      <div ref={hostRef} className="pa-chart-canvas" style={{ height }} />
    </div>
  );
}

export function PlanAimCharts({ sheet, evaluated, goalPlan, masked }: PlanAimChartsProps) {
  const theme = useThemeColors();
  const baseTextStyle = { fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif', color: theme.text };

  if (sheet === 'goals') {
    const overviewOption: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      textStyle: baseTextStyle,
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text },
        formatter: (params: any) => axisTooltipFormatter(params, masked),
      },
      legend: { bottom: 0, textStyle: { color: theme.muted } },
      grid: { top: 20, left: 64, right: 18, bottom: 38 },
      xAxis: {
        type: 'category',
        data: ['Thu nhập', 'Tiết kiệm / Mục tiêu', 'Chi tiêu', 'Số dư cuối kỳ'],
        axisLabel: { color: theme.muted },
        axisLine: { lineStyle: { color: theme.grid } },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: theme.muted, formatter: (v: number) => fmtCompactVnd(v, masked) },
        splitLine: { lineStyle: { color: theme.grid } },
      },
      series: [
        {
          name: 'Mục tiêu (Goal)',
          type: 'bar',
          barMaxWidth: 28,
          itemStyle: { color: PALETTE.ocean, borderRadius: [6, 6, 0, 0] },
          data: [
            evaluated.goals.incomeGoal,
            evaluated.goals.savingsGoal,
            evaluated.goals.expenseGoal,
            evaluated.goals.endingBalanceGoal,
          ],
        },
        {
          name: 'Thực tế (Actual)',
          type: 'bar',
          barMaxWidth: 28,
          itemStyle: { color: PALETTE.teal, borderRadius: [6, 6, 0, 0] },
          data: [
            evaluated.goals.incomeActual,
            evaluated.goals.savingsActual,
            evaluated.goals.expenseActual,
            evaluated.goals.endingBalanceActual,
          ],
        },
      ],
    };

    const secondOption: echarts.EChartsOption = goalPlan && goalPlan.yearlySchedule.length
      ? {
          backgroundColor: 'transparent',
          textStyle: baseTextStyle,
          tooltip: {
            trigger: 'axis',
            backgroundColor: theme.tooltipBg,
            borderColor: theme.tooltipBorder,
            textStyle: { color: theme.text },
            formatter: (params: any) => axisTooltipFormatter(params, masked, 'Năm '),
          },
          legend: { bottom: 0, textStyle: { color: theme.muted } },
          grid: { top: 20, left: 68, right: 20, bottom: 38 },
          xAxis: {
            type: 'category',
            data: goalPlan.yearlySchedule.map((y) => `${y.year}`),
            axisLabel: { color: theme.muted },
          },
          yAxis: {
            type: 'value',
            axisLabel: { color: theme.muted, formatter: (v: number) => fmtCompactVnd(v, masked) },
            splitLine: { lineStyle: { color: theme.grid } },
          },
          series: [
            {
              name: 'Góp gốc trong năm',
              type: 'bar',
              barMaxWidth: 26,
              itemStyle: { color: PALETTE.emeraldBright, borderRadius: [6, 6, 0, 0] },
              data: goalPlan.yearlySchedule.map((y) => y.annualContributionVnd),
            },
            {
              name: goalPlan.goalType === 'debt' ? 'Dư nợ còn lại' : 'Số dư tích lũy cuối năm',
              type: 'line',
              smooth: true,
              symbolSize: 8,
              itemStyle: { color: PALETTE.gold },
              lineStyle: { width: 3 },
              data: goalPlan.yearlySchedule.map((y) => y.endingBalanceVnd),
            },
          ],
        }
      : {
          backgroundColor: 'transparent',
          textStyle: baseTextStyle,
          tooltip: {
            trigger: 'axis',
            backgroundColor: theme.tooltipBg,
            borderColor: theme.tooltipBorder,
            textStyle: { color: theme.text },
            formatter: (params: any) => axisTooltipFormatter(params, masked),
          },
          legend: { bottom: 0, textStyle: { color: theme.muted } },
          grid: { top: 18, left: 130, right: 24, bottom: 36 },
          xAxis: {
            type: 'value',
            axisLabel: { color: theme.muted, formatter: (v: number) => fmtCompactVnd(v, masked) },
            splitLine: { lineStyle: { color: theme.grid } },
          },
          yAxis: {
            type: 'category',
            data: evaluated.goals.itemsWithDiff.filter((i) => i.group === 'expense').map((i) => i.label),
            axisLabel: { color: theme.muted },
          },
          series: [
            {
              name: 'Hạn mức Plan',
              type: 'bar',
              itemStyle: { color: PALETTE.ocean },
              data: evaluated.goals.itemsWithDiff.filter((i) => i.group === 'expense').map((i) => i.goal),
            },
            {
              name: 'Chi thực tế',
              type: 'bar',
              itemStyle: { color: PALETTE.gold },
              data: evaluated.goals.itemsWithDiff.filter((i) => i.group === 'expense').map((i) => i.actual),
            },
          ],
        };

    return (
      <div className="pa-charts-grid pa-charts-2col">
        <ChartBox
          title="Financial Outlook: Goal vs Actual"
          subtitle="Theo mẫu Excel Financial Goals Worksheet"
          option={overviewOption}
        />
        <ChartBox
          title={goalPlan ? `Lộ trình tích lũy: ${goalPlan.goalName}` : 'Chi tiết Hạn mức vs Thực chi'}
          subtitle={goalPlan ? `Kỳ hạn ${goalPlan.horizonMonths} tháng` : 'Đối chiếu theo danh mục'}
          option={secondOption}
        />
      </div>
    );
  }

  if (sheet === 'fiveYear') {
    const years = evaluated.fiveYear.years;
    const labels = years.map((y) => y.yearLabel);

    const pnlOption: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      textStyle: baseTextStyle,
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text },
        formatter: (params: any) => axisTooltipFormatter(params, masked, 'Năm '),
      },
      legend: { bottom: 0, textStyle: { color: theme.muted } },
      grid: { top: 20, left: 68, right: 20, bottom: 38 },
      xAxis: { type: 'category', data: labels, axisLabel: { color: theme.muted } },
      yAxis: {
        type: 'value',
        axisLabel: { color: theme.muted, formatter: (v: number) => fmtCompactVnd(v, masked) },
        splitLine: { lineStyle: { color: theme.grid } },
      },
      series: [
        { name: 'Tổng Thu nhập', type: 'bar', barMaxWidth: 24, itemStyle: { color: PALETTE.teal, borderRadius: [5, 5, 0, 0] }, data: years.map((y) => y.revenue) },
        { name: 'Tổng Chi phí', type: 'bar', barMaxWidth: 24, itemStyle: { color: PALETTE.crimson, borderRadius: [5, 5, 0, 0] }, data: years.map((y) => y.expenses) },
        { name: 'Thặng dư ròng', type: 'line', smooth: true, symbolSize: 8, itemStyle: { color: PALETTE.emeraldBright }, lineStyle: { width: 3 }, data: years.map((y) => y.netIncome) },
      ],
    };

    const balanceOption: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      textStyle: baseTextStyle,
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text },
        formatter: (params: any) => axisTooltipFormatter(params, masked, 'Năm '),
      },
      legend: { bottom: 0, textStyle: { color: theme.muted } },
      grid: { top: 20, left: 68, right: 20, bottom: 38 },
      xAxis: { type: 'category', data: labels, axisLabel: { color: theme.muted } },
      yAxis: {
        type: 'value',
        axisLabel: { color: theme.muted, formatter: (v: number) => fmtCompactVnd(v, masked) },
        splitLine: { lineStyle: { color: theme.grid } },
      },
      series: [
        { name: 'Tổng Tài sản', type: 'bar', barMaxWidth: 24, itemStyle: { color: PALETTE.ocean, borderRadius: [5, 5, 0, 0] }, data: years.map((y) => y.totalAssets) },
        { name: 'Nợ phải trả', type: 'bar', barMaxWidth: 24, itemStyle: { color: PALETTE.gold, borderRadius: [5, 5, 0, 0] }, data: years.map((y) => y.liabilities) },
        { name: 'Tài sản ròng (Net Worth)', type: 'line', smooth: true, symbolSize: 8, itemStyle: { color: PALETTE.teal }, lineStyle: { width: 3 }, data: years.map((y) => y.netWorth) },
      ],
    };

    return (
      <div className="pa-charts-grid pa-charts-2col">
        <ChartBox
          title="5-Year Income & Cash Surplus Projection"
          subtitle="Theo mẫu Excel 5-Year Financial Planning"
          option={pnlOption}
        />
        <ChartBox
          title="Balance Sheet: Tài sản, Nợ & Net Worth"
          subtitle="Theo dõi sức khỏe tài sản ròng 5 năm"
          option={balanceOption}
        />
      </div>
    );
  }

  // Sheet 3: What-If Analysis — 4 charts modeled after Excel template!
  const scenarios = evaluated.whatIf.scenarios;
  const sLabels = scenarios.map((s) => s.name);

  const mkSimpleBar = (values: number[], color: string, name: string): echarts.EChartsOption => ({
    backgroundColor: 'transparent',
    textStyle: baseTextStyle,
    tooltip: {
      trigger: 'axis',
      backgroundColor: theme.tooltipBg,
      borderColor: theme.tooltipBorder,
      textStyle: { color: theme.text },
      formatter: (params: any) => {
        const p = Array.isArray(params) ? params[0] : params;
        return `<strong>${escHtml(p?.name)}</strong><br/>${escHtml(p?.seriesName)}: <strong>${escHtml(fmtFullVnd(Number(p?.value ?? 0), masked))}</strong>`;
      },
    },
    grid: { top: 18, left: 64, right: 16, bottom: 42 },
    xAxis: { type: 'category', data: sLabels, axisLabel: { color: theme.muted, fontSize: 11, interval: 0, rotate: 10 } },
    yAxis: {
      type: 'value',
      axisLabel: { color: theme.muted, formatter: (v: number) => fmtCompactVnd(v, masked) },
      splitLine: { lineStyle: { color: theme.grid } },
    },
    series: [{ name, type: 'bar', barMaxWidth: 32, itemStyle: { color, borderRadius: [6, 6, 0, 0] }, data: values }],
  });

  const doughnutOption: echarts.EChartsOption = {
    backgroundColor: 'transparent',
    textStyle: baseTextStyle,
    tooltip: {
      trigger: 'item',
      backgroundColor: theme.tooltipBg,
      borderColor: theme.tooltipBorder,
      textStyle: { color: theme.text },
      formatter: (p: any) => `${escHtml(p?.name)}<br/>Thặng dư: <strong>${escHtml(fmtFullVnd(Number(p?.value ?? 0), masked))}</strong> (${escHtml(p?.percent)}%)`,
    },
    legend: { bottom: 0, textStyle: { color: theme.muted, fontSize: 11 } },
    color: [PALETTE.teal, PALETTE.emeraldBright, PALETTE.ocean, PALETTE.gold],
    series: [
      {
        name: 'Biên thặng dư năm',
        type: 'pie',
        radius: ['46%', '72%'],
        center: ['50%', '44%'],
        itemStyle: { borderRadius: 6, borderColor: theme.isDark ? '#1c110f' : '#ffffff', borderWidth: 2 },
        label: { color: theme.text, formatter: '{b}: {d}%', fontSize: 11 },
        data: scenarios.map((s) => ({
          name: s.name,
          value: Math.max(0, s.margin),
        })),
      },
    ],
  };

  const overallCompareOption: echarts.EChartsOption = {
    backgroundColor: 'transparent',
    textStyle: baseTextStyle,
    tooltip: {
      trigger: 'axis',
      backgroundColor: theme.tooltipBg,
      borderColor: theme.tooltipBorder,
      textStyle: { color: theme.text },
      formatter: (params: any) => axisTooltipFormatter(params, masked),
    },
    legend: { bottom: 0, textStyle: { color: theme.muted, fontSize: 11 } },
    grid: { top: 18, left: 64, right: 16, bottom: 48 },
    xAxis: { type: 'category', data: sLabels, axisLabel: { color: theme.muted, fontSize: 11, interval: 0, rotate: 10 } },
    yAxis: {
      type: 'value',
      axisLabel: { color: theme.muted, formatter: (v: number) => fmtCompactVnd(v, masked) },
      splitLine: { lineStyle: { color: theme.grid } },
    },
    series: [
      { name: 'Tổng Thu nhập', type: 'bar', barMaxWidth: 20, itemStyle: { color: PALETTE.teal, borderRadius: [4, 4, 0, 0] }, data: scenarios.map((s) => s.totalIncome) },
      { name: 'Tổng Chi phí', type: 'bar', barMaxWidth: 20, itemStyle: { color: PALETTE.crimson, borderRadius: [4, 4, 0, 0] }, data: scenarios.map((s) => s.totalCost) },
      { name: 'Thặng dư tiết kiệm', type: 'bar', barMaxWidth: 20, itemStyle: { color: PALETTE.ocean, borderRadius: [4, 4, 0, 0] }, data: scenarios.map((s) => s.margin) },
    ],
  };

  return (
    <div className="pa-charts-grid pa-charts-2col">
      <ChartBox
        title="Biểu đồ 1: Chi cố định theo 4 kịch bản (Fixed Commitments)"
        subtitle="Toggles 'X' tự động cộng dồn"
        option={mkSimpleBar(scenarios.map((s) => s.fixedCost), PALETTE.ocean, 'Chi cố định')}
        height={255}
      />
      <ChartBox
        title="Biểu đồ 2: Chi sinh hoạt biến đổi (Living Expenses %)"
        subtitle="Điều chỉnh theo hệ số % mỗi kịch bản"
        option={mkSimpleBar(scenarios.map((s) => s.variableCost), PALETTE.gold, 'Chi biến đổi')}
        height={255}
      />
      <ChartBox
        title="Biểu đồ 3: Tỷ trọng Thặng dư Tiết kiệm (Doughnut Chart)"
        subtitle="Biên tiết kiệm giữa 4 kịch bản"
        option={doughnutOption}
        height={255}
      />
      <ChartBox
        title="Biểu đồ 4: Tổng Thu nhập vs Tổng Chi phí (Overall Comparison)"
        subtitle="Theo mẫu Excel What-If Analysis"
        option={overallCompareOption}
        height={255}
      />
    </div>
  );
}

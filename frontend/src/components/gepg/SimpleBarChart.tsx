// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ One-series bar chart for reports and the dashboard
// └──────────────────────────────────────────────────────────────────────────┘

import Chart from 'react-apexcharts';
import type { ApexOptions } from 'apexcharts';

interface Props {
  categories: string[];
  values: number[];
  name: string;
  horizontal?: boolean;
  height?: number;
  color?: string;
}

const compact = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}K` : String(Math.round(n)));

export default function SimpleBarChart({ categories, values, name, horizontal = false, height = 260, color = '#465fff' }: Props) {
  const options: ApexOptions = {
    colors: [color],
    chart: { fontFamily: 'Outfit, sans-serif', type: 'bar', toolbar: { show: false }, animations: { enabled: false } },
    plotOptions: { bar: { horizontal, columnWidth: '55%', borderRadius: 4, borderRadiusApplication: 'end' } },
    dataLabels: { enabled: false },
    xaxis: { categories, labels: { rotate: horizontal ? 0 : -45, trim: true, hideOverlappingLabels: true, formatter: horizontal ? (v: string) => compact(Number(v)) : undefined } },
    yaxis: { labels: { formatter: horizontal ? undefined : (v: number) => compact(v) } },
    grid: { borderColor: '#e5e7eb', strokeDashArray: 3 },
    tooltip: { y: { formatter: (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 }) } },
    legend: { show: false },
    noData: { text: 'Nothing in this period' }
  };
  return <Chart options={options} series={[{ name, data: values }]} type="bar" height={height} />;
}

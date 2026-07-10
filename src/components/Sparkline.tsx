import { chartColors } from '../domain/palette';

interface SparklineProps {
  values: number[];
  darkMode: boolean;
  min?: number;
  max?: number;
  height?: number;
}

// Minimal SVG sparkline; explicit hex per mode because SVG ignores Tailwind
// dark: classes (hard constraint 2).
export default function Sparkline({ values, darkMode, min = 0, max = 100, height = 36 }: SparklineProps) {
  const colors = chartColors(darkMode);
  if (values.length < 2) {
    return <p className="text-xs text-slate-500 dark:text-slate-400">Collecting history...</p>;
  }

  const width = 220;
  const span = Math.max(1, max - min);
  const step = width / (values.length - 1);
  const points = values
    .map((v, i) => {
      const y = height - 3 - ((Math.max(min, Math.min(max, v)) - min) / span) * (height - 6);
      return `${(i * step).toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Resilience trend sparkline">
      <polyline points={points} fill="none" stroke={colors.primary} strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}

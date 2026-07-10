import { chartColors, resilienceTone } from '../domain/palette';
import type { ResilienceLevel } from '../domain/resilienceScore';

interface GaugeProps {
  value: number;
  level: ResilienceLevel;
  darkMode: boolean;
}

// Semicircular SVG gauge for the 0-100 resilience index. SVG cannot use
// Tailwind dark: classes, so colors resolve from the validated palette via
// the darkMode prop (hard constraint 2).
export default function Gauge({ value, level, darkMode }: GaugeProps) {
  const colors = chartColors(darkMode);
  const color = colors[resilienceTone(level)];
  const clamped = Math.max(0, Math.min(100, value));

  const radius = 64;
  const stroke = 14;
  const cx = 80;
  const cy = 80;
  const circumference = Math.PI * radius;
  const filled = (clamped / 100) * circumference;

  const arcPath = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;

  return (
    <svg viewBox="0 0 160 96" className="w-full max-w-[240px]" role="img" aria-label={`Resilience ${clamped} of 100, ${level}`}>
      <path d={arcPath} fill="none" stroke={colors.grid} strokeWidth={stroke} strokeLinecap="round" />
      <path
        d={arcPath}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${filled} ${circumference}`}
      />
      <text x={cx} y={cy - 10} textAnchor="middle" fontSize="28" fontWeight="600" fill={darkMode ? '#f1f5f9' : '#0f172a'}>
        {clamped}
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" fontSize="11" fill={color} fontWeight="600">
        {level}
      </text>
    </svg>
  );
}

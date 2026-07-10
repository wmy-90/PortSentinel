// Validated chart palette (CLAUDE.md). Recharts, Leaflet, and bespoke SVG
// ignore Tailwind dark: classes, so visual components take explicit hex via a
// darkMode prop and resolve colors here.
export interface ChartColors {
  primary: string;
  positive: string;
  warning: string;
  danger: string;
  grid: string;
  mutedText: string;
}

export const CHART_PALETTE: Record<'light' | 'dark', ChartColors> = {
  light: {
    primary: '#2a78d6',
    positive: '#1baf7a',
    warning: '#eda100',
    danger: '#d03b3b',
    grid: '#e2e8f0',
    mutedText: '#64748b',
  },
  dark: {
    primary: '#3987e5',
    positive: '#199e70',
    warning: '#c98500',
    danger: '#d03b3b',
    grid: '#334155',
    mutedText: '#94a3b8',
  },
};

export function chartColors(dark: boolean): ChartColors {
  return dark ? CHART_PALETTE.dark : CHART_PALETTE.light;
}

export type ResilienceTone = 'positive' | 'primary' | 'warning' | 'danger';

export function resilienceTone(level: 'Robust' | 'Stable' | 'Strained' | 'Critical'): ResilienceTone {
  switch (level) {
    case 'Robust':
      return 'positive';
    case 'Stable':
      return 'primary';
    case 'Strained':
      return 'warning';
    case 'Critical':
      return 'danger';
  }
}

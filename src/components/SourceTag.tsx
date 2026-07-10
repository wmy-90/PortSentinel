export type SourceVariant = 'live' | 'simulated' | 'ai' | 'computed';

const VARIANTS: Record<SourceVariant, { label: string; dot: string; text: string }> = {
  live: { label: 'Live', dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400' },
  simulated: { label: 'Simulated', dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400' },
  ai: { label: 'AI-generated', dot: 'bg-violet-500', text: 'text-violet-700 dark:text-violet-400' },
  computed: { label: 'Computed', dot: 'bg-sky-500', text: 'text-sky-700 dark:text-sky-400' },
};

interface SourceTagProps {
  variant: SourceVariant;
  className?: string;
}

// The single owner of data-source provenance labels (plan section 2).
export default function SourceTag({ variant, className }: SourceTagProps) {
  const config = VARIANTS[variant];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${config.text} ${className ?? ''}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${config.dot}`} aria-hidden="true" />
      {config.label}
    </span>
  );
}

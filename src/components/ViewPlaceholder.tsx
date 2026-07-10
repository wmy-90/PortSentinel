interface ViewPlaceholderProps {
  title: string;
  description: string;
  phase: string;
}

export default function ViewPlaceholder({ title, description, phase }: ViewPlaceholderProps) {
  return (
    <section className="flex h-full items-center justify-center">
      <div className="max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{description}</p>
        <p className="mt-4 text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
          Scheduled for {phase}
        </p>
      </div>
    </section>
  );
}

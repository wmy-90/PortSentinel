import { ArrowRight, Loader2, Square } from 'lucide-react';
import { useAppState } from '../state/AppState';

// Scripted-demo control panel (plan 13). The step narration keeps the
// walkthrough on the scripted path; the planner decision happens in the
// normal Interventions UI without leaving the demo.
export default function DemoPanel() {
  const { demo } = useAppState();
  if (!demo.active || !demo.step) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 w-full max-w-sm rounded-lg border border-slate-300 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
          Scripted demonstration -- step {demo.stepIndex + 1} of {demo.stepCount}
        </p>
        <button
          type="button"
          onClick={demo.stop}
          aria-label="Stop demo"
          className="rounded p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
        >
          <Square className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <h3 className="mt-1 text-sm font-semibold">{demo.step.title}</h3>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{demo.step.narration}</p>
      {demo.step.timingHint && (
        <p className="mt-1.5 text-[11px] italic text-slate-400 dark:text-slate-500">
          Recording hint: {demo.step.timingHint}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between">
        <div className="flex gap-1" aria-hidden="true">
          {Array.from({ length: demo.stepCount }, (_, i) => (
            <span
              key={i}
              className={`h-1 w-5 rounded-full ${i <= demo.stepIndex ? 'bg-slate-700 dark:bg-slate-300' : 'bg-slate-200 dark:bg-slate-700'}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={demo.next}
          disabled={demo.busy || demo.isLastStep}
          className="flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900"
        >
          {demo.busy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Pipeline running...
            </>
          ) : (
            <>
              Next
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

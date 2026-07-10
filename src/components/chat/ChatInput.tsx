import { useState } from 'react';
import { SendHorizonal } from 'lucide-react';
import { useAppState } from '../../state/AppState';

const QUICK_PROMPTS = [
  "What's the current risk score?",
  'Why is the risk score high?',
  'Should we reroute to Port Klang or wait?',
];

export default function ChatInput({ showQuickPrompts = true }: { showQuickPrompts?: boolean }) {
  const { chat } = useAppState();
  const [draft, setDraft] = useState('');

  function submit(question: string) {
    if (!question.trim() || chat.busy) return;
    void chat.send(question);
    setDraft('');
  }

  return (
    <div className="space-y-2">
      {showQuickPrompts && (
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={chat.busy}
              onClick={() => submit(prompt)}
              className="rounded-full border border-slate-300 px-2.5 py-1 text-[11px] text-slate-600 hover:border-slate-400 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit(draft);
        }}
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={chat.busy ? 'Working on the previous question...' : 'Ask the advisor'}
          aria-label="Chat question"
          disabled={chat.busy}
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
        />
        <button
          type="submit"
          disabled={chat.busy || draft.trim().length === 0}
          aria-label="Send question"
          className="rounded-md bg-slate-900 px-3 py-2 text-white disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900"
        >
          <SendHorizonal className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

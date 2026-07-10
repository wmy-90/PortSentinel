import { useEffect } from 'react';
import { X } from 'lucide-react';
import ChatInput from './chat/ChatInput';
import ChatMessages from './chat/ChatMessages';
import { useAppState } from '../state/AppState';

// Global collapsible chat drawer (plan 7): available on every view, sharing
// useChat history with the AI Advisor so the conversation is continuous.
// Affordances: Escape closes, the input autofocuses on open.
export default function ChatDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { chat } = useAppState();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const input = document.querySelector<HTMLInputElement>('aside[aria-label="Chat drawer"] input[aria-label="Chat question"]');
    input?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <aside
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-200 bg-slate-50 shadow-xl dark:border-slate-800 dark:bg-slate-950"
      aria-label="Chat drawer"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-sm font-semibold">Advisor chat</h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Shared history with the AI Advisor view
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat drawer"
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <ChatMessages messages={chat.messages} compact />
      </div>
      <div className="border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <ChatInput />
      </div>
    </aside>
  );
}

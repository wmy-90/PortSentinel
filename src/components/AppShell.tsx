import {
  Activity,
  Bot,
  ClipboardCheck,
  LayoutDashboard,
  Map as MapIcon,
  Moon,
  Ship,
  Sun,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Suspense, lazy, useState } from 'react';
import type { ComponentType } from 'react';
import { MessageSquare, Play, Square } from 'lucide-react';
import { useAppState } from '../state/AppState';
import AlertToasts from './AlertToasts';
import ChatDrawer from './ChatDrawer';
import DemoPanel from './DemoPanel';
import StatusStrip from './StatusStrip';
import type { ViewId } from '../hooks/useView';
import AIAdvisor from '../views/AIAdvisor';
import Interventions from '../views/Interventions';
import Overview from '../views/Overview';
import VesselOperations from '../views/VesselOperations';

// Recharts and Leaflet dominate the bundle; load their views on demand.
const Monitoring = lazy(() => import('../views/Monitoring'));
const MapView = lazy(() => import('../views/MapView'));

interface NavItem {
  id: ViewId;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'vessel-operations', label: 'Vessel Operations', icon: Ship },
  { id: 'monitoring', label: 'Monitoring', icon: Activity },
  { id: 'interventions', label: 'Interventions', icon: ClipboardCheck },
  { id: 'ai-advisor', label: 'AI Advisor', icon: Bot },
  { id: 'map', label: 'Map', icon: MapIcon },
];

const VIEW_COMPONENTS: Record<ViewId, ComponentType> = {
  'overview': Overview,
  'vessel-operations': VesselOperations,
  'monitoring': Monitoring,
  'interventions': Interventions,
  'ai-advisor': AIAdvisor,
  'map': MapView,
};

export default function AppShell() {
  const { view, setView, dark, toggleDark: toggle, demo } = useAppState();
  const [chatOpen, setChatOpen] = useState(false);
  const ActiveView = VIEW_COMPONENTS[view];
  const activeLabel = NAV_ITEMS.find((item) => item.id === view)?.label ?? 'PortSentinel';

  return (
    <div className="flex h-screen bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-4 dark:border-slate-800">
          <p className="text-sm font-semibold tracking-wide">PortSentinel</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Tuas Port resilience control tower
          </p>
        </div>
        <nav className="flex-1 space-y-1 p-2" aria-label="Primary">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = view === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                aria-current={active ? 'page' : undefined}
                className={
                  'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors ' +
                  (active
                    ? 'bg-slate-900 font-medium text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100')
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
        <div className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          v2.0.0 local development
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-base font-semibold">{activeLabel}</h1>
          <div className="flex items-center gap-4">
            <StatusStrip />
          <button
            type="button"
            onClick={() => (demo.active ? demo.stop() : demo.start())}
            aria-label={demo.active ? 'Stop demo' : 'Start demo'}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium ${
              demo.active
                ? 'bg-red-100 text-red-800 hover:bg-red-200 dark:bg-red-900 dark:text-red-300'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
            }`}
          >
            {demo.active ? <Square className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
            Demo
          </button>
          <button
            type="button"
            onClick={() => setChatOpen((o) => !o)}
            aria-label={chatOpen ? 'Close chat drawer' : 'Open chat drawer'}
            aria-pressed={chatOpen}
            className="rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={toggle}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            {dark ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-6">
          <Suspense
            fallback={<p className="text-sm text-slate-500 dark:text-slate-400">Loading view...</p>}
          >
            <ActiveView />
          </Suspense>
        </main>
      </div>
      <ChatDrawer open={chatOpen} onClose={() => setChatOpen(false)} />
      <DemoPanel />
      <AlertToasts />
    </div>
  );
}

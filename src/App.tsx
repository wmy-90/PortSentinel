import AppShell from './components/AppShell';
import { AppStateProvider } from './state/AppState';

export default function App() {
  return (
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  );
}

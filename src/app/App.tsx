import { AppProvider, useAppState } from '../state/app-context';
import { AppShell } from './AppShell';
import { HomeScreen } from '../features/home/HomeScreen';

function AppContent() {
  const { projectFile } = useAppState();

  if (!projectFile) {
    return <HomeScreen />;
  }

  return <AppShell />;
}

export function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

// Preloads a tab's screen module so a tab switch feels instant.
// The lazy screen import in App.tsx shares the same module, so a preload
// only warms the chunk and never changes routing or authorization.
const loaders: Record<string, () => Promise<unknown>> = {
  dashboard: () => import("../components/screens/DashboardScreen"),
  habits: () => import("../components/screens/HabitsScreen"),
  coach: () => import("../components/screens/CoachScreen"),
  settings: () => import("../components/screens/SettingsScreen"),
};

const started = new Set<string>();

export function preloadScreen(tab: string): void {
  const load = loaders[tab];
  if (!load || started.has(tab)) return;
  started.add(tab);
  load().catch(() => {
    started.delete(tab);
  });
}

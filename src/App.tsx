/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { WelcomeDashboard } from './components/dashboard/WelcomeDashboard';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { WorkspaceShell } from './components/workspace/WorkspaceShell';
import { db } from './db/schema';
import { applyThemeToDocument, useThemeStore } from './store/useThemeStore';
import { useWorkspaceStore } from './store/useWorkspaceStore';

export default function App() {
  const theme = useThemeStore((s) => s.theme);
  const activeProjectId = useWorkspaceStore((s) => s.activeProjectId);
  const setActiveProjectId = useWorkspaceStore((s) => s.setActiveProjectId);

  const activeProject = useLiveQuery(
    async () => {
      if (!activeProjectId) return null;
      const found = await db.projects.get(activeProjectId);
      return found ?? false;
    },
    [activeProjectId],
    undefined
  );

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // If persisted activeProjectId no longer exists in IndexedDB, return to Welcome Dashboard
  useEffect(() => {
    if (activeProjectId && activeProject === false) {
      setActiveProjectId(null);
    }
  }, [activeProjectId, activeProject, setActiveProjectId]);

  return (
    <>
      {activeProject ? (
        <WorkspaceShell project={activeProject} />
      ) : (
        <WelcomeDashboard />
      )}
      <OfflineIndicator />
    </>
  );
}

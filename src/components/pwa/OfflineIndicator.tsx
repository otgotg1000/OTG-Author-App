import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-11 left-4 z-50 flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-[var(--accent-warm)]" aria-hidden="true" />
      <span>Offline Mode — All data is saved locally in your browser</span>
    </div>
  );
}

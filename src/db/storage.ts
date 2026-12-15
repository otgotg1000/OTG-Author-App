import type { Project } from './schema';

export interface StorageHealthReport {
  persistedSupported: boolean;
  isPersisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  usagePercent: number | null;
  fileSystemApiSupported: boolean;
}

export type BackupReminderLevel = 'none' | 'ok' | 'due' | 'never';

export interface BackupReminderStatus {
  level: BackupReminderLevel;
  daysSinceBackup: number | null;
  message: string;
}

export interface BackupEnvelope<T = Record<string, unknown>> {
  format: 'otg-author-backup' | 'aksara-backup';
  schemaVersion: number;
  exportedAt: string;
  projectTitle: string;
  data: T;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes) || bytes < 0) {
    return 'Unavailable';
  }
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  return `${value >= 10 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
}

export function getBackupReminderStatus(
  lastBackupAt: number | null | undefined,
  nowMs: number = Date.now()
): BackupReminderStatus {
  if (!lastBackupAt) {
    return {
      level: 'never',
      daysSinceBackup: null,
      message: 'Never backed up to a local folder.',
    };
  }
  const diffMs = Math.max(0, nowMs - lastBackupAt);
  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  if (diffMs >= SEVEN_DAYS_MS) {
    return {
      level: 'due',
      daysSinceBackup: days,
      message: `Last backed up ${days} days ago — export a fresh backup soon.`,
    };
  }
  return {
    level: 'ok',
    daysSinceBackup: days,
    message:
      days === 0
        ? 'Backup up to date (saved today).'
        : `Backup up to date (${days} day${days === 1 ? '' : 's'} ago).`,
  };
}

export function buildProjectBackupPayload<T extends Record<string, unknown>>(
  project: Pick<Project, 'title'>,
  data: T,
  nowIso: string = new Date().toISOString()
): BackupEnvelope<T> {
  return {
    format: 'otg-author-backup',
    schemaVersion: 1,
    exportedAt: nowIso,
    projectTitle: project.title,
    data,
  };
}

export function validateBackupPayload(raw: unknown): raw is BackupEnvelope {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<BackupEnvelope>;
  return (
    (candidate.format === 'otg-author-backup' || candidate.format === 'aksara-backup') &&
    typeof candidate.schemaVersion === 'number' &&
    candidate.schemaVersion >= 1 &&
    typeof candidate.exportedAt === 'string' &&
    typeof candidate.projectTitle === 'string' &&
    Boolean(candidate.data && typeof candidate.data === 'object')
  );
}

/**
 * Requests persistent browser storage so IndexedDB is not evicted under disk pressure.
 */
export async function ensurePersistentStorage(): Promise<StorageHealthReport> {
  const persistedSupported =
    typeof navigator !== 'undefined' &&
    'storage' in navigator &&
    typeof navigator.storage.persisted === 'function';

  let isPersisted = false;
  if (persistedSupported) {
    try {
      isPersisted = await navigator.storage.persisted();
      if (!isPersisted && typeof navigator.storage.persist === 'function') {
        isPersisted = await navigator.storage.persist();
      }
    } catch {
      isPersisted = false;
    }
  }

  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  let usagePercent: number | null = null;

  if (
    typeof navigator !== 'undefined' &&
    'storage' in navigator &&
    typeof navigator.storage.estimate === 'function'
  ) {
    try {
      const estimate = await navigator.storage.estimate();
      usageBytes = typeof estimate.usage === 'number' ? estimate.usage : null;
      quotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null;
      if (usageBytes !== null && quotaBytes !== null && quotaBytes > 0) {
        usagePercent = Number(((usageBytes / quotaBytes) * 100).toFixed(2));
      }
    } catch {
      // Ignore storage estimate errors in restricted contexts
    }
  }

  const fileSystemApiSupported =
    typeof window !== 'undefined' &&
    ('showSaveFilePicker' in window || 'showDirectoryPicker' in window);

  return {
    persistedSupported,
    isPersisted,
    usageBytes,
    quotaBytes,
    usagePercent,
    fileSystemApiSupported,
  };
}

interface SaveFilePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: BlobPart) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

/**
 * Saves a JSON backup file using the File System Access API when available,
 * falling back cleanly to a standard browser Blob download.
 */
export async function saveBackupFileToComputer(
  filename: string,
  jsonContent: string
): Promise<'file-system-api' | 'blob-download' | 'cancelled'> {
  const win = window as SaveFilePickerWindow;
  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: 'OTG Author App Backup (JSON)',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(jsonContent);
      await writable.close();
      return 'file-system-api';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to standard download if File System API is blocked in iframe/sandbox
    }
  }

  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'blob-download';
}

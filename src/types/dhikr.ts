export type DhikrRecording = {
  id: string;
  name: string;
  filePath: string;
  durationMs: number;
  target: number | null;
  intervalMs: number;
  createdAt: number;
  updatedAt: number;
};

export type AppSettings = {
  hapticsEnabled: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = {
  hapticsEnabled: true,
};

/** Pause between rounds: 0 s up to 3 s, adjustable in 0.1 s steps. */
export const MIN_INTERVAL_MS = 0;
export const MAX_INTERVAL_MS = 3000;
export const INTERVAL_STEP_MS = 100;
export const DEFAULT_INTERVAL_MS = 200;
export const MIN_TARGET = 1;
export const MAX_TARGET = 9999;

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  const seconds = ms / 1000;
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  return `${Math.round(seconds)}s`;
}

export function formatTarget(target: number | null): string {
  return target == null ? 'No limit' : String(target);
}

export function formatGap(ms: number): string {
  return `${(clampIntervalMs(ms) / 1000).toFixed(1)} s`;
}

export function newRecordingId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function clampTarget(value: number): number {
  return Math.min(MAX_TARGET, Math.max(MIN_TARGET, Math.round(value)));
}

export function clampIntervalMs(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_INTERVAL_MS;
  const stepped = Math.round(value / INTERVAL_STEP_MS) * INTERVAL_STEP_MS;
  return Math.min(MAX_INTERVAL_MS, Math.max(MIN_INTERVAL_MS, stepped));
}

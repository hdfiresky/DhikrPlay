export type DhikrRecording = {
  id: string;
  name: string;
  filePath: string;
  durationMs: number;
  target: number | null;
  intervalMs: number;
  /** Playback rate, 1.0 (normal) to 2.0, in 0.05 steps. */
  speed: number;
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

/** Playback speed: 0.05 steps from normal (1×) up to double speed (2×). */
export const MIN_SPEED = 1;
export const MAX_SPEED = 2;
export const SPEED_STEP = 0.05;

export function clampSpeed(value: number): number {
  if (!Number.isFinite(value)) return MIN_SPEED;
  const stepped = Math.round(value / SPEED_STEP) * SPEED_STEP;
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, Number(stepped.toFixed(2))));
}

export function formatSpeed(speed: number): string {
  const value = clampSpeed(speed);
  const text = value
    .toFixed(2)
    .replace(/0+$/, '')
    .replace(/\.$/, '');
  return `${text}×`;
}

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

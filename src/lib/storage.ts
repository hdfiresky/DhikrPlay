import Storage from 'expo-sqlite/kv-store';

import {
  AppSettings,
  DEFAULT_SETTINGS,
  DhikrRecording,
} from '../types/dhikr';

const RECORDINGS_KEY = 'dhikr.recordings.v1';
const SETTINGS_KEY = 'dhikr.settings.v1';
const ACTIVE_KEY = 'dhikr.active.v1';

export type PersistedAppState = {
  recordings: DhikrRecording[];
  settings: AppSettings;
  activeId: string | null;
};

function isRecording(value: unknown): value is DhikrRecording {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.filePath === 'string' &&
    typeof item.durationMs === 'number' &&
    (typeof item.target === 'number' || item.target === null) &&
    typeof item.intervalMs === 'number' &&
    typeof item.createdAt === 'number' &&
    typeof item.updatedAt === 'number'
  );
}

export async function loadAppState(): Promise<PersistedAppState> {
  const [rawRecordings, rawSettings, activeId] = await Promise.all([
    Storage.getItemAsync(RECORDINGS_KEY),
    Storage.getItemAsync(SETTINGS_KEY),
    Storage.getItemAsync(ACTIVE_KEY),
  ]);

  let recordings: DhikrRecording[] = [];
  if (rawRecordings) {
    try {
      const parsed = JSON.parse(rawRecordings);
      if (Array.isArray(parsed)) {
        recordings = parsed.filter(isRecording);
      }
    } catch {
      recordings = [];
    }
  }

  let settings: AppSettings = DEFAULT_SETTINGS;
  if (rawSettings) {
    try {
      const parsed = JSON.parse(rawSettings) as Partial<AppSettings>;
      settings = { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      settings = DEFAULT_SETTINGS;
    }
  }

  const validActive =
    activeId && recordings.some((item) => item.id === activeId)
      ? activeId
      : recordings[0]?.id ?? null;

  return { recordings, settings, activeId: validActive };
}

export async function persistRecordings(
  recordings: DhikrRecording[],
): Promise<void> {
  await Storage.setItemAsync(RECORDINGS_KEY, JSON.stringify(recordings));
}

export async function persistSettings(settings: AppSettings): Promise<void> {
  await Storage.setItemAsync(SETTINGS_KEY, JSON.stringify(settings));
}

export async function persistActiveId(activeId: string | null): Promise<void> {
  if (activeId) {
    await Storage.setItemAsync(ACTIVE_KEY, activeId);
  } else {
    await Storage.removeItemAsync(ACTIVE_KEY);
  }
}

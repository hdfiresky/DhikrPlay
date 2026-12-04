import Storage from 'expo-sqlite/kv-store';

import {
  AppSettings,
  DEFAULT_SETTINGS,
  DhikrRecording,
  clampSpeed,
} from '../types/dhikr';
import { DhikrFlow, FlowItem } from '../types/flow';

const RECORDINGS_KEY = 'dhikr.recordings.v1';
const FLOWS_KEY = 'dhikr.flows.v1';
const SETTINGS_KEY = 'dhikr.settings.v1';
const ACTIVE_KEY = 'dhikr.active.v1';

export type PersistedAppState = {
  recordings: DhikrRecording[];
  flows: DhikrFlow[];
  settings: AppSettings;
  activeId: string | null;
};

function isRecording(
  value: unknown,
): value is Omit<DhikrRecording, 'speed'> & { speed?: number } {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.filePath === 'string' &&
    typeof item.durationMs === 'number' &&
    (typeof item.target === 'number' || item.target === null) &&
    typeof item.intervalMs === 'number' &&
    (item.speed === undefined || typeof item.speed === 'number') &&
    typeof item.createdAt === 'number' &&
    typeof item.updatedAt === 'number'
  );
}

function isFlowItem(value: unknown): value is FlowItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.recordingId === 'string' &&
    typeof item.repetitions === 'number' &&
    item.repetitions >= 1 &&
    typeof item.pauseMs === 'number' &&
    item.pauseMs >= 0
  );
}

function isFlow(value: unknown): value is DhikrFlow {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    Array.isArray(item.items) &&
    typeof item.createdAt === 'number' &&
    typeof item.updatedAt === 'number'
  );
}

export async function loadAppState(): Promise<PersistedAppState> {
  const [rawRecordings, rawFlows, rawSettings, activeId] = await Promise.all([
    Storage.getItemAsync(RECORDINGS_KEY),
    Storage.getItemAsync(FLOWS_KEY),
    Storage.getItemAsync(SETTINGS_KEY),
    Storage.getItemAsync(ACTIVE_KEY),
  ]);

  let recordings: DhikrRecording[] = [];
  if (rawRecordings) {
    try {
      const parsed = JSON.parse(rawRecordings);
      if (Array.isArray(parsed)) {
        recordings = parsed
          .filter(isRecording)
          .map((item) => ({
            ...item,
            speed: clampSpeed(item.speed ?? 1),
          }));
      }
    } catch {
      recordings = [];
    }
  }

  const recordingIds = new Set(recordings.map((item) => item.id));

  let flows: DhikrFlow[] = [];
  if (rawFlows) {
    try {
      const parsed = JSON.parse(rawFlows);
      if (Array.isArray(parsed)) {
        flows = parsed
          .filter(isFlow)
          .map((flow) => ({
            ...flow,
            items: flow.items
              .filter(isFlowItem)
              .filter((item) => recordingIds.has(item.recordingId)),
          }));
      }
    } catch {
      flows = [];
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

  return { recordings, flows, settings, activeId: validActive };
}

export async function persistRecordings(
  recordings: DhikrRecording[],
): Promise<void> {
  await Storage.setItemAsync(RECORDINGS_KEY, JSON.stringify(recordings));
}

export async function persistFlows(flows: DhikrFlow[]): Promise<void> {
  await Storage.setItemAsync(FLOWS_KEY, JSON.stringify(flows));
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

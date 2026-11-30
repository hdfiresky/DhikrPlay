import { AppState } from 'react-native';
import { create } from 'zustand';

import native, {
  type SessionSnapshot,
  type SessionStatus,
} from '../lib/nativePlayback';
import {
  deleteRecordingFile,
  persistRecordingFile,
  recordingFileExists,
} from '../lib/files';
import {
  loadAppState,
  persistActiveId,
  persistRecordings,
  persistSettings,
} from '../lib/storage';
import {
  AppSettings,
  DEFAULT_SETTINGS,
  DhikrRecording,
  clampIntervalMs,
  clampTarget,
  newRecordingId,
} from '../types/dhikr';

const IDLE_SESSION: SessionSnapshot = {
  status: 'idle',
  phase: 'idle',
  count: 0,
  target: null,
  recordingId: null,
  title: '',
  ttsAvailable: false,
  error: null,
};

export type NewRecordingInput = {
  name: string;
  sourceUri: string;
  durationMs: number;
  target: number | null;
  intervalMs: number;
};

type DhikrState = {
  ready: boolean;
  recordings: DhikrRecording[];
  settings: AppSettings;
  activeId: string | null;
  session: SessionSnapshot;
  init: () => Promise<void>;
  setActive: (id: string) => Promise<void>;
  addRecording: (input: NewRecordingInput) => Promise<DhikrRecording>;
  updateRecording: (
    id: string,
    patch: Partial<Pick<DhikrRecording, 'name' | 'target' | 'intervalMs'>>,
  ) => Promise<void>;
  removeRecording: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  startSession: (recording: DhikrRecording) => Promise<void>;
  pauseSession: () => Promise<void>;
  resumeSession: () => Promise<void>;
  resetSession: () => Promise<void>;
};

let started = false;

export const useDhikrStore = create<DhikrState>((set, get) => ({
  ready: false,
  recordings: [],
  settings: DEFAULT_SETTINGS,
  activeId: null,
  session: IDLE_SESSION,

  init: async () => {
    if (started) return;
    started = true;

    native.addListener('onSessionUpdate', (snapshot) => {
      set({ session: snapshot });
    });

    AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      native
        .getState()
        .then((snapshot) => set({ session: snapshot }))
        .catch(() => undefined);
    });

    const [state, session] = await Promise.all([
      loadAppState(),
      native.getState().catch(() => IDLE_SESSION),
    ]);

    set({
      ready: true,
      recordings: state.recordings,
      settings: state.settings,
      activeId: state.activeId,
      session,
    });
  },

  setActive: async (id) => {
    // Switching dhikr ends the old session: otherwise the previous recording's
    // count keeps being shown for the new one.
    if (get().activeId !== id) {
      await native.reset().catch(() => undefined);
      set({ activeId: id, session: { ...IDLE_SESSION } });
    } else {
      set({ activeId: id });
    }
    await persistActiveId(id);
  },

  addRecording: async (input) => {
    const id = newRecordingId();
    const filePath = persistRecordingFile(input.sourceUri, id);
    const now = Date.now();
    const recording: DhikrRecording = {
      id,
      name: input.name.trim() || 'My dhikr',
      filePath,
      durationMs: Math.max(0, Math.round(input.durationMs)),
      target: input.target,
      intervalMs: clampIntervalMs(input.intervalMs),
      createdAt: now,
      updatedAt: now,
    };

    const recordings = [recording, ...get().recordings];
    await persistRecordings(recordings);
    await persistActiveId(id);
    await native.reset().catch(() => undefined);
    set({ recordings, activeId: id, session: { ...IDLE_SESSION } });
    return recording;
  },

  updateRecording: async (id, patch) => {
    const next: Partial<DhikrRecording> = { ...patch, updatedAt: Date.now() };
    if (patch.name !== undefined) {
      next.name = patch.name.trim() || 'My dhikr';
    }
    if (patch.intervalMs != null) {
      next.intervalMs = clampIntervalMs(patch.intervalMs);
    }
    if (patch.target !== undefined) {
      next.target = patch.target === null ? null : clampTarget(patch.target);
    }

    const recordings = get().recordings.map((item) =>
      item.id === id ? { ...item, ...next } : item,
    );
    await persistRecordings(recordings);
    set({ recordings });
  },

  removeRecording: async (id) => {
    const target = get().recordings.find((item) => item.id === id);
    if (!target) return;

    if (get().session.recordingId === id) {
      await native.reset().catch(() => undefined);
      set({ session: { ...IDLE_SESSION } });
    }

    deleteRecordingFile(target.filePath);
    const recordings = get().recordings.filter((item) => item.id !== id);
    const activeId =
      get().activeId === id ? recordings[0]?.id ?? null : get().activeId;

    await persistRecordings(recordings);
    await persistActiveId(activeId);
    set({ recordings, activeId });
  },

  updateSettings: async (patch) => {
    const settings = { ...get().settings, ...patch };
    await persistSettings(settings);
    set({ settings });
  },

  startSession: async (recording) => {
    if (!recordingFileExists(recording.filePath)) {
      throw new Error(
        'The audio file for this dhikr is missing. Please record it again.',
      );
    }

    const { settings } = get();
    await native.start({
      recordingId: recording.id,
      title: recording.name,
      filePath: recording.filePath,
      target: recording.target,
      intervalMs: recording.intervalMs,
      vibrate: settings.hapticsEnabled,
    });

    set({
      activeId: recording.id,
      session: {
        ...get().session,
        status: 'playing' as SessionStatus,
        phase: 'clip',
        count: 0,
        target: recording.target,
        recordingId: recording.id,
        title: recording.name,
        error: null,
      },
    });
  },

  pauseSession: async () => {
    // Optimistic first, native second: the service's snapshot is authoritative
    // and its event must land *after* our guess, never before it.
    set({ session: { ...get().session, status: 'paused', phase: 'idle' } });
    await native.pause();
  },

  resumeSession: async () => {
    const previous = get().session;
    set({
      session: {
        ...previous,
        status: 'playing',
        phase: 'clip',
        // "Start again" replays from zero; a paused clip keeps its count.
        count: previous.status === 'completed' ? 0 : previous.count,
      },
    });
    await native.resume();
  },

  resetSession: async () => {
    await native.reset();
    set({ session: { ...IDLE_SESSION } });
  },
}));

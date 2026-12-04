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
  persistFlows,
  persistRecordings,
  persistSettings,
} from '../lib/storage';
import {
  AppSettings,
  DEFAULT_SETTINGS,
  DhikrRecording,
  clampIntervalMs,
  clampSpeed,
  clampTarget,
  newRecordingId,
} from '../types/dhikr';
import {
  DhikrFlow,
  FlowItem,
  clampRepetitions,
  flowTotalRepetitions,
  newFlowId,
  newFlowItemId,
  normalizeFlowItem,
} from '../types/flow';

const IDLE_SESSION: SessionSnapshot = {
  status: 'idle',
  phase: 'idle',
  count: 0,
  target: null,
  recordingId: null,
  title: '',
  ttsAvailable: false,
  error: null,
  mode: 'single',
  flowId: null,
  flowName: '',
  itemIndex: 0,
  itemCount: 0,
  flowDone: 0,
  flowTotal: null,
};

export type NewRecordingInput = {
  name: string;
  sourceUri: string;
  durationMs: number;
  target: number | null;
  intervalMs: number;
  speed: number;
};

export type NewFlowInput = {
  name: string;
  items: FlowItem[];
};

type DhikrState = {
  ready: boolean;
  recordings: DhikrRecording[];
  flows: DhikrFlow[];
  settings: AppSettings;
  activeId: string | null;
  session: SessionSnapshot;
  init: () => Promise<void>;
  setActive: (id: string) => Promise<void>;
  addRecording: (input: NewRecordingInput) => Promise<DhikrRecording>;
  updateRecording: (
    id: string,
    patch: Partial<
      Pick<
        DhikrRecording,
        'name' | 'target' | 'intervalMs' | 'speed' | 'filePath' | 'durationMs'
      >
    >,
  ) => Promise<void>;
  removeRecording: (id: string) => Promise<void>;
  addFlow: (input: NewFlowInput) => Promise<DhikrFlow>;
  updateFlow: (
    id: string,
    patch: Partial<Pick<DhikrFlow, 'name' | 'items'>>,
  ) => Promise<void>;
  removeFlow: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  startSession: (recording: DhikrRecording) => Promise<void>;
  startFlow: (flow: DhikrFlow) => Promise<void>;
  pauseSession: () => Promise<void>;
  resumeSession: () => Promise<void>;
  resetSession: () => Promise<void>;
  skipFlowItem: () => Promise<void>;
  previousFlowItem: () => Promise<void>;
};

let started = false;

export const useDhikrStore = create<DhikrState>((set, get) => ({
  ready: false,
  recordings: [],
  flows: [],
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
      flows: state.flows,
      settings: state.settings,
      activeId: state.activeId,
      session,
    });
  },

  setActive: async (id) => {
    // Switching dhikr ends the old session: otherwise the previous recording's
    // count keeps being shown for the new one. Picking a dhikr also leaves any
    // running flow, even when it is the recording that was already active.
    const session = get().session;
    const switching =
      get().activeId !== id ||
      (session.mode === 'flow' && session.status !== 'idle');
    if (switching) {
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
      speed: clampSpeed(input.speed),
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
    if (patch.speed != null) {
      next.speed = clampSpeed(patch.speed);
    }
    if (patch.durationMs != null) {
      next.durationMs = Math.max(0, Math.round(patch.durationMs));
    }
    if (patch.filePath) {
      next.filePath = patch.filePath;
    }

    const recordings = get().recordings.map((item) =>
      item.id === id ? { ...item, ...next } : item,
    );
    const session = get().session;
    const sessionUsesRecording =
      (session.mode === 'single' && session.recordingId === id) ||
      (session.mode === 'flow' &&
        get().flows.some(
          (flow) =>
            flow.id === session.flowId &&
            flow.items.some((item) => item.recordingId === id),
        ));
    if (sessionUsesRecording && session.status !== 'idle') {
      // Editing audio, speed or timing while it is playing would leave the
      // live service on the old config. Stop it and let the user start fresh.
      await native.reset().catch(() => undefined);
      set({ session: { ...IDLE_SESSION } });
    }

    await persistRecordings(recordings);
    set({ recordings });
  },

  removeRecording: async (id) => {
    const target = get().recordings.find((item) => item.id === id);
    if (!target) return;

    const session = get().session;
    const activeFlowUsesRecording =
      session.mode === 'flow' &&
      get().flows.some(
        (flow) =>
          flow.id === session.flowId &&
          flow.items.some((item) => item.recordingId === id),
      );

    if (
      (session.mode === 'single' && session.recordingId === id) ||
      activeFlowUsesRecording
    ) {
      await native.reset().catch(() => undefined);
      set({ session: { ...IDLE_SESSION } });
    }

    deleteRecordingFile(target.filePath);
    const recordings = get().recordings.filter((item) => item.id !== id);
    const activeId =
      get().activeId === id ? recordings[0]?.id ?? null : get().activeId;

    const flows = get().flows.map((flow) => {
      if (!flow.items.some((item) => item.recordingId === id)) return flow;
      return {
        ...flow,
        items: flow.items.filter((item) => item.recordingId !== id),
        updatedAt: Date.now(),
      };
    });

    await persistRecordings(recordings);
    await persistFlows(flows);
    await persistActiveId(activeId);
    set({ recordings, flows, activeId });
  },

  addFlow: async (input) => {
    const now = Date.now();
    const flow: DhikrFlow = {
      id: newFlowId(),
      name: input.name.trim() || 'My flow',
      items: input.items.map((item) => ({
        ...normalizeFlowItem(item),
        id: item.id || newFlowItemId(),
      })),
      createdAt: now,
      updatedAt: now,
    };

    const flows = [flow, ...get().flows];
    await persistFlows(flows);
    set({ flows });
    return flow;
  },

  updateFlow: async (id, patch) => {
    if (get().session.flowId === id && get().session.status !== 'idle') {
      await native.reset().catch(() => undefined);
      set({ session: { ...IDLE_SESSION } });
    }
    const flows = get().flows.map((flow) => {
      if (flow.id !== id) return flow;
      return {
        ...flow,
        ...patch,
        name: (patch.name ?? flow.name).trim() || flow.name || 'My flow',
        items: (patch.items ?? flow.items).map(normalizeFlowItem),
        updatedAt: Date.now(),
      };
    });
    await persistFlows(flows);
    set({ flows });
  },

  removeFlow: async (id) => {
    if (get().session.flowId === id) {
      await native.reset().catch(() => undefined);
      set({ session: { ...IDLE_SESSION } });
    }
    const flows = get().flows.filter((flow) => flow.id !== id);
    await persistFlows(flows);
    set({ flows });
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
      speed: clampSpeed(recording.speed),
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
        mode: 'single',
        flowId: null,
        flowName: '',
        itemIndex: 0,
        itemCount: 1,
        flowDone: 0,
        flowTotal: recording.target,
      },
    });
  },

  startFlow: async (flow) => {
    if (flow.items.length === 0) {
      throw new Error('Add at least one recording to this flow first.');
    }

    const recordings = get().recordings;
    const items = flow.items.map((item) => {
      const recording = recordings.find((entry) => entry.id === item.recordingId);
      if (!recording) {
        throw new Error(
          'A recording in this flow is missing. Edit the flow and add it again.',
        );
      }
      if (!recordingFileExists(recording.filePath)) {
        throw new Error(
          `The audio file for “${recording.name}” is missing. Please record it again.`,
        );
      }
      return {
        recordingId: recording.id,
        title: recording.name,
        filePath: recording.filePath,
        repetitions: clampRepetitions(item.repetitions),
        intervalMs: clampIntervalMs(item.pauseMs),
        speed: clampSpeed(recording.speed),
      };
    });

    const total = flowTotalRepetitions(flow);
    const first = items[0];

    await native.startFlow({
      flowId: flow.id,
      title: flow.name,
      items,
      vibrate: get().settings.hapticsEnabled,
    });

    set({
      session: {
        ...get().session,
        status: 'playing' as SessionStatus,
        phase: 'clip',
        count: 0,
        target: first.repetitions,
        recordingId: first.recordingId,
        title: first.title,
        error: null,
        mode: 'flow',
        flowId: flow.id,
        flowName: flow.name,
        itemIndex: 0,
        itemCount: items.length,
        flowDone: 0,
        flowTotal: total,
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
    const restarting =
      previous.status === 'completed' ||
      (previous.mode === 'flow' && previous.status === 'idle');

    if (restarting && previous.mode === 'flow') {
      const flow = get().flows.find((item) => item.id === previous.flowId);
      if (flow) {
        await get().startFlow(flow);
        return;
      }
    }

    const flow = previous.flowId
      ? get().flows.find((item) => item.id === previous.flowId)
      : null;
    const firstItem = flow?.items[0];

    set({
      session: {
        ...previous,
        status: 'playing',
        phase: 'clip',
        // "Start again" replays from zero; a paused clip keeps its count.
        count: previous.status === 'completed' ? 0 : previous.count,
        target:
          previous.status === 'completed' && firstItem
            ? firstItem.repetitions
            : previous.target,
        recordingId:
          previous.status === 'completed' && firstItem
            ? firstItem.recordingId
            : previous.recordingId,
        itemIndex: previous.status === 'completed' ? 0 : previous.itemIndex,
        flowDone: previous.status === 'completed' ? 0 : previous.flowDone,
      },
    });
    await native.resume();
  },

  resetSession: async () => {
    await native.reset();
    set({ session: { ...IDLE_SESSION } });
  },

  skipFlowItem: async () => {
    await native.skip();
  },

  previousFlowItem: async () => {
    await native.previous();
  },
}));

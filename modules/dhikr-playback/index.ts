import { requireNativeModule } from 'expo-modules-core';

export type SessionStatus =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'completed'
  | 'error';

export type SessionPhase = 'idle' | 'clip' | 'gap';

export type PlaybackMode = 'single' | 'flow';

export type SessionSnapshot = {
  status: SessionStatus;
  phase: SessionPhase;
  /** Repetitions completed for the recording currently on screen. */
  count: number;
  /** Planned repetitions for the recording currently on screen. */
  target: number | null;
  recordingId: string | null;
  title: string;
  ttsAvailable: boolean;
  error: string | null;
  mode: PlaybackMode;
  flowId: string | null;
  flowName: string;
  /** Zero-based position of the current recording inside the flow. */
  itemIndex: number;
  itemCount: number;
  /** Repetitions completed across the whole flow. */
  flowDone: number;
  /** Planned repetitions for the whole flow; null when unlimited. */
  flowTotal: number | null;
};

export type StartSessionConfig = {
  recordingId: string;
  title: string;
  filePath: string;
  target: number | null;
  intervalMs: number;
  speed: number;
  vibrate: boolean;
};

export type FlowItemConfig = {
  recordingId: string;
  title: string;
  filePath: string;
  repetitions: number;
  intervalMs: number;
  speed: number;
};

export type StartFlowConfig = {
  flowId: string;
  title: string;
  items: FlowItemConfig[];
  vibrate: boolean;
};

type DhikrPlaybackNative = {
  start(config: StartSessionConfig): Promise<void>;
  startFlow(config: StartFlowConfig): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  reset(): Promise<void>;
  skip(): Promise<void>;
  previous(): Promise<void>;
  getState(): Promise<SessionSnapshot>;
  addListener(
    event: 'onSessionUpdate',
    listener: (snapshot: SessionSnapshot) => void,
  ): { remove(): void };
};

const native = requireNativeModule('DhikrPlayback') as DhikrPlaybackNative;

export default native;

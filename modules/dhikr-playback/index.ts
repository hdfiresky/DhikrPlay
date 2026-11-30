import { requireNativeModule } from 'expo-modules-core';

export type SessionStatus =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'completed'
  | 'error';

export type SessionPhase = 'idle' | 'clip' | 'gap';

export type SessionSnapshot = {
  status: SessionStatus;
  phase: SessionPhase;
  count: number;
  target: number | null;
  recordingId: string | null;
  title: string;
  ttsAvailable: boolean;
  error: string | null;
};

export type StartSessionConfig = {
  recordingId: string;
  title: string;
  filePath: string;
  target: number | null;
  intervalMs: number;
  vibrate: boolean;
};

type DhikrPlaybackNative = {
  start(config: StartSessionConfig): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  reset(): Promise<void>;
  getState(): Promise<SessionSnapshot>;
  addListener(
    event: 'onSessionUpdate',
    listener: (snapshot: SessionSnapshot) => void,
  ): { remove(): void };
};

const native = requireNativeModule('DhikrPlayback') as DhikrPlaybackNative;

export default native;

import { clampIntervalMs, clampTarget, DEFAULT_INTERVAL_MS } from './dhikr';

/**
 * One recording inside a flow.
 *
 * `repetitions` is how many times that recording plays before moving on, and
 * `pauseMs` is the gap after every repetition (including the last one, before
 * the next recording starts). Both are independent per item.
 */
export type FlowItem = {
  id: string;
  recordingId: string;
  repetitions: number;
  pauseMs: number;
};

export type DhikrFlow = {
  id: string;
  name: string;
  items: FlowItem[];
  createdAt: number;
  updatedAt: number;
};

export const MIN_REPETITIONS = 1;
export const MAX_REPETITIONS = 9999;

export function newFlowId(): string {
  return `flow-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function newFlowItemId(): string {
  return `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function clampRepetitions(value: number): number {
  return clampTarget(value);
}

export function defaultFlowItem(recordingId: string): FlowItem {
  return {
    id: newFlowItemId(),
    recordingId,
    repetitions: 1,
    pauseMs: DEFAULT_INTERVAL_MS,
  };
}

/** Total repetitions planned across every item in the flow. */
export function flowTotalRepetitions(flow: Pick<DhikrFlow, 'items'>): number {
  return flow.items.reduce(
    (total, item) => total + clampRepetitions(item.repetitions),
    0,
  );
}

/** Sum of recording lengths, ignoring the pauses, for the editor preview. */
export function flowAudioDurationMs(
  flow: Pick<DhikrFlow, 'items'>,
  durationById: Map<string, number>,
): number {
  return flow.items.reduce((total, item) => {
    const duration = durationById.get(item.recordingId) ?? 0;
    return total + duration * clampRepetitions(item.repetitions);
  }, 0);
}

export function formatFlowRounds(total: number): string {
  return total === 1 ? '1 round' : `${total} rounds`;
}

export function normalizeFlowItem(item: FlowItem): FlowItem {
  return {
    ...item,
    repetitions: clampRepetitions(item.repetitions),
    pauseMs: clampIntervalMs(item.pauseMs),
  };
}

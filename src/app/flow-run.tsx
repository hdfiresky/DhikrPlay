import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type DimensionValue,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CounterRing } from '../components/CounterRing';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenBackground } from '../components/ScreenBackground';
import { ScreenHeader } from '../components/ScreenHeader';
import { ensureNotificationPermission } from '../lib/notifications';
import { useDhikrStore } from '../store/useDhikrStore';
import {
  colors,
  elevation,
  layout,
  leading,
  radius,
  spacing,
  typeScale,
} from '../theme/theme';
import {
  formatFlowRounds,
  flowTotalRepetitions,
} from '../types/flow';

export default function FlowPlayerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();

  const flowId = typeof params.id === 'string' ? params.id : undefined;

  const ready = useDhikrStore((state) => state.ready);
  const flows = useDhikrStore((state) => state.flows);
  const recordings = useDhikrStore((state) => state.recordings);
  const session = useDhikrStore((state) => state.session);
  const startFlow = useDhikrStore((state) => state.startFlow);
  const pauseSession = useDhikrStore((state) => state.pauseSession);
  const resumeSession = useDhikrStore((state) => state.resumeSession);
  const resetSession = useDhikrStore((state) => state.resetSession);
  const skipFlowItem = useDhikrStore((state) => state.skipFlowItem);
  const previousFlowItem = useDhikrStore((state) => state.previousFlowItem);

  const [busy, setBusy] = useState(false);

  const flow = flows.find((item) => item.id === flowId) ?? null;
  const running = flow != null && session.flowId === flow.id && session.status !== 'idle';

  useEffect(() => {
    if (flow && running && session.error) {
      Alert.alert('Playback stopped', session.error);
    }
  }, [flow, running, session.error]);

  const close = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/flows');
    }
  };

  if (!ready) {
    return (
      <ScreenBackground>
        <View style={styles.centerFill}>
          <Text style={styles.loading}>Preparing your flows…</Text>
        </View>
      </ScreenBackground>
    );
  }

  if (!flow) {
    return (
      <ScreenBackground>
        <View style={styles.centerFill}>
          <Text style={styles.missing}>This flow is no longer available.</Text>
          <PrimaryButton
            label="Close"
            variant="secondary"
            onPress={() => router.replace('/flows')}
            style={styles.stretch}
          />
        </View>
      </ScreenBackground>
    );
  }

  const firstItem = flow.items[0] ?? null;
  const firstRecording = firstItem
    ? recordings.find((item) => item.id === firstItem.recordingId) ?? null
    : null;

  const status = running ? session.status : 'idle';
  const count = running ? session.count : 0;
  const target = running
    ? session.target
    : firstItem?.repetitions ?? null;
  const itemIndex = running ? session.itemIndex : 0;
  const itemCount = running ? session.itemCount : flow.items.length;
  const flowDone = running ? session.flowDone : 0;
  const plannedTotal = flowTotalRepetitions(flow);
  const flowTotal = running ? session.flowTotal ?? plannedTotal : plannedTotal;
  const currentTitle = running
    ? session.title
    : firstRecording?.name ?? 'No recording selected';

  const hint =
    status === 'playing'
      ? 'Playing'
      : status === 'paused'
        ? 'Paused'
        : status === 'completed'
          ? 'Flow complete'
          : status === 'error'
            ? 'Stopped'
            : 'Ready';

  const primaryLabel =
    status === 'playing'
      ? 'Pause'
      : status === 'paused'
        ? 'Resume'
        : status === 'completed'
          ? 'Start again'
          : status === 'error'
            ? 'Try again'
            : 'Start flow';

  const controlsEnabled =
    running && (session.status === 'playing' || session.status === 'paused');

  const progress = flowTotal && flowTotal > 0 ? Math.min(1, flowDone / flowTotal) : 0;
  const fillWidth = `${Math.round(progress * 100)}%` as DimensionValue;

  const handlePrimary = async () => {
    if (busy) return;
    try {
      if (status === 'playing') {
        await pauseSession();
        return;
      }
      if (status === 'paused') {
        await resumeSession();
        return;
      }
      setBusy(true);
      await ensureNotificationPermission();
      await startFlow(flow);
    } catch (error) {
      Alert.alert(
        'Could not start',
        error instanceof Error ? error.message : 'Something went wrong.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    try {
      await resetSession();
    } catch {
      Alert.alert('Could not stop', 'Please try again.');
    }
  };

  const handleSkip = async () => {
    try {
      await skipFlowItem();
    } catch {
      Alert.alert('Could not skip', 'Please try again.');
    }
  };

  const handlePrevious = async () => {
    try {
      await previousFlowItem();
    } catch {
      Alert.alert('Could not go back', 'Please try again.');
    }
  };

  const stepPauseMs = running
    ? flow.items[itemIndex]?.pauseMs ?? firstItem?.pauseMs ?? 0
    : firstItem?.pauseMs ?? 0;

  return (
    <ScreenBackground>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: insets.top + layout.screenTop,
            paddingBottom: insets.bottom + spacing.xl,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title={flow.name}
          action={
            <PrimaryButton
              label="Close"
              variant="secondary"
              accessibilityLabel="Close"
              onPress={close}
              style={styles.closeButton}
            />
          }
        />

        {flow.items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>This flow is empty</Text>
            <Text style={styles.emptyText}>
              Add recordings first, then come back to play it.
            </Text>
            <PrimaryButton
              label="Edit flow"
              variant="tonal"
              onPress={() => router.replace(`/flow?id=${flow.id}`)}
              style={styles.stretch}
            />
          </View>
        ) : (
          <>
            <View style={styles.nowCard}>
              <Text style={styles.kicker}>
                {status === 'completed'
                  ? 'Finished'
                  : status === 'idle'
                    ? 'First up'
                    : `Recording ${itemIndex + 1} of ${itemCount}`}
              </Text>
              <Text style={styles.nowTitle} numberOfLines={3}>
                {currentTitle}
              </Text>
              <Text style={styles.nowMeta}>
                {running
                  ? `Flow: ${flowDone} of ${flowTotal ?? 0} ${
                      flowTotal === 1 ? 'round' : 'rounds'
                    } done`
                  : `${itemCount} ${
                      itemCount === 1 ? 'recording' : 'recordings'
                    } · ${formatFlowRounds(plannedTotal)}`}
              </Text>
            </View>

            <CounterRing
              count={count}
              target={target}
              status={status === 'idle' ? 'idle' : session.status}
              hint={hint}
            />

            <View style={styles.progressCard}>
              <View style={styles.progressHeader}>
                <Text style={styles.progressTitle}>Flow progress</Text>
                <Text style={styles.progressValue}>
                  {flowDone} / {flowTotal ?? '—'}
                </Text>
              </View>
              <View
                style={styles.track}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <View style={[styles.fill, { width: fillWidth }]} />
              </View>
              <Text style={styles.progressMeta}>
                {itemIndex + 1} of {itemCount} recordings ·{' '}
                {stepPauseMs > 0
                  ? `${(stepPauseMs / 1000).toFixed(1)} s pause`
                  : 'no pause'}
              </Text>
            </View>

            <View style={styles.actions}>
              <PrimaryButton
                label={primaryLabel}
                icon={
                  status === 'playing'
                    ? 'pause'
                    : status === 'completed'
                      ? 'refresh'
                      : 'play'
                }
                onPress={handlePrimary}
                busy={busy}
              />

              <View style={styles.transport}>
                <PrimaryButton
                  label="Previous"
                  variant="tonal"
                  icon="play-skip-back"
                  disabled={!controlsEnabled}
                  onPress={handlePrevious}
                  style={styles.transportButton}
                />
                <PrimaryButton
                  label="Skip"
                  variant="tonal"
                  icon="play-skip-forward"
                  disabled={!controlsEnabled}
                  onPress={handleSkip}
                  style={styles.transportButton}
                />
              </View>

              {running ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Stop flow"
                  onPress={handleReset}
                  style={({ pressed }) => [
                    styles.stopRow,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="stop-circle-outline"
                    size={22}
                    color={colors.inkMuted}
                  />
                  <Text style={styles.stopLabel}>Stop flow</Text>
                </Pressable>
              ) : null}
            </View>

            <Text style={styles.footnote}>
              Plays through the screen being off. Pause, skip and previous also
              work from the notification.
            </Text>
          </>
        )}
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    paddingHorizontal: layout.pagePadding,
    gap: spacing.md,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingHorizontal: layout.pagePadding,
  },
  loading: {
    fontSize: typeScale.body,
    lineHeight: leading.body,
    fontWeight: '600',
    color: colors.inkMuted,
    textAlign: 'center',
  },
  missing: {
    fontSize: typeScale.body,
    lineHeight: leading.body,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
  },
  stretch: {
    alignSelf: 'stretch',
  },
  closeButton: {
    minWidth: 88,
  },
  nowCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: layout.pagePadding,
    gap: spacing.xxs,
    ...elevation.card,
  },
  kicker: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  nowTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: colors.ink,
    includeFontPadding: false,
  },
  nowMeta: {
    marginTop: spacing.xxs,
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '600',
    color: colors.inkMuted,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  progressCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.lg,
    gap: spacing.xs,
    ...elevation.card,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  progressTitle: {
    fontSize: typeScale.label,
    lineHeight: leading.label,
    fontWeight: '700',
    letterSpacing: -0.1,
    color: colors.ink,
    includeFontPadding: false,
  },
  progressValue: {
    fontSize: typeScale.label,
    lineHeight: leading.label,
    fontWeight: '700',
    color: colors.inkMuted,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  track: {
    width: '100%',
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  progressMeta: {
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '600',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  actions: {
    gap: spacing.sm,
  },
  transport: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  transportButton: {
    flex: 1,
  },
  stopRow: {
    minHeight: layout.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  stopLabel: {
    fontSize: typeScale.body,
    lineHeight: leading.body,
    fontWeight: '600',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  pressed: {
    opacity: 0.75,
  },
  footnote: {
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '400',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: layout.pagePadding,
    gap: spacing.md,
    ...elevation.card,
  },
  emptyTitle: {
    fontSize: typeScale.name,
    lineHeight: leading.name,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.ink,
    includeFontPadding: false,
  },
  emptyText: {
    fontSize: typeScale.body,
    lineHeight: leading.body,
    fontWeight: '400',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
});

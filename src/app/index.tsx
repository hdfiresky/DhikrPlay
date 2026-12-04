import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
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
import { formatGap, formatSpeed } from '../types/dhikr';

export default function DhikrScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const recordings = useDhikrStore((state) => state.recordings);
  const activeId = useDhikrStore((state) => state.activeId);
  const session = useDhikrStore((state) => state.session);
  const ready = useDhikrStore((state) => state.ready);
  const startSession = useDhikrStore((state) => state.startSession);
  const pauseSession = useDhikrStore((state) => state.pauseSession);
  const resumeSession = useDhikrStore((state) => state.resumeSession);
  const resetSession = useDhikrStore((state) => state.resetSession);

  const showingSession =
    session.mode === 'single' &&
    session.status !== 'idle' &&
    session.recordingId != null;
  const flowActive =
    session.mode === 'flow' &&
    session.status !== 'idle' &&
    session.flowId != null;
  const activeFlowId = flowActive ? session.flowId : null;
  const lookupId = showingSession ? session.recordingId : activeId;
  const active = recordings.find((item) => item.id === lookupId) ?? null;

  useEffect(() => {
    if (session.error) {
      Alert.alert('Playback stopped', session.error);
    }
  }, [session.error]);

  const count = showingSession ? session.count : 0;
  const target = showingSession ? session.target : active?.target ?? null;

  const hint =
    session.status === 'playing'
      ? 'Playing'
      : session.status === 'paused'
        ? 'Paused'
        : session.status === 'completed'
          ? 'Complete'
          : session.status === 'error'
            ? 'Stopped'
            : 'Ready';

  const primaryLabel =
    session.status === 'playing'
      ? 'Pause'
      : session.status === 'paused'
        ? 'Resume'
        : session.status === 'completed'
          ? 'Start again'
          : 'Start';

  const handlePrimary = async () => {
    try {
      if (session.status === 'playing') {
        await pauseSession();
        return;
      }
      if (session.status === 'paused' || session.status === 'completed') {
        await resumeSession();
        return;
      }
      if (active) {
        await ensureNotificationPermission();
        await startSession(active);
      }
    } catch (error) {
      Alert.alert(
        'Could not start',
        error instanceof Error ? error.message : 'Something went wrong.',
      );
    }
  };

  const handleReset = async () => {
    try {
      await resetSession();
    } catch {
      Alert.alert('Could not reset', 'Please try again.');
    }
  };

  if (!ready) {
    return (
      <ScreenBackground>
        <View style={styles.centerFill}>
          <Text style={styles.loading}>Preparing your dhikr…</Text>
        </View>
      </ScreenBackground>
    );
  }

  const title = flowActive ? 'Dhikr' : active?.name ?? 'Dhikr';

  return (
    <ScreenBackground>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: insets.top + layout.screenTop,
            paddingBottom:
              insets.bottom +
              layout.tabBarHeight +
              layout.tabBarGap +
              spacing.lg,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title={title} />

        <View
          style={[
            styles.body,
            active || flowActive ? null : styles.bodyCentered,
          ]}
        >
          {activeFlowId ? (
            <View style={styles.flowCard}>
              <Text style={styles.flowKicker}>Flow in progress</Text>
              <Text style={styles.flowName} numberOfLines={2}>
                {session.flowName || 'Your flow'}
              </Text>
              <Text style={styles.flowMeta}>
                {session.status === 'playing'
                  ? 'Playing'
                  : session.status === 'paused'
                    ? 'Paused'
                    : session.status === 'completed'
                      ? 'Complete'
                      : 'Stopped'}{' '}
                · Recording {session.itemIndex + 1} of {session.itemCount}
              </Text>
              <PrimaryButton
                label="Open flow player"
                variant="tonal"
                icon="layers"
                onPress={() => router.push(`/flow-run?id=${activeFlowId}`)}
                style={styles.stretch}
              />
            </View>
          ) : active ? (
            <>
              <CounterRing
                count={count}
                target={target}
                status={session.status}
                hint={hint}
                style={styles.cardFill}
              />

              <View style={styles.actions}>
                <PrimaryButton
                  label={primaryLabel}
                  icon={
                    session.status === 'playing'
                      ? 'pause'
                      : session.status === 'completed'
                        ? 'refresh'
                        : 'play'
                  }
                  onPress={handlePrimary}
                />

                <PrimaryButton
                  label="Reset"
                  variant="secondary"
                  onPress={handleReset}
                  disabled={count === 0 && session.status === 'idle'}
                />
              </View>

              <View style={styles.meta}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Change dhikr"
                  onPress={() => router.replace('/library')}
                  style={({ pressed }) => [
                    styles.linkRow,
                    pressed && styles.linkRowPressed,
                  ]}
                >
                  <Text style={styles.linkLabel}>Change dhikr</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={20}
                    color={colors.inkSubtle}
                  />
                </Pressable>
                <Text style={styles.pauseNote}>
                  {formatSpeed(active.speed)} ·{' '}
                  {formatGap(active.intervalMs)} pause between rounds
                </Text>
              </View>
            </>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {recordings.length === 0 ? 'No dhikr yet' : 'Choose a dhikr'}
              </Text>
              <Text style={styles.emptyText}>
                {recordings.length === 0
                  ? 'Record it once, then play it for as many rounds as you like.'
                  : 'Pick one from your library, or record a new one.'}
              </Text>
              <PrimaryButton
                label={
                  recordings.length === 0
                    ? 'Record a dhikr'
                    : 'Open library'
                }
                icon={recordings.length === 0 ? 'mic' : 'albums'}
                onPress={() =>
                  recordings.length === 0
                    ? router.push('/record')
                    : router.replace('/library')
                }
                style={styles.stretch}
              />
            </View>
          )}
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    paddingHorizontal: layout.pagePadding,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: layout.pagePadding,
  },
  loading: {
    fontSize: typeScale.body,
    lineHeight: leading.body,
    fontWeight: '600',
    color: colors.inkMuted,
    textAlign: 'center',
  },
  body: {
    flexGrow: 1,
    gap: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  bodyCentered: {
    justifyContent: 'center',
  },
  cardFill: {
    flexGrow: 1,
  },
  actions: {
    gap: spacing.sm,
  },
  meta: {
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    gap: spacing.xxs,
  },
  linkRow: {
    minHeight: layout.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  linkRowPressed: {
    opacity: 0.7,
  },
  linkLabel: {
    fontSize: typeScale.body,
    lineHeight: leading.body,
    fontWeight: '600',
    letterSpacing: -0.1,
    color: colors.ink,
    includeFontPadding: false,
  },
  pauseNote: {
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '600',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  flowCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    padding: layout.pagePadding,
    gap: spacing.xxs,
    ...elevation.card,
  },
  flowKicker: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  flowName: {
    fontSize: typeScale.name,
    lineHeight: leading.name,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.ink,
    includeFontPadding: false,
  },
  flowMeta: {
    marginTop: spacing.xxs,
    marginBottom: spacing.xs,
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '600',
    color: colors.inkMuted,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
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
  stretch: {
    alignSelf: 'stretch',
    marginTop: spacing.xs,
  },
});

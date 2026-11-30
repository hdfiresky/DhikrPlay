import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenBackground } from '../components/ScreenBackground';
import { ScreenHeader } from '../components/ScreenHeader';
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
import { DhikrFlow, formatFlowRounds, flowTotalRepetitions } from '../types/flow';

function sessionLabel(status: string): string {
  if (status === 'playing') return 'Playing';
  if (status === 'paused') return 'Paused';
  if (status === 'completed') return 'Done';
  return 'Stopped';
}

export default function FlowsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const flows = useDhikrStore((state) => state.flows);
  const session = useDhikrStore((state) => state.session);
  const removeFlow = useDhikrStore((state) => state.removeFlow);

  const confirmDelete = (flow: DhikrFlow) => {
    Alert.alert(
      'Delete this flow?',
      `“${flow.name}” will be removed. Its recordings stay in the Library.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            removeFlow(flow.id).catch(() =>
              Alert.alert('Could not delete', 'Please try again.'),
            );
          },
        },
      ],
    );
  };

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
        <ScreenHeader title="Flows" />

        {flows.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No flows yet</Text>
            <Text style={styles.emptyText}>
              A flow plays several recordings one after another, each with its
              own rounds and pause.
            </Text>
            <PrimaryButton
              label="New flow"
              icon="add"
              onPress={() => router.push('/flow')}
              style={styles.stretch}
            />
          </View>
        ) : (
          <>
            <PrimaryButton
              label="New flow"
              icon="add"
              onPress={() => router.push('/flow')}
              style={styles.stretch}
            />

            <View style={styles.list}>
              {flows.map((flow) => {
                const total = flowTotalRepetitions(flow);
                const running =
                  session.flowId === flow.id && session.status !== 'idle';
                const canPlay = flow.items.length > 0;

                return (
                  <View
                    key={flow.id}
                    style={[styles.card, running && styles.cardActive]}
                  >
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={2}>
                        {flow.name}
                      </Text>
                      {running ? (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>
                            {sessionLabel(session.status)}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.meta}>
                      {flow.items.length === 0
                        ? 'No recordings yet'
                        : `${flow.items.length} ${
                            flow.items.length === 1 ? 'recording' : 'recordings'
                          } · ${formatFlowRounds(total)}`}
                    </Text>

                    <PrimaryButton
                      label={running ? 'Open player' : 'Play this flow'}
                      variant="tonal"
                      icon={running ? 'play-circle' : 'play'}
                      accessibilityLabel={`Play ${flow.name}`}
                      disabled={!canPlay && !running}
                      onPress={() =>
                        router.push(`/flow-run?id=${flow.id}`)
                      }
                      style={styles.playButton}
                    />

                    <View style={styles.actions}>
                      <PrimaryButton
                        label="Edit"
                        variant="tonal"
                        accessibilityLabel={`Edit ${flow.name}`}
                        onPress={() => router.push(`/flow?id=${flow.id}`)}
                        style={styles.action}
                      />
                      <PrimaryButton
                        label="Delete"
                        variant="tonal"
                        accessibilityLabel={`Delete ${flow.name}`}
                        onPress={() => confirmDelete(flow)}
                        style={styles.action}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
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
    gap: spacing.lg,
  },
  list: {
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: layout.pagePadding,
    ...elevation.card,
  },
  cardActive: {
    borderColor: colors.hairlineStrong,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  name: {
    flexShrink: 1,
    fontSize: typeScale.name,
    lineHeight: leading.name,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.ink,
    includeFontPadding: false,
  },
  badge: {
    height: 28,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 0.2,
    color: colors.onInk,
    includeFontPadding: false,
  },
  meta: {
    marginTop: spacing.xs,
    fontSize: typeScale.label,
    lineHeight: leading.label,
    fontWeight: '600',
    color: colors.inkMuted,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  playButton: {
    marginTop: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  action: {
    flex: 1,
  },
  stretch: {
    alignSelf: 'stretch',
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

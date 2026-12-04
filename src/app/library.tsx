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
import { DhikrRecording, formatGap, formatSpeed } from '../types/dhikr';

export default function LibraryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const recordings = useDhikrStore((state) => state.recordings);
  const activeId = useDhikrStore((state) => state.activeId);
  const setActive = useDhikrStore((state) => state.setActive);
  const removeRecording = useDhikrStore((state) => state.removeRecording);

  const select = async (item: DhikrRecording) => {
    await setActive(item.id);
    router.replace('/');
  };

  const confirmDelete = (item: DhikrRecording) => {
    Alert.alert(
      'Delete this dhikr?',
      `“${item.name}” and its recording will be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            removeRecording(item.id).catch(() =>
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
        <ScreenHeader title="Library" />

        {recordings.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No recordings yet</Text>
            <Text style={styles.emptyText}>
              Record a dhikr once and it will wait for you here.
            </Text>
            <PrimaryButton
              label="Record a dhikr"
              icon="mic"
              onPress={() => router.push('/record')}
              style={styles.stretch}
            />
          </View>
        ) : (
          <>
            <PrimaryButton
              label="New recording"
              icon="add"
              onPress={() => router.push('/record')}
              style={styles.stretch}
            />

            <View style={styles.list}>
              {recordings.map((item) => {
                const inUse = item.id === activeId;
                const limitLabel =
                  item.target == null ? 'No limit' : `${item.target} rounds`;

                return (
                  <View
                    key={item.id}
                    style={[styles.card, inUse && styles.cardInUse]}
                  >
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={2}>
                        {item.name}
                      </Text>
                      {inUse ? (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>In use</Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.meta}>
                      {limitLabel} · {formatSpeed(item.speed)} ·{' '}
                      {formatGap(item.intervalMs)} pause
                    </Text>

                    {inUse ? null : (
                      <PrimaryButton
                        label="Use this dhikr"
                        variant="tonal"
                        accessibilityLabel={`Use ${item.name}`}
                        onPress={() => select(item)}
                        style={styles.useButton}
                      />
                    )}

                    <View
                      style={[styles.actions, inUse && styles.actionsInUse]}
                    >
                      <PrimaryButton
                        label="Edit"
                        variant="tonal"
                        accessibilityLabel={`Edit ${item.name}`}
                        onPress={() => router.push(`/record?id=${item.id}`)}
                        style={styles.action}
                      />
                      <PrimaryButton
                        label="Delete"
                        variant="tonal"
                        accessibilityLabel={`Delete ${item.name}`}
                        onPress={() => confirmDelete(item)}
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
  cardInUse: {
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
  useButton: {
    marginTop: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  actionsInUse: {
    marginTop: spacing.md,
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

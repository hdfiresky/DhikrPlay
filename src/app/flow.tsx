import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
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
import {
  INTERVAL_STEP_MS,
  MAX_INTERVAL_MS,
  MIN_INTERVAL_MS,
  clampIntervalMs,
  formatDuration,
  formatGap,
  formatSpeed,
} from '../types/dhikr';
import {
  FlowItem,
  MAX_REPETITIONS,
  MIN_REPETITIONS,
  clampRepetitions,
  defaultFlowItem,
} from '../types/flow';

const DEFAULT_FLOW_NAME = 'My flow';

/** Card geometry. Absolute rows make drag maths exact and cheap. */
const CARD_HEIGHT = 176;
const CARD_GAP = 12;
const CARD_STEP = CARD_HEIGHT + CARD_GAP;

function nextDefaultFlowName(existingNames: string[]): string {
  const taken = new Set(existingNames.map((name) => name.trim().toLowerCase()));
  if (!taken.has(DEFAULT_FLOW_NAME.toLowerCase())) return DEFAULT_FLOW_NAME;
  let suffix = 2;
  while (taken.has(`${DEFAULT_FLOW_NAME} ${suffix}`.toLowerCase())) {
    suffix += 1;
  }
  return `${DEFAULT_FLOW_NAME} ${suffix}`;
}

function previewOrder(
  items: FlowItem[],
  from: number | null,
  to: number | null,
): FlowItem[] {
  if (from == null || to == null || from === to) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (!moved) return items;
  next.splice(to, 0, moved);
  return next;
}

function RoundsControl({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));

  useEffect(() => {
    setText(String(value));
  }, [value]);

  const commit = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    onChange(clampRepetitions(parsed));
  };

  return (
    <View style={styles.stepper}>
      <Text style={styles.stepLabel} allowFontScaling={false}>
        Rounds
      </Text>
      <View style={styles.stepControl}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fewer rounds"
          accessibilityState={{ disabled: value <= MIN_REPETITIONS }}
          disabled={value <= MIN_REPETITIONS}
          onPress={() => onChange(clampRepetitions(value - 1))}
          style={({ pressed }) => [
            styles.stepKey,
            value <= MIN_REPETITIONS && styles.stepKeyOff,
            pressed && value > MIN_REPETITIONS && styles.pressed,
          ]}
        >
          <Text
            style={[
              styles.stepSymbol,
              value <= MIN_REPETITIONS && styles.stepSymbolOff,
            ]}
            allowFontScaling={false}
          >
            −
          </Text>
        </Pressable>
        <TextInput
          value={text}
          onChangeText={(raw) => {
            const digits = raw.replace(/[^0-9]/g, '').slice(0, 4);
            setText(digits);
            if (digits !== '') commit(digits);
          }}
          onBlur={() => {
            const parsed = Number.parseInt(text, 10);
            if (Number.isFinite(parsed) && parsed >= 1) {
              const next = clampRepetitions(parsed);
              onChange(next);
              setText(String(next));
            } else {
              setText(String(value));
            }
          }}
          onSubmitEditing={() => {
            const parsed = Number.parseInt(text, 10);
            if (Number.isFinite(parsed) && parsed >= 1) {
              const next = clampRepetitions(parsed);
              onChange(next);
              setText(String(next));
            } else {
              setText(String(value));
            }
          }}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={4}
          selectTextOnFocus
          style={styles.stepInput}
          accessibilityLabel="Rounds for this recording"
          allowFontScaling={false}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More rounds"
          accessibilityState={{ disabled: value >= MAX_REPETITIONS }}
          disabled={value >= MAX_REPETITIONS}
          onPress={() => onChange(clampRepetitions(value + 1))}
          style={({ pressed }) => [
            styles.stepKey,
            value >= MAX_REPETITIONS && styles.stepKeyOff,
            pressed && value < MAX_REPETITIONS && styles.pressed,
          ]}
        >
          <Text
            style={[
              styles.stepSymbol,
              value >= MAX_REPETITIONS && styles.stepSymbolOff,
            ]}
            allowFontScaling={false}
          >
            +
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

type StepperProps = {
  label: string;
  value: string;
  decrementLabel: string;
  incrementLabel: string;
  canDecrement: boolean;
  canIncrement: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
};

function CompactStepper({
  label,
  value,
  decrementLabel,
  incrementLabel,
  canDecrement,
  canIncrement,
  onDecrement,
  onIncrement,
}: StepperProps) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepLabel} allowFontScaling={false}>
        {label}
      </Text>
      <View style={styles.stepControl}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={decrementLabel}
          accessibilityState={{ disabled: !canDecrement }}
          disabled={!canDecrement}
          onPress={onDecrement}
          style={({ pressed }) => [
            styles.stepKey,
            !canDecrement && styles.stepKeyOff,
            pressed && canDecrement && styles.pressed,
          ]}
        >
          <Text
            style={[styles.stepSymbol, !canDecrement && styles.stepSymbolOff]}
            allowFontScaling={false}
          >
            −
          </Text>
        </Pressable>
        <Text
          style={styles.stepValue}
          numberOfLines={1}
          adjustsFontSizeToFit
          allowFontScaling={false}
        >
          {value}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={incrementLabel}
          accessibilityState={{ disabled: !canIncrement }}
          disabled={!canIncrement}
          onPress={onIncrement}
          style={({ pressed }) => [
            styles.stepKey,
            !canIncrement && styles.stepKeyOff,
            pressed && canIncrement && styles.pressed,
          ]}
        >
          <Text
            style={[styles.stepSymbol, !canIncrement && styles.stepSymbolOff]}
            allowFontScaling={false}
          >
            +
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function FlowEditorScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();

  const editId = typeof params.id === 'string' ? params.id : undefined;

  const ready = useDhikrStore((state) => state.ready);
  const flows = useDhikrStore((state) => state.flows);
  const recordings = useDhikrStore((state) => state.recordings);
  const addFlow = useDhikrStore((state) => state.addFlow);
  const updateFlow = useDhikrStore((state) => state.updateFlow);

  const editing = editId
    ? flows.find((flow) => flow.id === editId) ?? null
    : null;

  const [name, setName] = useState('');
  const [nameEdited, setNameEdited] = useState(false);
  const [items, setItems] = useState<FlowItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragTo, setDragTo] = useState<number | null>(null);

  const dragY = useRef(new Animated.Value(0)).current;
  const dragFromRef = useRef<number | null>(null);
  const dragToRef = useRef<number | null>(null);
  const hydrated = useRef(false);

  const suggestedName = useMemo(
    () => nextDefaultFlowName(flows.map((flow) => flow.name)),
    [flows],
  );

  useEffect(() => {
    if (!editing || hydrated.current) return;
    hydrated.current = true;
    setName(editing.name);
    setItems(editing.items);
  }, [editing]);

  const nameValue = editing || nameEdited ? name : suggestedName;
  const finalName =
    nameValue.trim() || (editing ? editing.name : suggestedName);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/flows');
    }
  };

  const recordingById = useMemo(() => {
    const map = new Map(recordings.map((item) => [item.id, item]));
    return map;
  }, [recordings]);

  const beginDrag = (index: number) => {
    dragFromRef.current = index;
    dragToRef.current = index;
    setDragFrom(index);
    setDragTo(index);
    dragY.setValue(0);
  };

  const moveDrag = (index: number, dy: number) => {
    dragY.setValue(dy);
    const target = Math.max(
      0,
      Math.min(items.length - 1, Math.round((index * CARD_STEP + dy) / CARD_STEP)),
    );
    if (target !== dragToRef.current) {
      dragToRef.current = target;
      setDragTo(target);
    }
  };

  const endDrag = () => {
    const from = dragFromRef.current;
    const to = dragToRef.current;
    if (from != null && to != null && from !== to) {
      setItems((previous) => {
        const next = [...previous];
        const [moved] = next.splice(from, 1);
        if (!moved) return previous;
        next.splice(to, 0, moved);
        return next;
      });
    }
    dragFromRef.current = null;
    dragToRef.current = null;
    setDragFrom(null);
    setDragTo(null);
    dragY.setValue(0);
  };

  // The responder objects must stay identical for the whole gesture. Creating
  // a new PanResponder on every render (as this screen used to) replaced the
  // handler mid-drag, so `gesture.dy` never reached the overlay and the card
  // simply refused to move.
  const dragActions = useRef({ beginDrag, moveDrag, endDrag });
  dragActions.current = { beginDrag, moveDrag, endDrag };

  const dragPanResponders = useMemo(
    () =>
      Array.from({ length: items.length }, (_, index) =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onStartShouldSetPanResponderCapture: () => true,
          onMoveShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponderCapture: () => true,
          onPanResponderGrant: () => dragActions.current.beginDrag(index),
          onPanResponderMove: (_, gesture) =>
            dragActions.current.moveDrag(index, gesture.dy),
          onPanResponderRelease: () => dragActions.current.endDrag(),
          onPanResponderTerminate: () => dragActions.current.endDrag(),
          onPanResponderTerminationRequest: () => false,
          onShouldBlockNativeResponder: () => true,
        }),
      ),
    [items.length],
  );

  const panHandlersFor = (index: number) =>
    dragPanResponders[index]?.panHandlers ?? {};

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    setItems((previous) => {
      const next = [...previous];
      const [moved] = next.splice(from, 1);
      if (!moved) return previous;
      next.splice(to, 0, moved);
      return next;
    });
  };

  const addItem = (recordingId: string) => {
    setItems((previous) => [...previous, defaultFlowItem(recordingId)]);
    setPickerOpen(false);
  };

  const removeItem = (itemId: string) => {
    setItems((previous) => previous.filter((item) => item.id !== itemId));
  };

  const updateItem = (itemId: string, patch: Partial<FlowItem>) => {
    setItems((previous) =>
      previous.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    );
  };

  const missingItems = items.filter(
    (item) => !recordingById.has(item.recordingId),
  );
  const canSave = items.length > 0 && missingItems.length === 0 && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      if (editing) {
        await updateFlow(editing.id, { name: finalName, items });
      } else {
        await addFlow({ name: finalName, items });
      }
      goBack();
    } catch {
      Alert.alert('Could not save', 'The flow could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  if (editId && !ready) {
    return (
      <ScreenBackground>
        <View style={styles.centerFill}>
          <Text style={styles.loading}>Preparing your flows…</Text>
        </View>
      </ScreenBackground>
    );
  }

  if (editId && ready && !editing) {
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

  const preview = previewOrder(items, dragFrom, dragTo);
  const draggedItem =
    dragFrom != null ? items[dragFrom] ?? null : null;
  const draggedTarget = dragTo ?? dragFrom ?? 0;

  const helper = editing
    ? 'Drag a recording to reorder. Save to keep your changes.'
    : items.length === 0
      ? 'Add at least one recording to save this flow.'
      : 'Drag a recording by its handle to reorder.';

  const renderCard = (
    item: FlowItem,
    position: number,
    realIndex: number,
    state: 'normal' | 'source' | 'overlay',
  ) => {
    const recording = recordingById.get(item.recordingId);
    return (
      <View
        style={[
          styles.itemCard,
          state === 'source' && styles.itemCardSource,
          state === 'overlay' && styles.itemCardDragging,
        ]}
      >
        <View style={styles.itemTop}>
          <View
            {...panHandlersFor(realIndex)}
            accessible={state !== 'overlay'}
            accessibilityRole="button"
            accessibilityLabel={`Reorder ${recording?.name ?? 'recording'}`}
            accessibilityHint="Drag up or down, or swipe up or down to move"
            accessibilityActions={[
              { name: 'decrement', label: 'Move up' },
              { name: 'increment', label: 'Move down' },
            ]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'decrement') {
                moveItem(realIndex, realIndex - 1);
              } else if (event.nativeEvent.actionName === 'increment') {
                moveItem(realIndex, realIndex + 1);
              }
            }}
            style={styles.dragHandle}
          >
            <Ionicons
              name="reorder-three-outline"
              size={28}
              color={colors.inkMuted}
            />
          </View>

          <View style={styles.itemTitleBlock}>
            <Text style={styles.itemKicker} allowFontScaling={false}>
              Recording {position + 1}
              {recording ? ` · ${formatSpeed(recording.speed)}` : ''}
            </Text>
            <Text style={styles.itemName} numberOfLines={1}>
              {recording?.name ?? 'Missing recording'}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${recording?.name ?? 'recording'} from flow`}
            onPress={() => removeItem(item.id)}
            style={({ pressed }) => [styles.removeButton, pressed && styles.pressed]}
          >
            <Ionicons name="trash-outline" size={22} color={colors.inkMuted} />
          </Pressable>
        </View>

        <View style={styles.stepperRow}>
          <RoundsControl
            value={item.repetitions}
            onChange={(value) =>
              updateItem(item.id, { repetitions: value })
            }
          />
          <CompactStepper
            label="Pause"
            value={formatGap(item.pauseMs)}
            decrementLabel="Shorter pause"
            incrementLabel="Longer pause"
            canDecrement={item.pauseMs > MIN_INTERVAL_MS}
            canIncrement={item.pauseMs < MAX_INTERVAL_MS}
            onDecrement={() => {
              updateItem(item.id, {
                pauseMs: clampIntervalMs(item.pauseMs - INTERVAL_STEP_MS),
              });
            }}
            onIncrement={() => {
              updateItem(item.id, {
                pauseMs: clampIntervalMs(item.pauseMs + INTERVAL_STEP_MS),
              });
            }}
          />
        </View>
      </View>
    );
  };

  return (
    <ScreenBackground>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          scrollEnabled={dragFrom == null}
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: insets.top + layout.screenTop,
              paddingBottom: spacing.lg,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          showsVerticalScrollIndicator
        >
          <ScreenHeader
            title={editing ? 'Edit flow' : 'New flow'}
            action={
              <PrimaryButton
                label="Close"
                variant="secondary"
                accessibilityLabel="Close"
                onPress={goBack}
                style={styles.closeButton}
              />
            }
          />

          <View style={styles.field}>
            <View style={styles.labelRow}>
              <Text style={styles.fieldLabel}>Name</Text>
              {editing ? null : (
                <Text style={styles.fieldHint}>Suggested — tap to change</Text>
              )}
            </View>
            <TextInput
              value={nameValue}
              onChangeText={(text) => {
                setName(text);
                setNameEdited(true);
              }}
              placeholder={suggestedName}
              placeholderTextColor={colors.inkSubtle}
              style={styles.input}
              maxLength={48}
              returnKeyType="done"
              selectTextOnFocus
              accessibilityLabel="Flow name"
            />
          </View>

          <View style={styles.listHeader}>
            <Text style={styles.sectionTitle}>Recordings</Text>
            {items.length > 0 ? (
              <Text style={styles.sectionMeta}>
                {items.length} {items.length === 1 ? 'item' : 'items'}
              </Text>
            ) : null}
          </View>

          {items.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Nothing in this flow yet</Text>
              <Text style={styles.emptyText}>
                Add short dhikr, or a longer Surah or Dua. Each one keeps its own
                rounds and pause.
              </Text>
            </View>
          ) : (
            <View
              style={{
                height: items.length * CARD_STEP - CARD_GAP,
                marginVertical: spacing.xxs,
              }}
            >
              {preview.map((item, visualIndex) => {
                const realIndex = items.findIndex((entry) => entry.id === item.id);
                const isSource =
                  draggedItem != null && item.id === draggedItem.id;
                return (
                  <View
                    key={item.id}
                    style={[styles.absRow, { top: visualIndex * CARD_STEP }]}
                  >
                    {renderCard(
                      item,
                      visualIndex,
                      realIndex,
                      isSource ? 'source' : 'normal',
                    )}
                  </View>
                );
              })}
              {draggedItem ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.absRow,
                    styles.dragRow,
                    {
                      top: (dragFrom ?? 0) * CARD_STEP,
                      transform: [{ translateY: dragY }],
                    },
                  ]}
                >
                  {renderCard(draggedItem, draggedTarget, dragFrom ?? 0, 'overlay')}
                </Animated.View>
              ) : null}
            </View>
          )}

          {recordings.length === 0 ? (
            <View style={styles.addCard}>
              <Text style={styles.emptyText}>
                Record a dhikr first, then add it here.
              </Text>
              <PrimaryButton
                label="Record a dhikr"
                icon="mic"
                variant="tonal"
                onPress={() => router.push('/record')}
                style={styles.stretch}
              />
            </View>
          ) : (
            <PrimaryButton
              label="Add recording"
              icon="add"
              variant="tonal"
              onPress={() => setPickerOpen(true)}
              style={styles.stretch}
            />
          )}

          {missingItems.length > 0 ? (
            <Text style={styles.warning}>
              Some recordings in this flow were deleted. Remove them before
              saving.
            </Text>
          ) : null}
        </ScrollView>

        <View
          style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}
        >
          <PrimaryButton
            label={editing ? 'Save changes' : 'Save flow'}
            onPress={save}
            busy={saving}
            disabled={!canSave}
            style={styles.stretch}
          />
          <Text style={styles.helper}>{helper}</Text>
        </View>
      </KeyboardAvoidingView>

      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPickerOpen(false)}
            accessibilityLabel="Close recording picker"
          />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <Text style={styles.sheetTitle}>Add a recording</Text>
            <Text style={styles.sheetHint}>
              It is added at the end. Drag to reorder afterwards.
            </Text>
            <ScrollView
              style={styles.sheetList}
              contentContainerStyle={styles.sheetListContent}
              showsVerticalScrollIndicator
            >
              {recordings.map((recording) => {
                const used = items.filter(
                  (item) => item.recordingId === recording.id,
                ).length;
                return (
                  <Pressable
                    key={recording.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${recording.name}`}
                    onPress={() => addItem(recording.id)}
                    style={({ pressed }) => [
                      styles.sheetRow,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.sheetRowText}>
                      <Text style={styles.sheetRowName} numberOfLines={1}>
                        {recording.name}
                      </Text>
                      <Text style={styles.sheetRowMeta} numberOfLines={1}>
                        {formatDuration(recording.durationMs)}
                        {used === 1
                          ? ' · already added'
                          : used > 1
                            ? ` · already added ${used} times`
                            : ''}
                      </Text>
                    </View>
                    <Ionicons
                      name="add-circle-outline"
                      size={26}
                      color={colors.ink}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
            <PrimaryButton
              label="Close"
              variant="secondary"
              onPress={() => setPickerOpen(false)}
              style={styles.stretch}
            />
          </View>
        </View>
      </Modal>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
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
  field: {
    gap: spacing.xs,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  fieldLabel: {
    fontSize: typeScale.label,
    lineHeight: leading.label,
    fontWeight: '600',
    letterSpacing: -0.1,
    color: colors.ink,
    includeFontPadding: false,
  },
  fieldHint: {
    flexShrink: 1,
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '400',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  input: {
    minHeight: layout.controlHeight,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    paddingHorizontal: layout.controlPadding,
    fontSize: 20,
    fontWeight: '600',
    color: colors.ink,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontSize: typeScale.label,
    lineHeight: leading.label,
    fontWeight: '700',
    letterSpacing: -0.1,
    color: colors.ink,
    includeFontPadding: false,
  },
  sectionMeta: {
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '600',
    color: colors.inkMuted,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  absRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: CARD_HEIGHT,
  },
  dragRow: {
    zIndex: 10,
    shadowColor: colors.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 14,
  },
  itemCard: {
    height: CARD_HEIGHT,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.md,
    ...elevation.card,
  },
  itemCardDragging: {
    borderColor: colors.hairlineStrong,
  },
  itemCardSource: {
    opacity: 0.28,
  },
  itemTop: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dragHandle: {
    width: 56,
    height: 56,
    marginLeft: -spacing.md + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitleBlock: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
  },
  itemKicker: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  itemName: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: colors.ink,
    includeFontPadding: false,
  },
  removeButton: {
    width: 56,
    height: 56,
    marginRight: -spacing.md + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  stepper: {
    flex: 1,
    gap: spacing.xxs,
  },
  stepLabel: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  stepControl: {
    height: layout.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
  },
  stepKey: {
    width: 50,
    height: layout.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepKeyOff: {
    backgroundColor: colors.surfaceSunken,
  },
  stepSymbol: {
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '600',
    color: colors.ink,
    includeFontPadding: false,
  },
  stepSymbolOff: {
    color: colors.inkSubtle,
  },
  stepValue: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  stepInput: {
    flex: 1,
    height: layout.minTouch,
    paddingVertical: 0,
    paddingHorizontal: 0,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: layout.pagePadding,
    gap: spacing.sm,
    ...elevation.card,
  },
  emptyTitle: {
    fontSize: 21,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.3,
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
  addCard: {
    gap: spacing.sm,
  },
  warning: {
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '600',
    color: colors.ink,
    includeFontPadding: false,
  },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingHorizontal: layout.pagePadding,
    paddingTop: spacing.md,
    gap: spacing.xs,
  },
  helper: {
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '600',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  pressed: {
    opacity: 0.9,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: layout.pagePadding,
    backgroundColor: 'rgba(23, 21, 15, 0.35)',
  },
  sheet: {
    maxHeight: '82%',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: layout.pagePadding,
    gap: spacing.sm,
    ...elevation.floating,
  },
  sheetTitle: {
    fontSize: typeScale.name,
    lineHeight: leading.name,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.ink,
    includeFontPadding: false,
  },
  sheetHint: {
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '400',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  sheetList: {
    flexGrow: 0,
    flexShrink: 1,
  },
  sheetListContent: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingRight: 2,
  },
  sheetRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
  },
  sheetRowText: {
    flex: 1,
    gap: 2,
  },
  sheetRowName: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.ink,
    includeFontPadding: false,
  },
  sheetRowMeta: {
    fontSize: typeScale.caption,
    lineHeight: leading.caption,
    fontWeight: '500',
    color: colors.inkMuted,
    includeFontPadding: false,
  },
});

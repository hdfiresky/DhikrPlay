import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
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
  clampIntervalMs,
  DEFAULT_INTERVAL_MS,
  INTERVAL_STEP_MS,
  MAX_INTERVAL_MS,
  MAX_TARGET,
  MIN_INTERVAL_MS,
  formatGap,
} from '../types/dhikr';

type Stage = 'idle' | 'recording' | 'recorded';

const DEFAULT_NAME_BASE = 'My dhikr';

/**
 * Lowest free default name: "My dhikr", then "My dhikr 2", "My dhikr 3"…
 * A suffix freed by a deleted recording is reused, and matching ignores case
 * and surrounding spaces so two defaults can never read the same.
 */
function nextDefaultName(existingNames: string[]): string {
  const taken = new Set(existingNames.map((name) => name.trim().toLowerCase()));
  if (!taken.has(DEFAULT_NAME_BASE.toLowerCase())) return DEFAULT_NAME_BASE;
  let suffix = 2;
  while (taken.has(`${DEFAULT_NAME_BASE} ${suffix}`.toLowerCase())) {
    suffix += 1;
  }
  return `${DEFAULT_NAME_BASE} ${suffix}`;
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function RecordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();

  const editId = typeof params.id === 'string' ? params.id : undefined;

  const ready = useDhikrStore((state) => state.ready);
  const recordings = useDhikrStore((state) => state.recordings);
  const addRecording = useDhikrStore((state) => state.addRecording);
  const updateRecording = useDhikrStore((state) => state.updateRecording);

  const editing = editId
    ? recordings.find((item) => item.id === editId) ?? null
    : null;

  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    directory: 'document',
  });
  const recorderState = useAudioRecorderState(recorder, 200);

  const [stage, setStage] = useState<Stage>('idle');
  const [name, setName] = useState(editing?.name ?? '');
  const [nameEdited, setNameEdited] = useState(false);
  const [limitText, setLimitText] = useState(
    editing?.target != null ? String(editing.target) : '',
  );
  const [noLimit, setNoLimit] = useState(editing ? editing.target == null : false);
  const [pauseMs, setPauseMs] = useState(() =>
    clampIntervalMs(editing?.intervalMs ?? DEFAULT_INTERVAL_MS),
  );
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [recordedMs, setRecordedMs] = useState(0);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);

  const hydrated = useRef(false);

  const suggestedName = useMemo(
    () => nextDefaultName(recordings.map((item) => item.name)),
    [recordings],
  );

  // An untouched new recording always shows the next free default name, even
  // when the library finishes loading after this screen mounts.
  const nameValue =
    editing || nameEdited ? name : suggestedName;
  const finalName =
    nameValue.trim() || (editing ? editing.name : suggestedName);

  useEffect(() => {
    if (!editing || hydrated.current) return;
    hydrated.current = true;
    setName(editing.name);
    setLimitText(editing.target != null ? String(editing.target) : '');
    setNoLimit(editing.target == null);
    setPauseMs(clampIntervalMs(editing.intervalMs));
  }, [editing]);

  useEffect(() => {
    return () => {
      setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    };
  }, []);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const startRecording = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Microphone needed',
          'Allow microphone access to record your dhikr.',
        );
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecordedUri(null);
      setRecordedMs(0);
      setStage('recording');
    } catch {
      Alert.alert('Could not record', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const stopRecording = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const duration = recorderState.durationMillis;
      await recorder.stop();
      const uri = recorder.uri;
      await setAudioModeAsync({ allowsRecording: false });
      if (!uri) {
        Alert.alert('Recording failed', 'No audio was captured. Try again.');
        setStage('idle');
        return;
      }
      setRecordedUri(uri);
      setRecordedMs(duration);
      setStage('recorded');
    } catch {
      Alert.alert('Could not stop recording', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const parsedLimit = Number.parseInt(limitText, 10);
  const limitValid =
    noLimit || (Number.isFinite(parsedLimit) && parsedLimit >= 1);
  const canSave = limitValid && Boolean(editing ?? recordedUri);

  const save = async () => {
    if (!canSave || saving) return;
    const target = noLimit
      ? null
      : Math.min(MAX_TARGET, Math.max(1, parsedLimit));
    setSaving(true);
    try {
      if (editing) {
        await updateRecording(editing.id, {
          name: finalName,
          target,
          intervalMs: pauseMs,
        });
      } else if (recordedUri) {
        await addRecording({
          name: finalName,
          sourceUri: recordedUri,
          durationMs: recordedMs,
          target,
          intervalMs: pauseMs,
        });
      }
      goBack();
    } catch {
      Alert.alert('Could not save', 'The recording could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setRecordedUri(null);
    setRecordedMs(0);
    setStage('idle');
  };

  if (editId && !ready) {
    return (
      <ScreenBackground>
        <View style={styles.centerFill}>
          <Text style={styles.loading}>Preparing your dhikr…</Text>
        </View>
      </ScreenBackground>
    );
  }

  if (editId && ready && !editing) {
    return (
      <ScreenBackground>
        <View style={styles.centerFill}>
          <Text style={styles.missing}>This dhikr is no longer available.</Text>
          <PrimaryButton
            label="Close"
            variant="secondary"
            onPress={goBack}
            style={styles.stretch}
          />
        </View>
      </ScreenBackground>
    );
  }

  const helper = editing
    ? 'Tap Save to keep your changes.'
    : stage === 'recording'
      ? 'Tap the circle to stop.'
      : !recordedUri
        ? 'Record a clip first.'
        : !limitValid
          ? 'Enter rounds, or choose No limit.'
          : 'Ready to save.';

  return (
    <ScreenBackground>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: insets.top + layout.screenTop,
              paddingBottom: spacing.md,
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <ScreenHeader
            title={editing ? 'Change dhikr' : 'Record dhikr'}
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
                <Text style={styles.fieldHint}>
                  Suggested — tap to change
                </Text>
              )}
            </View>
            <TextInput
              value={nameValue}
              onChangeText={(text) => {
                setName(text);
                setNameEdited(true);
              }}
              placeholder={editing ? editing.name : suggestedName}
              placeholderTextColor={colors.inkSubtle}
              style={styles.input}
              maxLength={48}
              returnKeyType="done"
              selectTextOnFocus
              accessibilityLabel="Name"
            />
          </View>

          {editing ? null : (
            <View style={styles.recorderBlock}>
              <View style={styles.recorderWrap}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    stage === 'recording'
                      ? 'Stop recording'
                      : stage === 'recorded'
                        ? 'Recorded'
                        : 'Start recording'
                  }
                  accessibilityState={{
                    disabled: stage === 'recorded' || busy,
                  }}
                  onPress={
                    stage === 'recording' ? stopRecording : startRecording
                  }
                  disabled={stage === 'recorded' || busy}
                  style={({ pressed }) => [
                    styles.recordButton,
                    stage === 'recorded' && styles.recordButtonDone,
                    pressed && stage !== 'recorded' && styles.pressed,
                  ]}
                >
                  {stage === 'recording' ? (
                    <View style={styles.stopGlyph} />
                  ) : stage === 'recorded' ? (
                    <Ionicons name="checkmark" size={32} color={colors.ink} />
                  ) : (
                    <Ionicons name="mic" size={32} color={colors.onInk} />
                  )}
                  <Text
                    style={[
                      styles.recordButtonText,
                      stage === 'recorded' && styles.recordButtonTextDone,
                    ]}
                  >
                    {stage === 'recording'
                      ? 'Recording'
                      : stage === 'recorded'
                        ? 'Recorded'
                        : 'Record'}
                  </Text>
                </Pressable>
              </View>
              <Text style={styles.timer}>
                {stage === 'recording'
                  ? formatClock(recorderState.durationMillis)
                  : stage === 'recorded'
                    ? formatClock(recordedMs)
                    : '0:00'}
              </Text>
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>How many rounds?</Text>
            <View style={styles.limitRow}>
              <TextInput
                value={limitText}
                onChangeText={(text) => {
                  setLimitText(text.replace(/[^0-9]/g, ''));
                  setNoLimit(false);
                }}
                placeholder="e.g. 33"
                placeholderTextColor={colors.inkSubtle}
                style={[
                  styles.input,
                  styles.limitInput,
                  noLimit && styles.inputOff,
                ]}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={4}
                editable={!noLimit}
                accessibilityLabel="How many rounds"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="No limit"
                accessibilityState={{ selected: noLimit }}
                onPress={() => setNoLimit((value) => !value)}
                style={({ pressed }) => [
                  styles.noLimit,
                  noLimit && styles.noLimitOn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={noLimit ? 'checkmark' : 'ellipse-outline'}
                  size={18}
                  color={noLimit ? colors.onInk : colors.inkMuted}
                />
                <Text
                  style={[
                    styles.noLimitText,
                    noLimit && styles.noLimitTextOn,
                  ]}
                >
                  No limit
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Pause between rounds</Text>
            <View style={styles.stepper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease pause"
                accessibilityState={{ disabled: pauseMs <= MIN_INTERVAL_MS }}
                disabled={pauseMs <= MIN_INTERVAL_MS}
                onPress={() =>
                  setPauseMs((value) =>
                    clampIntervalMs(value - INTERVAL_STEP_MS),
                  )
                }
                style={({ pressed }) => [
                  styles.stepButton,
                  pauseMs <= MIN_INTERVAL_MS && styles.stepButtonOff,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.stepSymbol,
                    pauseMs <= MIN_INTERVAL_MS && styles.stepSymbolOff,
                  ]}
                >
                  −
                </Text>
              </Pressable>
              <Text style={styles.stepValue}>{formatGap(pauseMs)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase pause"
                accessibilityState={{ disabled: pauseMs >= MAX_INTERVAL_MS }}
                disabled={pauseMs >= MAX_INTERVAL_MS}
                onPress={() =>
                  setPauseMs((value) =>
                    clampIntervalMs(value + INTERVAL_STEP_MS),
                  )
                }
                style={({ pressed }) => [
                  styles.stepButton,
                  pauseMs >= MAX_INTERVAL_MS && styles.stepButtonOff,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.stepSymbol,
                    pauseMs >= MAX_INTERVAL_MS && styles.stepSymbolOff,
                  ]}
                >
                  +
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            { paddingBottom: insets.bottom + spacing.md },
          ]}
        >
          <View style={styles.actionRow}>
            <PrimaryButton
              label="Save"
              onPress={save}
              busy={saving}
              disabled={!canSave}
              style={styles.save}
            />
            {editing || !recordedUri ? null : (
              <PrimaryButton
                label="Discard"
                variant="quiet"
                onPress={discard}
                style={styles.discard}
              />
            )}
          </View>
          <Text style={styles.helper}>{helper}</Text>
        </View>
      </KeyboardAvoidingView>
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
  inputOff: {
    backgroundColor: colors.surfaceSunken,
    color: colors.inkSubtle,
  },
  limitRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  limitInput: {
    flex: 1,
    fontSize: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  noLimit: {
    minWidth: 136,
    flexShrink: 0,
    minHeight: layout.controlHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.sm,
  },
  noLimitOn: {
    backgroundColor: colors.ink,
  },
  noLimitText: {
    fontSize: typeScale.buttonSmall,
    lineHeight: leading.buttonSmall,
    fontWeight: '600',
    letterSpacing: -0.1,
    color: colors.ink,
    includeFontPadding: false,
  },
  noLimitTextOn: {
    color: colors.onInk,
  },
  recorderBlock: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  recorderWrap: {
    width: 144,
    height: 144,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordButton: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    backgroundColor: colors.ink,
    borderWidth: 1,
    borderColor: colors.ink,
    ...elevation.card,
  },
  recordButtonDone: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.hairline,
  },
  recordButtonText: {
    fontSize: typeScale.label,
    lineHeight: leading.label,
    fontWeight: '700',
    letterSpacing: -0.1,
    color: colors.onInk,
    includeFontPadding: false,
  },
  recordButtonTextDone: {
    color: colors.ink,
  },
  stopGlyph: {
    width: 20,
    height: 20,
    borderRadius: 5,
    backgroundColor: colors.onInk,
  },
  timer: {
    fontSize: typeScale.timer,
    lineHeight: 44,
    fontWeight: '700',
    letterSpacing: -1,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  stepper: {
    minHeight: layout.minTouch + spacing.xs * 2 + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.xs,
  },
  stepButton: {
    width: layout.minTouch,
    height: layout.minTouch,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  stepButtonOff: {
    backgroundColor: colors.surfaceSunken,
  },
  stepSymbol: {
    fontSize: 28,
    lineHeight: 32,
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
    fontSize: typeScale.name,
    lineHeight: leading.name,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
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
  actionRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  save: {
    flex: 1,
  },
  discard: {
    minWidth: 104,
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
    transform: [{ scale: 0.985 }],
  },
});

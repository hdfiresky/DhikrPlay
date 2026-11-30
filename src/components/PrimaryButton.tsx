import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  colors,
  layout,
  leading,
  radius,
  spacing,
  typeScale,
} from '../theme/theme';

type Variant = 'primary' | 'secondary' | 'tonal' | 'quiet';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  busy?: boolean;
  hint?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Filled ink = the single primary action on a screen. Secondary sits on a
 * hairline card edge, tonal sits on a soft fill inside a card, quiet is a bare
 * label with a full-size touch target.
 */
export function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  busy = false,
  hint,
  accessibilityLabel,
  style,
}: Props) {
  const isDisabled = disabled || busy;
  const isPrimary = variant === 'primary';
  const labelColor = isDisabled
    ? colors.disabledInk
    : isPrimary
      ? colors.onInk
      : colors.ink;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: isDisabled, busy }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'tonal' && styles.tonal,
        variant === 'quiet' && styles.quiet,
        pressed && !isDisabled && styles.pressed,
        isDisabled && isPrimary && styles.primaryDisabled,
        isDisabled && variant === 'tonal' && styles.tonalDisabled,
        isDisabled && variant === 'secondary' && styles.secondaryDisabled,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={labelColor} />
      ) : (
        <View style={styles.content}>
          {icon ? (
            <Ionicons name={icon} size={isPrimary ? 26 : 20} color={labelColor} />
          ) : null}
          <Text
            style={[
              styles.label,
              isPrimary ? styles.labelLarge : styles.labelSmall,
              { color: labelColor },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.controlHeightCompact,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  primary: {
    minHeight: layout.controlHeight,
    backgroundColor: colors.ink,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  tonal: {
    backgroundColor: colors.surfaceAlt,
  },
  quiet: {
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.md,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  primaryDisabled: {
    backgroundColor: colors.disabledFill,
  },
  tonalDisabled: {
    backgroundColor: colors.surfaceSunken,
  },
  secondaryDisabled: {
    backgroundColor: colors.surface,
    borderColor: colors.hairline,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  label: {
    fontWeight: '700',
    includeFontPadding: false,
  },
  labelLarge: {
    fontSize: typeScale.button,
    lineHeight: leading.button,
    letterSpacing: -0.2,
  },
  labelSmall: {
    fontSize: typeScale.buttonSmall,
    lineHeight: leading.buttonSmall,
    letterSpacing: -0.1,
  },
});

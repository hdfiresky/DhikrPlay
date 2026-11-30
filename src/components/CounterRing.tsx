import { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import type { SessionStatus } from '../lib/nativePlayback';
import {
  colors,
  elevation,
  leading,
  radius,
  spacing,
  typeScale,
} from '../theme/theme';
import { useReduceMotion } from './useReduceMotion';

type Props = {
  count: number;
  target: number | null;
  status: SessionStatus;
  hint: string;
  /** Screen-level geometry (the session screen lets the panel fill the body). */
  style?: StyleProp<ViewStyle>;
};

/**
 * The numeral is the loudest element on the screen and is anchored to the
 * card's left edge, so its left edge never moves as digits are added. Its size
 * steps down with the digit count and `adjustsFontSizeToFit` protects very long
 * no-limit counts while the nominal size never drops below 112 sp.
 */
function numeralSize(count: number): number {
  const digits = String(Math.max(0, Math.trunc(count))).length;
  if (digits <= 3) return typeScale.count;
  return typeScale.countFour;
}

export function CounterRing({ count, target, status, hint, style }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const mounted = useRef(false);
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (reduceMotion) {
      scale.setValue(1);
      return;
    }
    scale.stopAnimation();
    scale.setValue(0.94);
    Animated.spring(scale, {
      toValue: 1,
      friction: 7,
      tension: 140,
      useNativeDriver: true,
    }).start();
  }, [count, reduceMotion, scale]);

  const unlimited = target == null;
  const progress = target && target > 0 ? Math.min(1, count / target) : 0;
  const fontSize = numeralSize(count);
  const lineHeight = Math.round(fontSize * 1.04);
  const letterSpacing = Math.round(fontSize * -0.04);
  const fillWidth = `${Math.round(progress * 100)}%` as DimensionValue;
  const live = status === 'playing' || status === 'completed';

  return (
    <View
      style={[styles.panel, style]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={
        target
          ? `${count} of ${target} repetitions, ${hint}`
          : `${count} repetitions, no limit, ${hint}`
      }
    >
      <Animated.Text
        allowFontScaling={false}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          styles.count,
          { fontSize, lineHeight, letterSpacing },
          { transform: [{ scale }] },
        ]}
      >
        {count}
      </Animated.Text>

      <View style={styles.statusRow}>
        <View style={[styles.dot, live && styles.dotOn]} />
        <Text style={styles.status} numberOfLines={1}>
          {unlimited ? 'No limit' : `of ${target}`} · {hint}
        </Text>
      </View>

      {unlimited ? null : (
        <View
          style={styles.track}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View style={[styles.fill, { width: fillWidth }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: '100%',
    alignItems: 'flex-start',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.lg,
    ...elevation.card,
  },
  count: {
    width: '100%',
    color: colors.ink,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
    textAlign: 'left',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  dot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    backgroundColor: 'transparent',
  },
  dotOn: {
    borderColor: colors.ink,
    backgroundColor: colors.ink,
  },
  status: {
    flexShrink: 1,
    fontSize: typeScale.body,
    lineHeight: leading.body,
    fontWeight: '600',
    color: colors.inkMuted,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  track: {
    width: '100%',
    height: 8,
    marginTop: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
});

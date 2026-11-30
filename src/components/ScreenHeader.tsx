import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, layout, leading, spacing, typeScale } from '../theme/theme';

type Props = {
  title: string;
  /** Optional trailing control (for example the Record screen's Close). */
  action?: ReactNode;
};

/**
 * The one header used by Dhikr, Library and Record. Same height, same title
 * style and the same baseline on every screen; the horizontal page padding is
 * applied by the screen, not here.
 */
export function ScreenHeader({ title, action }: Props) {
  return (
    <View style={styles.row}>
      <Text
        style={styles.title}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: layout.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    flexShrink: 1,
    fontSize: typeScale.title,
    lineHeight: leading.title,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: colors.ink,
    includeFontPadding: false,
  },
  action: {
    flexShrink: 0,
  },
});

import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  colors,
  elevation,
  layout,
  leading,
  spacing,
  typeScale,
} from '../theme/theme';

export type TabKey = 'dhikr' | 'flows' | 'library';

const TABS: Array<{
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: '/' | '/flows' | '/library';
}> = [
  { key: 'dhikr', label: 'Dhikr', icon: 'repeat', route: '/' },
  { key: 'flows', label: 'Flows', icon: 'layers', route: '/flows' },
  { key: 'library', label: 'Library', icon: 'albums', route: '/library' },
];

/**
 * Floating chrome, inset by the page padding so its edges line up with the
 * content above it. Bar radius (24) minus bar padding and hairline (9) equals
 * the pill radius (15), and 56 dp of item plus 2×8 padding plus 2×1 hairline is
 * exactly the 74 dp bar height — the active pill sits concentric inside.
 */
export function TabBar({ current }: { current: TabKey }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.bar, { bottom: insets.bottom + layout.tabBarGap }]}
      pointerEvents="box-none"
    >
      {TABS.map((tab) => {
        const selected = tab.key === current;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              router.replace(tab.route);
            }}
            style={({ pressed }) => [
              styles.item,
              selected && styles.itemSelected,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.icon}>
              <Ionicons
                name={tab.icon}
                size={21}
                color={selected ? colors.ink : colors.inkMuted}
              />
            </View>
            <Text
              style={[styles.label, selected && styles.labelSelected]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: layout.tabBarInset,
    right: layout.tabBarInset,
    height: layout.tabBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.xs,
    gap: spacing.xxs,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    ...elevation.floating,
    zIndex: 20,
  },
  item: {
    flex: 1,
    height: layout.minTouch,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
  },
  itemSelected: {
    backgroundColor: colors.surfaceSunken,
  },
  icon: {
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: typeScale.tab,
    lineHeight: leading.tab,
    fontWeight: '600',
    letterSpacing: -0.1,
    color: colors.inkMuted,
    includeFontPadding: false,
  },
  labelSelected: {
    fontWeight: '700',
    color: colors.ink,
  },
  pressed: {
    opacity: 0.85,
  },
});

import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TabBar } from '../components/TabBar';
import { useDhikrStore } from '../store/useDhikrStore';
import { colors } from '../theme/theme';

export default function RootLayout() {
  const init = useDhikrStore((state) => state.init);
  const pathname = usePathname();

  useEffect(() => {
    init().catch(() => undefined);
  }, [init]);

  const showTabs = pathname === '/' || pathname === '/library';

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={styles.root}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
            animation: 'fade',
          }}
        />
        {showTabs ? (
          <TabBar current={pathname === '/library' ? 'library' : 'dhikr'} />
        ) : null}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});

import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { ProviderTabBar } from '../../components/provider-tab-bar';
import { useTheme } from '../../lib/theme-context';

export default function ProviderLayout() {
  const { palette } = useTheme();
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: palette.bg } }}
      tabBar={(props) => <ProviderTabBar {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="orders" options={{ title: 'Jobs' }} />
      <Tabs.Screen name="settings" options={{ title: 'Shop' }} />
    </Tabs>
  );
}

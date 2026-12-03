import { Stack } from 'expo-router';
import React from 'react';
import { useTheme } from '../../lib/theme-context';

export default function AuthLayout() {
  const { palette } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.bg },
      }}
    />
  );
}

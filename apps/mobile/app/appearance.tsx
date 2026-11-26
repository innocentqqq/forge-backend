import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { AppHeader, Badge, ModeBadge, Screen, SpecLabel } from '../components/ui';
import { Icon, icons, type IconName } from '../components/icons';
import { fonts } from '../lib/fonts';
import { useTheme, type ThemeMode } from '../lib/theme-context';
import { colors, radius } from '../lib/theme';
import { StyleSheet as ThemedStyleSheet } from '../lib/themed-style-sheet';

const OPTIONS: {
  value: ThemeMode;
  title: string;
  detail: string;
  icon: IconName;
}[] = [
  {
    value: 'light',
    title: 'Light',
    detail: 'Bright surfaces and dark text',
    icon: icons.sunny,
  },
  {
    value: 'dark',
    title: 'Dark',
    detail: 'Graphite surfaces and light text',
    icon: icons.moon,
  },
  {
    value: 'system',
    title: 'System default',
    detail: 'Follow your device appearance',
    icon: icons.device,
  },
];

export default function AppearanceScreen() {
  const { mode, setMode } = useTheme();

  return (
    <Screen>
      <AppHeader back section="profile" />
      <View style={styles.content}>
        <View style={styles.modeRow}>
          <ModeBadge mode="customer" />
        </View>

        <View style={styles.intro}>
          <SpecLabel>SETTINGS</SpecLabel>
          <Text style={styles.title}>Appearance</Text>
          <Text style={styles.subtitle}>
            Choose how Forge looks on this device. Your choice is saved automatically.
          </Text>
        </View>

        {OPTIONS.map((option) => {
          const selected = mode === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.title}
              accessibilityHint={option.detail}
              accessibilityState={{ selected }}
              onPress={() => void setMode(option.value)}
              style={({ pressed }) => [
                styles.option,
                selected && styles.optionSelected,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.iconWell, selected && styles.iconWellSelected]}>
                <Icon
                  name={option.icon}
                  size={20}
                  color={selected ? colors.onAccent : colors.accent}
                />
              </View>
              <View style={styles.optionCopy}>
                <Text style={[styles.optionTitle, selected && styles.optionTitleSelected]}>
                  {option.title}
                </Text>
                <Text style={[styles.optionDetail, selected && styles.optionDetailSelected]}>
                  {option.detail}
                </Text>
              </View>
              {selected ? <Badge label="ACTIVE" tone="success" /> : null}
            </Pressable>
          );
        })}

        <Text style={styles.note}>
          System default follows the device setting and updates automatically when it changes.
        </Text>
      </View>
    </Screen>
  );
}

const styles = ThemedStyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
  modeRow: { alignItems: 'flex-end' },
  intro: { gap: 6 },
  title: { fontFamily: fonts.displayBold, fontSize: 27, lineHeight: 33, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.muted },
  pressed: { opacity: 0.85 },
  option: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  iconWell: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWellSelected: { backgroundColor: colors.accent },
  optionCopy: { flex: 1, gap: 4 },
  optionTitle: { fontFamily: fonts.display, fontSize: 16, lineHeight: 21, color: colors.text },
  optionTitleSelected: { color: colors.text },
  optionDetail: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: colors.muted },
  optionDetailSelected: { color: colors.text },
  note: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted },
});

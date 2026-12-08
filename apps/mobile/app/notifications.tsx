import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import {
  AppHeader,
  Banner,
  Caption,
  Card,
  CardTitle,
  Chip,
  Divider,
  Screen,
  SectionHero,
  SettingSwitchRow,
  SpecLabel,
} from '../components/ui';
import { icons, type IconName } from '../components/icons';
import { api } from '../lib/api';
import { layout } from '../lib/theme';
import {
  MATERIALS,
  QUALITIES,
  type Material,
  type NotificationSettings,
  type Preferences,
  type Quality,
} from '../lib/types';

const DEFAULT_SETTINGS: NotificationSettings = {
  email: true,
  push: true,
  orderUpdates: true,
  promotions: false,
};

const DEFAULT_PREFERENCES: Preferences = {
  material: 'PLA',
  quality: 'STANDARD',
  color: 'White',
};

const COLOR_OPTIONS = ['White', 'Black', 'Blue', 'Red', 'Green', 'Orange'] as const;

type RowConfig = {
  key: keyof NotificationSettings;
  icon: IconName;
  label: string;
  detail: string;
};

const ORDER_ROWS: RowConfig[] = [
  { key: 'orderUpdates', icon: icons.bell, label: 'Order updates', detail: 'Printing status and pickup alerts' },
  { key: 'email', icon: icons.mail, label: 'Email alerts', detail: 'Replies and order summaries by email' },
];

const OTHER_ROWS: RowConfig[] = [
  { key: 'push', icon: icons.shield, label: 'Push alerts', detail: 'Real-time order and account alerts' },
  { key: 'promotions', icon: icons.tag, label: 'Tips & promotions', detail: 'Offers and printing guides' },
];

function SettingGroup({ rows, settings, onToggle }: {
  rows: RowConfig[];
  settings: NotificationSettings;
  onToggle: (key: keyof NotificationSettings, value: boolean) => void;
}) {
  return (
    <Card>
      {rows.map((row, index) => (
        <React.Fragment key={row.key}>
          {index > 0 ? <Divider /> : null}
          <SettingSwitchRow
            icon={row.icon}
            title={row.label}
            detail={row.detail}
            value={settings[row.key]}
            onValueChange={(value) => onToggle(row.key, value)}
          />
        </React.Fragment>
      ))}
    </Card>
  );
}

export default function NotificationsScreen() {
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_SETTINGS);
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getProfile()
      .then((profile) => {
        setSettings(profile.notifications);
        setPreferences({
          material: profile.preferences.material,
          quality: profile.preferences.quality,
          color: profile.preferences.color ?? 'White',
        });
      })
      .catch(() => undefined);
  }, []);

  const toggle = (key: keyof NotificationSettings, value: boolean) => {
    const previous = settings;
    const next = { ...settings, [key]: value };
    setSettings(next);
    setError('');
    api.updateProfile({ notifications: next }).catch((err) => {
      setSettings(previous);
      setError(err instanceof Error ? err.message : 'Could not save your preferences');
    });
  };

  const updatePref = (patch: Partial<Preferences>) => {
    const previous = preferences;
    const next = { ...preferences, ...patch };
    setPreferences(next);
    setError('');
    api.updateProfile({ preferences: patch }).catch((err) => {
      setPreferences(previous);
      setError(err instanceof Error ? err.message : 'Could not save default print preferences');
    });
  };

  return (
    <Screen>
      <AppHeader back section="profile" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SectionHero
          section="profile"
          title="Notifications & preferences"
          subtitle="Alerts and default print settings."
        />

        {error ? <Banner message={error} /> : null}

        <SettingGroup rows={ORDER_ROWS} settings={settings} onToggle={toggle} />
        <SettingGroup rows={OTHER_ROWS} settings={settings} onToggle={toggle} />

        <Card style={styles.prefCard}>
          <SpecLabel>DEFAULT PRINT SETTINGS</SpecLabel>
          <CardTitle>Pre-fill new print orders</CardTitle>
          <Caption>Material</Caption>
          <View style={styles.chipRow}>
            {MATERIALS.map((mat: Material) => (
              <Chip
                key={mat}
                label={mat}
                active={preferences.material === mat}
                onPress={() => updatePref({ material: mat })}
              />
            ))}
          </View>
          <Caption>Quality</Caption>
          <View style={styles.chipRow}>
            {QUALITIES.map((qual: Quality) => (
              <Chip
                key={qual}
                label={qual}
                active={preferences.quality === qual}
                onPress={() => updatePref({ quality: qual })}
              />
            ))}
          </View>
          <Caption>Preferred color</Caption>
          <View style={styles.chipRow}>
            {COLOR_OPTIONS.map((colorName) => (
              <Chip
                key={colorName}
                label={colorName}
                active={(preferences.color ?? 'White') === colorName}
                onPress={() => updatePref({ color: colorName })}
              />
            ))}
          </View>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 96, gap: 14 },
  prefCard: { gap: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

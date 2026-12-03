import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import {
  AppHeader,
  Banner,
  Card,
  Divider,
  Screen,
  SectionHero,
  SettingSwitchRow,
} from '../components/ui';
import { icons, type IconName } from '../components/icons';
import { api } from '../lib/api';
import { layout } from '../lib/theme';
import type { NotificationSettings } from '../lib/types';

const DEFAULT_SETTINGS: NotificationSettings = {
  email: true,
  push: true,
  orderUpdates: true,
  promotions: false,
};

type RowConfig = {
  key: keyof NotificationSettings;
  icon: IconName;
  label: string;
  detail: string;
};

const ORDER_ROWS: RowConfig[] = [
  { key: 'orderUpdates', icon: icons.bell, label: 'Order updates', detail: 'Printing status and pickup alerts' },
  { key: 'email', icon: icons.mail, label: 'New messages', detail: 'Replies from printer labs' },
];

const OTHER_ROWS: RowConfig[] = [
  { key: 'promotions', icon: icons.tag, label: 'Tips & promotions', detail: 'Offers and printing guides' },
  { key: 'push', icon: icons.shield, label: 'Account alerts', detail: 'Security and login alerts' },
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
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getProfile()
      .then((profile) => setSettings(profile.notifications))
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

  return (
    <Screen>
      <AppHeader back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SectionHero
          section="profile"
          title="Notifications"
          subtitle="Print updates, nearby makers and units."
        />

        {error ? <Banner message={error} /> : null}

        <SettingGroup rows={ORDER_ROWS} settings={settings} onToggle={toggle} />
        <SettingGroup rows={OTHER_ROWS} settings={settings} onToggle={toggle} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 96, gap: 14 },
});

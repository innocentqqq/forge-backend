import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import {
  AppHeader,
  Banner,
  Button,
  Card,
  CardTitle,
  Caption,
  ForgeAvatar,
  LoadingView,
  Screen,
  SectionHero,
  TextField,
} from '../components/ui';
import { icons } from '../components/icons';
import { emailDisplayName } from '../lib/account';
import { api } from '../lib/api';
import { layout } from '../lib/theme';
import type { Profile } from '../lib/types';

export default function EditProfileScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .getProfile()
      .then((result) => {
        setProfile(result);
        setName(result.fullName ?? '');
        setPhone(result.phone ?? '');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load profile'))
      .finally(() => setLoading(false));
  }, []);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await api.updateProfile({
        fullName: name.trim() || null,
        phone: phone.trim() || null,
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <AppHeader back />
        <LoadingView label="Loading profile…" />
      </Screen>
    );
  }

  const displayName = name.trim() || profile?.fullName?.trim() || 'Forge Maker';
  const accountLabel = emailDisplayName(profile?.email);
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <Screen>
      <AppHeader back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SectionHero
          section="profile"
          title="Edit profile"
          subtitle="Update the details customers see on your orders."
        />

        <View style={styles.account}>
          <ForgeAvatar initials={initials} />
          <View style={styles.accountCopy}>
            <CardTitle>{displayName}</CardTitle>
            <Caption>{accountLabel}</Caption>
          </View>
        </View>

        <Card>
          <TextField
            label="Full name"
            icon={icons.user}
            value={name}
            onChangeText={setName}
            placeholder="Jamie Doe"
            autoComplete="name"
          />
          <TextField
            label="Account"
            icon={icons.mail}
            value={accountLabel}
            editable={false}
            placeholder="Google account"
          />
          <TextField
            label="Phone number"
            hint="Shared with the provider after you place an order."
            icon={icons.phone}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder="+66 81 234 5678"
          />
        </Card>

        {error ? <Banner message={error} /> : null}

        <Button title="Save changes" onPress={() => void save()} loading={saving} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 96, gap: 14 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  accountCopy: { flex: 1, gap: 2 },
});

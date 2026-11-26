import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { AppHeader, Banner, Button, LoadingView, Screen, TextField } from '../components/ui';
import { icons } from '../components/icons';
import { emailDisplayName } from '../lib/account';
import { api } from '../lib/api';
import { fonts } from '../lib/fonts';
import { colors, radius } from '../lib/theme';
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
        <Text style={styles.title}>Edit profile</Text>

        <View style={styles.account}>
          <View style={styles.avatar}>
            <Text style={styles.initials}>{initials}</Text>
          </View>
          <View style={styles.accountCopy}>
            <Text style={styles.name}>{displayName}</Text>
            <Text style={styles.email}>{accountLabel}</Text>
          </View>
        </View>

        <View style={styles.card}>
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
        </View>

        {error ? <Banner message={error} /> : null}

        <Button title="Save changes" onPress={() => void save()} loading={saving} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 32, gap: 16 },
  title: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 29, color: colors.text },

  account: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontFamily: fonts.extrabold, fontSize: 20, lineHeight: 24.2, color: colors.text },
  accountCopy: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 19.4, color: colors.text },
  email: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 15.7, color: colors.muted },

  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 14,
    gap: 10,
  },
});

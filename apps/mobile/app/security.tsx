import React, { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { icons } from '../components/icons';
import {
  AppHeader,
  Badge,
  Banner,
  Button,
  Card,
  Caption,
  MonoText,
  Screen,
  SectionHero,
  SectionTitle,
  SettingRow,
  TextField,
} from '../components/ui';
import { useAuth } from '../lib/auth';
import { layout } from '../lib/theme';

const PASSWORD_PATTERN = /^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

function sessionDate(value?: string | null): string {
  if (!value) return 'This device';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'This device'
    : `This device · last sign-in ${date.toLocaleDateString()}`;
}

export default function SecurityScreen() {
  const {
    user,
    updatePassword,
    requestPasswordReset,
    resendConfirmation,
    signOut,
  } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState<'reset' | 'verify' | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const email = user?.email ?? '';
  const verified = Boolean(user?.email_confirmed_at);

  const changePassword = async () => {
    setError('');
    setNotice('');
    if (!PASSWORD_PATTERN.test(password)) {
      setError('Use at least 8 characters with a number and a symbol.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await updatePassword(password);
      setPassword('');
      setConfirm('');
      setNotice('Password updated. You are still signed in on this device.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your password');
    } finally {
      setSaving(false);
    }
  };

  const sendReset = async () => {
    if (!email) return;
    setError('');
    setNotice('');
    setSending('reset');
    try {
      await requestPasswordReset(email);
      setNotice(`Password reset link sent to ${email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset link');
    } finally {
      setSending(null);
    }
  };

  const resendVerification = async () => {
    if (!email) return;
    setError('');
    setNotice('');
    setSending('verify');
    try {
      await resendConfirmation(email);
      setNotice(`Verification email sent to ${email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the verification email');
    } finally {
      setSending(null);
    }
  };

  const confirmSignOut = () => {
    Alert.alert('Log out?', 'You will need to sign in again to place or manage orders.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: () => {
          setSigningOut(true);
          void signOut().catch((err: unknown) => {
            setError(err instanceof Error ? err.message : 'Could not log out');
            setSigningOut(false);
          });
        },
      },
    ]);
  };

  return (
    <Screen>
      <AppHeader back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SectionHero
          section="profile"
          title="Security"
          subtitle="Manage your password, email verification, and active sign-in."
        />

        {error ? <Banner message={error} /> : null}
        {notice ? <Banner tone="success" message={notice} /> : null}

        <SectionTitle>Change password</SectionTitle>
        <Card>
          <TextField
            label="New password"
            icon={icons.lock}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            placeholder="At least 8 characters"
          />
          <TextField
            label="Confirm new password"
            icon={icons.lock}
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoCapitalize="none"
            placeholder="Re-enter your password"
          />
          <Caption>Use 8+ characters with a number and a symbol.</Caption>
          <Button
            title="Update password"
            onPress={() => void changePassword()}
            loading={saving}
            disabled={!password || !confirm}
          />
        </Card>

        <SectionTitle>Account recovery</SectionTitle>
        <Card>
          <Caption>Account email</Caption>
          <MonoText>{email || 'No email on this account'}</MonoText>
          <Badge
            label={verified ? 'Email verified' : 'Email not verified yet'}
            tone={verified ? 'success' : 'danger'}
          />
          <Button
            title="Email me a reset link"
            variant="secondary"
            onPress={() => void sendReset()}
            loading={sending === 'reset'}
            disabled={!email}
          />
          {!verified ? (
            <Button
              title="Resend verification email"
              variant="secondary"
              onPress={() => void resendVerification()}
              loading={sending === 'verify'}
              disabled={!email}
            />
          ) : null}
        </Card>

        <SectionTitle>Active sign-in</SectionTitle>
        <Card>
          <SettingRow
            icon={icons.shield}
            title="This device"
            detail={sessionDate(user?.last_sign_in_at)}
          />
          <SettingRow
            icon={icons.logout}
            title="Log out"
            detail="End the session on this device"
            danger
            onPress={confirmSignOut}
          />
        </Card>
        {signingOut ? <Caption>Signing out…</Caption> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 96, gap: 14 },
});

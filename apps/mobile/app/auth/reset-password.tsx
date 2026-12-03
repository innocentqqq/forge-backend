import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import {
  AppHeader,
  Banner,
  Button,
  Caption,
  HeroTitle,
  LinkText,
  Panel,
  Screen,
  Subtitle,
  TextField,
} from '../../components/ui';
import { icons } from '../../components/icons';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { fonts } from '../../lib/fonts';
import { colors, touchTarget } from '../../lib/theme';

export default function ResetPasswordScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { updatePassword } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!code) return;
    void supabase.auth.exchangeCodeForSession(code).then(({ error: exchangeError }) => {
      if (exchangeError) setError(exchangeError.message);
    });
  }, [code]);

  const submit = async () => {
    setError(null);
    if (!/^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password)) return setError('Use at least 8 characters with a number and a symbol.');
    if (password !== confirm) return setError('Passwords do not match.');
    setLoading(true);
    try { await updatePassword(password); router.replace('/sign-in'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not reset password'); }
    finally { setLoading(false); }
  };

  return (
    <Screen>
      <AppHeader />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.intro}>
            <HeroTitle>Reset password</HeroTitle>
            <Subtitle>Create a new password for your account.</Subtitle>
          </View>

          <Panel>
            {error ? <Banner message={error} /> : null}
            <TextField
              label="New password"
              icon={icons.lock}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Create a new password"
            />
            <TextField
              label="Confirm password"
              icon={icons.lock}
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              placeholder="Re-enter your password"
            />
            <Caption>Use 8+ characters with a number and a symbol.</Caption>
            <Button title="Reset password" onPress={submit} loading={loading} />
          </Panel>

          <View style={styles.footer}>
            <Text style={styles.footerPrompt}>Remembered it?</Text>
            <LinkText accessibilityLabel="Log in" onPress={() => router.push('/sign-in')}>
              Log in
            </LinkText>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24, gap: 14, flexGrow: 1 },
  intro: { gap: 4 },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, minHeight: touchTarget },
  footerPrompt: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
});

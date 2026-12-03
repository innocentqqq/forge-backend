import { useRouter } from 'expo-router';
import React, { useState } from 'react';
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
  HeroTitle,
  LinkText,
  Panel,
  Screen,
  Subtitle,
  TextField,
} from '../../components/ui';
import { icons } from '../../components/icons';
import { useAuth } from '../../lib/auth';
import { fonts } from '../../lib/fonts';
import { colors, touchTarget } from '../../lib/theme';

export default function ForgotPasswordScreen() {
  const { requestPasswordReset } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    setLoading(true);
    try {
      await requestPasswordReset(email);
      router.replace({ pathname: '/check-your-email' as never, params: { email, kind: 'reset' } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset link');
    } finally {
      setLoading(false);
    }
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
            <HeroTitle>Forgot password?</HeroTitle>
            <Subtitle>Enter your student email and we&apos;ll send you a reset link.</Subtitle>
          </View>

          <Panel>
            {error ? <Banner message={error} /> : null}
            <TextField
              label="Email"
              icon={icons.mail}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
            />
            <Button title="Send reset link" onPress={submit} loading={loading} disabled={!email} />
          </Panel>

          <View style={styles.footer}>
            <Text style={styles.footerPrompt}>Already have an account?</Text>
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

import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import type { OAuthProvider } from '../../components/auth';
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
import { Icon, icons } from '../../components/icons';
import { useAuth } from '../../lib/auth';
import { fonts } from '../../lib/fonts';
import { colors, radius, touchTarget } from '../../lib/theme';

/** Google's brand blue is the one non-palette colour allowed on auth screens. */
const GOOGLE_BLUE = '#4285F4';

export default function SignInScreen() {
  const { signIn, signInWithOAuth } = useAuth();
  const router = useRouter();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(
    reason === 'no-account'
      ? 'No account found for that provider. Create one to sign in.'
      : null,
  );
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);

  const oauth = async (provider: OAuthProvider) => {
    setError(null);
    setOauthLoading(provider);
    try {
      await signInWithOAuth(provider, 'signin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not continue with that provider');
    } finally {
      setOauthLoading(null);
    }
  };

  const submit = async () => {
    setError(null);
    setLoading(true);
    try {
      await signIn(email, password);
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in');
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
            <HeroTitle>Welcome back.</HeroTitle>
            <Subtitle>Sign in to continue creating.</Subtitle>
          </View>

          <Panel>
            {error ? <Banner message={error} /> : null}
            <View style={styles.social}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                accessibilityState={{ disabled: Boolean(oauthLoading), busy: oauthLoading === 'google' }}
                disabled={Boolean(oauthLoading)}
                onPress={() => void oauth('google')}
                style={({ pressed }) => [
                  styles.socialButton,
                  pressed && !oauthLoading && styles.pressed,
                  oauthLoading && oauthLoading !== 'google' && styles.socialMuted,
                ]}
              >
                {oauthLoading === 'google' ? (
                  <ActivityIndicator color={colors.link} />
                ) : (
                  <>
                    <Icon name={icons.google} size={20} color={GOOGLE_BLUE} />
                    <Text style={styles.socialLabel}>Continue with Google</Text>
                  </>
                )}
              </Pressable>
              <View style={styles.orRow}>
                <View style={styles.orLine} />
                <Caption>or</Caption>
                <View style={styles.orLine} />
              </View>
            </View>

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
            <TextField
              label="Password"
              icon={icons.lock}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Enter your password"
              autoComplete="password"
            />

            <View style={styles.options}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel="Remember me"
                accessibilityState={{ checked: remember }}
                onPress={() => setRemember(!remember)}
                style={styles.remember}
              >
                <View style={[styles.checkbox, remember && styles.checkboxOn]}>
                  {remember ? <Icon name={icons.check} size={12} color={colors.onAccent} /> : null}
                </View>
                <Caption>Remember me</Caption>
              </Pressable>
              <LinkText
                accessibilityLabel="Forgot password?"
                onPress={() => router.push('/forgot-password')}
              >
                Forgot password?
              </LinkText>
            </View>

            <Button title="Log in" onPress={submit} loading={loading} disabled={!email || !password} />
          </Panel>

          <View style={styles.footer}>
            <Text style={styles.footerPrompt}>New to Forge?</Text>
            <LinkText accessibilityLabel="Sign up" onPress={() => router.push('/sign-up')}>
              Sign up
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
  social: { gap: 10 },
  socialButton: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  socialLabel: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
  socialMuted: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  orLine: { flex: 1, height: 1, backgroundColor: colors.border },
  options: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  remember: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: touchTarget },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: radius.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, minHeight: touchTarget },
  footerPrompt: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
});

import { useRouter } from 'expo-router';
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

export default function SignUpScreen() {
  const { signUp, signInWithOAuth } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);

  const oauth = async (provider: OAuthProvider) => {
    setError(null);
    setOauthLoading(provider);
    try {
      await signInWithOAuth(provider, 'signup');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not continue with that provider');
    } finally {
      setOauthLoading(null);
    }
  };

  const submit = async () => {
    setError(null);
    if (!/^(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password)) {
      setError('Use at least 8 characters with a number and a symbol.');
      return;
    }
    setLoading(true);
    try {
      const { needsConfirmation } = await signUp(email, password, fullName);
      if (needsConfirmation) router.replace({ pathname: '/check-your-email', params: { email, kind: 'signup' } });
      else router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account');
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
            <HeroTitle>Create your account.</HeroTitle>
            <Subtitle>Full name · email address · password · Google sign-in.</Subtitle>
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

            <TextField label="Full name" icon={icons.user} value={fullName} onChangeText={setFullName} placeholder="Your name" autoComplete="name" />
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
              placeholder="Create a secure password"
            />
            <Caption>Use 8+ characters with a number and a symbol.</Caption>
            <Button title="Create account" onPress={submit} loading={loading} disabled={!fullName || !email || !password} />
          </Panel>

          <View style={styles.footer}>
            <Text style={styles.footerPrompt}>Already have an account?</Text>
            <LinkText accessibilityLabel="Log in" onPress={() => router.push('/sign-in')}>
              Log in
            </LinkText>
          </View>
          <View style={styles.termsRow}>
            <Caption style={styles.terms}>By creating an account, you agree to Forge’s </Caption>
            <LinkText
              accessibilityLabel="Terms of Service"
              onPress={() => router.push({ pathname: '/legal', params: { doc: 'terms' } } as never)}
            >
              Terms of Service
            </LinkText>
            <Caption style={styles.terms}> and </Caption>
            <LinkText
              accessibilityLabel="Privacy Policy"
              onPress={() => router.push({ pathname: '/legal', params: { doc: 'privacy' } } as never)}
            >
              Privacy Policy
            </LinkText>
            <Caption style={styles.terms}>.</Caption>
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
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, minHeight: touchTarget },
  footerPrompt: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
  termsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
  },
  terms: { textAlign: 'center' },
});

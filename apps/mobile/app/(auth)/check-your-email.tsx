import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import {
  AppHeader,
  Banner,
  Button,
  Caption,
  LinkText,
  PageTitle,
  Panel,
  Screen,
  Subtitle,
} from '../../components/ui';
import { Icon, icons } from '../../components/icons';
import { useAuth } from '../../lib/auth';
import { fonts } from '../../lib/fonts';
import { colors, radius, touchTarget } from '../../lib/theme';

export default function CheckYourEmailScreen() {
  const { email = '', kind = 'reset' } = useLocalSearchParams<{ email?: string; kind?: string }>();
  const { requestPasswordReset, resendConfirmation } = useAuth();
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const resend = async () => {
    setLoading(true); setNotice(null); setError(null);
    try {
      if (kind === 'signup') await resendConfirmation(email);
      else await requestPasswordReset(email);
      setNotice('A new email was sent. Use the newest link.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send the email'); }
    finally { setLoading(false); }
  };

  return (
    <Screen>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.mark}>
          <Icon name={icons.mail} size={28} color={colors.accent} />
        </View>

        <View style={styles.copy}>
          <PageTitle>Check your email</PageTitle>
          <Subtitle style={styles.description}>
            {kind === 'signup'
              ? `We sent a confirmation link to ${email}. Open it to verify your account.`
              : `We sent a reset link to ${email}. It expires in 30 minutes.`}
          </Subtitle>
        </View>

        <Panel style={styles.panel}>
          {error ? <Banner message={error} /> : null}
          {notice ? <Banner message={notice} tone="success" /> : null}
          <Button title="Open email app" onPress={() => void Linking.openURL('mailto:')} />
          <View style={styles.resend}>
            <Caption>Didn’t get it?</Caption>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Resend email"
              accessibilityState={{ disabled: loading, busy: loading }}
              onPress={() => void resend()}
              disabled={loading}
              style={styles.linkTarget}
            >
              <Text style={styles.link}>{loading ? 'Sending…' : 'Resend'}</Text>
            </Pressable>
          </View>
        </Panel>

        <LinkText
          accessibilityLabel="Back to log in"
          onPress={() => router.replace('/sign-in')}
        >
          Back to log in
        </LinkText>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
  },
  mark: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { gap: 6, alignItems: 'center' },
  description: { textAlign: 'center' },
  panel: { alignSelf: 'stretch' },
  resend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  link: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.link },
  linkTarget: { minHeight: touchTarget, justifyContent: 'center' },
});

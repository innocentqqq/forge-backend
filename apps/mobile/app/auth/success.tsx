import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { StyleSheet } from '../../lib/themed-style-sheet';
import { Icon, icons } from '../../components/icons';
import { Button, Caption, HeroTitle, Screen, Subtitle } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { colors, radius } from '../../lib/theme';

export default function SignUpSuccessScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { method } = useLocalSearchParams<{ method?: string }>();
  const emailConfirmed = method === 'email';

  return (
    <Screen>
      <View style={styles.content}>
        <View style={styles.mark}>
          <Icon name={icons.check} size={44} color={colors.success} />
        </View>

        <View style={styles.copy}>
          <HeroTitle>{emailConfirmed ? 'Email confirmed' : 'Sign up successful'}</HeroTitle>
          <Subtitle style={styles.center}>
            {emailConfirmed
              ? 'Your email is confirmed and your Forge account is ready.'
              : user?.email
                ? `${user.email} is connected and your Forge account is ready.`
                : 'Your Forge account is ready.'}
          </Subtitle>
          <Caption style={styles.center}>Upload a model, pick a nearby printer, and track every print.</Caption>
        </View>

        <Button title="Start printing" onPress={() => router.replace('/')} style={styles.action} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24, justifyContent: 'center', gap: 24 },
  mark: {
    alignSelf: 'center',
    width: 88,
    height: 88,
    borderRadius: radius.pill,
    backgroundColor: colors.successSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { gap: 10, alignItems: 'center' },
  center: { textAlign: 'center' },
  action: { alignSelf: 'stretch' },
});

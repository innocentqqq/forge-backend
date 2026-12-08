import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { Button, Caption, HeroTitle, MonoText, Screen, Subtitle } from '../components/ui';
import { Icon, icons } from '../components/icons';
import { fonts } from '../lib/fonts';
import { colors, radius, spacing, touchTarget } from '../lib/theme';

export const ONBOARDING_SEEN_KEY = 'forge.onboarding-seen.v1';

const SLIDES = [
  {
    step: '01 / 03',
    title: '3D Printing,\nWithin Reach.',
    body: 'Find a nearby printer, upload a model, and get it made without owning a machine.',
    icon: icons.home,
  },
  {
    step: '02 / 03',
    title: 'Your Ideas.\nMade Real.',
    body: 'Compare local makers by price, distance, and availability before you order.',
    icon: icons.cube,
  },
  {
    step: '03 / 03',
    title: 'Make More\nWith Less.',
    body: 'Connect idle machines with real local maker projects.',
    icon: icons.box,
  },
] as const;

export default function OnboardingScreen() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const last = index === SLIDES.length - 1;

  const finish = (target: '/sign-in' | '/sign-up') => {
    void AsyncStorage.setItem(ONBOARDING_SEEN_KEY, '1').catch(() => undefined);
    router.replace(target);
  };

  const next = () => {
    if (last) finish('/sign-in');
    else setIndex((current) => current + 1);
  };

  return (
    <Screen>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Skip onboarding"
          onPress={() => finish('/sign-in')}
          hitSlop={spacing.sm}
        >
          <Caption>Skip</Caption>
        </Pressable>
      </View>

      <View style={styles.art}>
        <View style={styles.artRing} />
        <View style={styles.artCard}>
          <Icon name={slide.icon} size={56} color={colors.accent} />
        </View>
        <MonoText style={styles.step}>{slide.step}</MonoText>
      </View>

      <View style={styles.copy}>
        <HeroTitle>{slide.title}</HeroTitle>
        <Subtitle>{slide.body}</Subtitle>
      </View>

      <View style={styles.dots} accessibilityRole="tablist" accessibilityLabel="Onboarding pages">
        {SLIDES.map((item, dotIndex) => (
          <Pressable
            key={item.step}
            accessibilityRole="tab"
            accessibilityLabel={`Page ${dotIndex + 1}`}
            accessibilityState={{ selected: dotIndex === index }}
            onPress={() => setIndex(dotIndex)}
            style={styles.dotTarget}
          >
            <View style={[styles.dot, dotIndex === index && styles.dotActive]} />
          </Pressable>
        ))}
      </View>

      <View style={styles.actions}>
        <Button title={last ? 'Get Started' : 'Next'} onPress={next} />
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Create an account"
          onPress={() => finish('/sign-up')}
          hitSlop={spacing.sm}
          style={styles.createTarget}
        >
          <Text style={styles.create}>Create account</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 16, paddingTop: 16 },
  art: { flex: 1, minHeight: 280, alignItems: 'center', justifyContent: 'center', gap: 16 },
  artRing: { position: 'absolute', width: 220, height: 220, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  artCard: {
    width: 140,
    height: 140,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  step: { fontSize: 11, lineHeight: 15, letterSpacing: 1, color: colors.accent },
  copy: { paddingHorizontal: 24, gap: 10 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 10 },
  dotTarget: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: radius.pill, backgroundColor: colors.border },
  dotActive: { width: 20, backgroundColor: colors.accent },
  actions: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  createTarget: { minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' },
  create: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.link },
});

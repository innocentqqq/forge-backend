import React, { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import {
  AppHeader,
  Button,
  Card,
  CardTitle,
  Caption,
  Screen,
  SectionHero,
} from '../components/ui';
import { Icon, icons } from '../components/icons';
import { colors, layout } from '../lib/theme';
import { useReducedMotion } from '../lib/use-reduced-motion';

const FAQS = [
  {
    question: 'How do I upload a file?',
    answer:
      'From Home, tap Upload Your 3D Design and pick an STL, 3MF, or OBJ file. Forge checks the model and takes you straight to print settings.',
  },
  {
    question: 'Which materials can I print?',
    answer:
      'PLA, ABS, PETG, and TPU. Each material has its own price per cm³, and every printer lists the options it supports.',
  },
  {
    question: 'How long does printing take?',
    answer:
      'Most prints finish within a few hours to a day. Each printer shows an estimate, and Order Tracking shows live progress once printing starts.',
  },
  {
    question: 'Where do I pick up my order?',
    answer:
      'Open the order and tap Get Directions. The pickup address and printer contact details are shown on the tracking screen.',
  },
];

export default function HelpScreen() {
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState<number | null>(null);

  return (
    <Screen>
      <AppHeader back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SectionHero
          section="profile"
          title="Help & FAQ"
          subtitle="Uploads, materials, printing time, and pickup."
        />

        {FAQS.map((item, index) => {
          const expanded = open === index;
          return (
            <Card
              key={item.question}
              onPress={() => setOpen(expanded ? null : index)}
              accessibilityLabel={item.question}
              accessibilityState={{ expanded }}
            >
              <View style={styles.questionRow}>
                <View style={styles.questionCopy}>
                  <CardTitle>{item.question}</CardTitle>
                </View>
                <View
                  style={reduceMotion ? undefined : { transform: [{ rotate: expanded ? '90deg' : '0deg' }] }}
                >
                  <Icon name={icons.chevronRight} size={16} color={colors.muted} />
                </View>
              </View>
              {expanded ? <Caption>{item.answer}</Caption> : null}
            </Card>
          );
        })}

        <Card>
          <CardTitle>Still need help?</CardTitle>
          <Caption>Our support team usually replies within a day.</Caption>
          <Button
            title="Contact support"
            onPress={() => void Linking.openURL('mailto:support@forge.app?subject=Forge%20support')}
          />
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 96, gap: 14 },
  questionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  questionCopy: { flex: 1 },
});

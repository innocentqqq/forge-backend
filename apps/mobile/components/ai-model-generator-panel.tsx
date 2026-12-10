import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { Icon, icons } from './icons';
import { ModelViewer } from './ModelViewer';
import {
  Badge,
  Banner,
  Button,
  Caption,
  Card,
  Chip,
  MonoText,
  Row,
  SpecLabel,
  tabularFigures,
} from './ui';
import { api } from '../lib/api';
import { fonts } from '../lib/fonts';
import type {
  AiModelEngine,
  GenerateModelResult,
  ModelMetadata,
} from '../lib/marketplace-types';
import { colors, radius, sectionPalettes } from '../lib/theme';

const palette = sectionPalettes.configure;

const STARTER_PROMPTS = [
  { label: 'Phone stand', prompt: 'Angled desk phone stand with a front lip and sturdy base' },
  { label: 'Hex pen holder', prompt: 'Hexagonal desk pen holder cup with thick printable walls' },
  { label: 'Cable organizer', prompt: '4-slot desk USB cable organizer comb' },
  { label: 'Succulent planter', prompt: 'Modern geometric succulent planter pot' },
  { label: 'Drink coaster', prompt: 'Hexagonal rimmed drink coaster' },
  { label: 'Keychain tag', prompt: 'Compact keychain tag with a reinforced loop' },
  { label: 'Wall hook', prompt: 'Heavy-duty reinforced wall hook bracket' },
  { label: '12-tooth gear', prompt: '12-tooth mechanical spur gear with center bore' },
] as const;

const SIZE_PRESETS = [
  { label: 'Auto', value: undefined },
  { label: '50 mm', value: 50 },
  { label: '90 mm', value: 90 },
  { label: '140 mm', value: 140 },
] as const;

const QUICK_REFINEMENTS = [
  'Make it 25% taller',
  'Make it wider',
  'Scale down 20%',
  'Add a hanging loop',
] as const;

const ENGINE_LABELS: Record<AiModelEngine, string> = {
  gemini: 'Gemini AI',
  groq: 'Groq AI',
  openrouter: 'OpenRouter AI',
  parametric: 'Built-in Designer',
};

interface AgentTurn {
  prompt: string;
  reply: string;
}

export function AiModelGeneratorPanel({
  onSelectModel,
  onModelCreated,
  onViewerInteractionChange,
}: {
  onSelectModel: (model: Pick<ModelMetadata, 'id' | 'fileName'>) => void;
  onModelCreated?: () => void;
  onViewerInteractionChange?: (interacting: boolean) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [targetSizeMm, setTargetSizeMm] = useState<number | undefined>(undefined);
  const [followUp, setFollowUp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<GenerateModelResult | null>(null);
  const [history, setHistory] = useState<AgentTurn[]>([]);

  const runGeneration = async (nextPrompt: string, refineExisting: boolean) => {
    const cleaned = nextPrompt.trim();
    if (cleaned.length < 3) {
      setError('Describe what you want to create (at least 3 characters).');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const response = await api.generateModel({
        prompt: cleaned,
        targetSizeMm,
        previousSpec: refineExisting && result ? result.design : undefined,
      });
      setResult(response);
      setHistory((prev) => [
        ...(refineExisting ? prev : []),
        { prompt: cleaned, reply: response.assistantMessage },
      ]);
      if (refineExisting) {
        setFollowUp('');
      }
      onModelCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate a 3D model.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.intro}>
        <SpecLabel>STEP 01 · AI 3D DESIGNER</SpecLabel>
        <Text style={styles.title}>Describe a 3D model</Text>
        <Text style={styles.subtitle}>
          Tell the AI agent what you want to print. It builds a watertight STL in millimetres and
          lets you refine it before ordering.
        </Text>
      </View>

      <Card style={styles.promptCard}>
        <SpecLabel>STARTER IDEAS</SpecLabel>
        <View style={styles.chipWrap}>
          {STARTER_PROMPTS.map((item) => (
            <Chip
              key={item.label}
              label={item.label}
              active={prompt === item.prompt}
              onPress={() => {
                setPrompt(item.prompt);
                setError('');
              }}
            />
          ))}
        </View>

        <SpecLabel>YOUR PROMPT</SpecLabel>
        <TextInput
          value={prompt}
          onChangeText={(value) => {
            setPrompt(value);
            if (error) setError('');
          }}
          placeholder="e.g. Angled desk phone stand with a charging lip, 80mm wide"
          placeholderTextColor={colors.muted}
          multiline
          numberOfLines={3}
          maxLength={600}
          textAlignVertical="top"
          style={styles.textArea}
          editable={!busy}
        />

        <SpecLabel>TARGET SIZE</SpecLabel>
        <View style={styles.chipWrap}>
          {SIZE_PRESETS.map((preset) => (
            <Chip
              key={preset.label}
              label={preset.label}
              active={targetSizeMm === preset.value}
              onPress={() => setTargetSizeMm(preset.value)}
            />
          ))}
        </View>

        {error ? <Banner message={error} /> : null}

        <Button
          title={busy ? 'Designing 3D model…' : result ? 'Generate new design' : 'Generate 3D model'}
          loading={busy}
          disabled={busy || prompt.trim().length < 3}
          onPress={() => void runGeneration(prompt, false)}
        />
      </Card>

      {result ? (
        <Card style={styles.resultCard}>
          <Row style={styles.between}>
            <Row style={styles.titleRow}>
              <Icon name={icons.sparkles} size={16} color={colors.accent} />
              <Text style={styles.resultTitle} numberOfLines={1}>
                {result.design.name}
              </Text>
            </Row>
            <Badge
              label={ENGINE_LABELS[result.engine]}
              tone={result.engine === 'parametric' ? 'info' : 'success'}
            />
          </Row>

          <View style={styles.viewer}>
            <ModelViewer
              key={result.model.id}
              url={result.model.viewUrl}
              format="stl"
              onInteractionChange={onViewerInteractionChange}
            />
          </View>
          <Caption style={styles.viewerHint}>Drag to rotate · pinch to zoom</Caption>

          <View style={styles.agentBubble}>
            <SpecLabel>AI AGENT NOTES</SpecLabel>
            <Text style={styles.agentMessage}>{result.assistantMessage}</Text>
            <MonoText style={styles.specs}>
              {result.model.boundingBox.x} × {result.model.boundingBox.y} ×{' '}
              {result.model.boundingBox.z} mm · {result.model.volumeCm3.toFixed(1)} cm³ ·{' '}
              {result.model.triangleCount.toLocaleString()} tris
            </MonoText>
            <Row style={styles.badgeRow}>
              <Badge
                label={result.model.isWatertight ? 'Watertight · Print-ready' : 'Open mesh'}
                tone={result.model.isWatertight ? 'success' : 'warning'}
              />
              <Badge label={`${result.design.parts.length} parts`} tone="neutral" />
            </Row>
          </View>

          {history.length > 1 ? (
            <View style={styles.historyBox}>
              <SpecLabel>REFINEMENT HISTORY ({history.length})</SpecLabel>
              {history.slice(-3).map((turn, idx) => (
                <Caption key={`${turn.prompt}-${idx}`}>
                  • “{turn.prompt}”
                </Caption>
              ))}
            </View>
          ) : null}

          <View style={styles.refineSection}>
            <SpecLabel>REFINE THIS MODEL</SpecLabel>
            <View style={styles.chipWrap}>
              {QUICK_REFINEMENTS.map((suggestion) => (
                <Chip
                  key={suggestion}
                  label={suggestion}
                  active={false}
                  onPress={() => void runGeneration(suggestion, true)}
                />
              ))}
            </View>
            <Row style={styles.refineRow}>
              <TextInput
                value={followUp}
                onChangeText={setFollowUp}
                placeholder="Ask the agent for tweaks…"
                placeholderTextColor={colors.muted}
                style={styles.refineInput}
                editable={!busy}
                returnKeyType="send"
                onSubmitEditing={() => {
                  if (followUp.trim().length >= 3 && !busy) {
                    void runGeneration(followUp, true);
                  }
                }}
              />
              <Button
                title="Refine"
                size="sm"
                variant="secondary"
                disabled={busy || followUp.trim().length < 3}
                onPress={() => void runGeneration(followUp, true)}
              />
            </Row>
          </View>

          <Button
            title="Use this model → Configure print"
            onPress={() => onSelectModel(result.model)}
          />
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  intro: { gap: 6 },
  title: { fontFamily: fonts.displayBold, fontSize: 27, lineHeight: 33, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.muted },

  promptCard: { gap: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  textArea: {
    minHeight: 84,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: colors.bg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },

  resultCard: { gap: 12 },
  between: { justifyContent: 'space-between', gap: 8 },
  titleRow: { flex: 1, gap: 6 },
  resultTitle: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.text,
  },
  viewer: {
    height: 280,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surfaceSubtle,
  },
  viewerHint: { textAlign: 'center', marginTop: -6 },
  agentBubble: {
    borderRadius: radius.sm,
    backgroundColor: palette.soft,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 12,
    gap: 6,
  },
  agentMessage: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
  },
  specs: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.muted,
    ...tabularFigures,
  },
  badgeRow: { flexWrap: 'wrap', gap: 8, marginTop: 2 },
  historyBox: { gap: 4 },

  refineSection: { gap: 8 },
  refineRow: { gap: 8 },
  refineInput: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.text,
  },
});

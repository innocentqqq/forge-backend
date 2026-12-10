import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import {
  AppHeader,
  Banner,
  Button,
  Caption,
  Card,
  LoadingView,
  MonoText,
  Screen,
  SectionTitle,
  tabularFigures,
} from '../components/ui';
import { Icon, icons } from '../components/icons';
import { AiModelGeneratorPanel } from '../components/ai-model-generator-panel';
import { ModelThumbnail } from '../components/model-thumbnail';
import { ModelUploadPanel } from '../components/model-upload-panel';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import { fonts } from '../lib/fonts';
import type { ModelListItem, ModelMetadata } from '../lib/marketplace-types';
import { colors, radius } from '../lib/theme';

type UploadMode = 'file' | 'ai';

export default function UploadScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<UploadMode>('file');
  const [models, setModels] = useState<ModelListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [viewerInteracting, setViewerInteracting] = useState(false);

  const loadModels = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setModels(await api.getModels());
    } catch {
      setModels([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadModels();
    }, [loadModels]),
  );

  const openModel = (model: Pick<ModelMetadata, 'id' | 'fileName'>) => {
    router.replace({
      pathname: '/print-settings',
      params: { modelId: model.id, fileName: model.fileName },
    });
  };

  const confirmDelete = (model: ModelMetadata) => {
    Alert.alert(
      'Delete model?',
      `Remove "${model.fileName}" from your library? Models linked to active orders cannot be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setDeletingId(model.id);
            setError('');
            api
              .deleteModel(model.id)
              .then(() => {
                setModels((current) => current.filter((item) => item.id !== model.id));
              })
              .catch((err) => {
                setError(err instanceof Error ? err.message : 'Could not delete model.');
              })
              .finally(() => {
                setDeletingId(null);
              });
          },
        },
      ],
    );
  };

  return (
    <Screen>
      <AppHeader back section="configure" />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!viewerInteracting}
      >
        <View style={styles.modeSwitch} accessibilityRole="tablist">
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === 'file' }}
            onPress={() => setMode('file')}
            style={[styles.modeTab, mode === 'file' && styles.modeTabActive]}
          >
            <Icon
              name={icons.upload}
              size={16}
              color={mode === 'file' ? colors.onAccent : colors.text}
            />
            <Text style={[styles.modeTabLabel, mode === 'file' && styles.modeTabLabelActive]}>
              Upload file
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === 'ai' }}
            onPress={() => setMode('ai')}
            style={[styles.modeTab, mode === 'ai' && styles.modeTabActive]}
          >
            <Icon
              name={icons.sparkles}
              size={16}
              color={mode === 'ai' ? colors.onAccent : colors.text}
            />
            <Text style={[styles.modeTabLabel, mode === 'ai' && styles.modeTabLabelActive]}>
              AI 3D Designer
            </Text>
          </Pressable>
        </View>

        {mode === 'file' ? (
          <ModelUploadPanel onUploaded={(model) => openModel(model)} />
        ) : (
          <AiModelGeneratorPanel
            onSelectModel={(model) => openModel(model)}
            onModelCreated={() => void loadModels()}
            onViewerInteractionChange={setViewerInteracting}
          />
        )}

        <View style={styles.libraryHead}>
          <SectionTitle>My models</SectionTitle>
          <Caption>Reuse an uploaded or AI-generated STL/OBJ without starting over.</Caption>
        </View>

        {error ? <Banner message={error} /> : null}

        {loading ? (
          <LoadingView label="Loading saved models…" />
        ) : models.length === 0 ? (
          <Card>
            <Caption>
              No saved models yet. Upload an STL/OBJ or generate one with the AI 3D Designer above.
            </Caption>
          </Card>
        ) : (
          models.map((model) => (
            <Card key={model.id} style={styles.modelCard}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Configure ${model.fileName}`}
                onPress={() => openModel(model)}
                style={({ pressed }) => [styles.modelRow, pressed && styles.pressed]}
              >
                <ModelThumbnail
                  modelId={model.id}
                  format={model.format}
                  viewUrl={model.viewUrl}
                  size={56}
                />
                <View style={styles.modelCopy}>
                  <Text style={styles.modelName} numberOfLines={1}>
                    {model.fileName}
                  </Text>
                  <MonoText style={styles.modelMeta}>
                    {model.boundingBox.x} × {model.boundingBox.y} × {model.boundingBox.z} mm ·{' '}
                    {model.volumeCm3.toFixed(1)} cm³
                  </MonoText>
                  <Caption>
                    {model.format.toUpperCase()} · {formatDate(model.createdAt)}
                    {model.isWatertight ? '' : ' · Open mesh'}
                  </Caption>
                </View>
                <Icon name={icons.chevronRight} size={18} color={colors.muted} />
              </Pressable>
              <View style={styles.modelActions}>
                <Button
                  title="Use model"
                  size="sm"
                  onPress={() => openModel(model)}
                  style={styles.actionBtn}
                />
                <Button
                  title="Delete"
                  size="sm"
                  variant="ghost"
                  loading={deletingId === model.id}
                  disabled={deletingId !== null}
                  onPress={() => confirmDelete(model)}
                />
              </View>
            </Card>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 48, gap: 14 },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
  },
  modeTabActive: {
    backgroundColor: colors.accent,
  },
  modeTabLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.text,
  },
  modeTabLabelActive: {
    color: colors.onAccent,
  },
  libraryHead: { gap: 4, marginTop: 6 },
  modelCard: { gap: 10 },
  modelRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.8 },
  modelCopy: { flex: 1, gap: 2 },
  modelName: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, color: colors.text },
  modelMeta: { fontSize: 11, lineHeight: 15, color: colors.muted, ...tabularFigures },
  modelActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionBtn: { flex: 1 },
});

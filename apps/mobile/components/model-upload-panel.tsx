import * as DocumentPicker from 'expo-document-picker';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { Button, SpecLabel, tabularFigures } from './ui';
import { api } from '../lib/api';
import { fonts } from '../lib/fonts';
import { colors, radius, sectionPalettes } from '../lib/theme';

const palette = sectionPalettes.configure;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const ALLOWED_FORMATS = ['stl', 'obj'] as const;

type ModelFormat = (typeof ALLOWED_FORMATS)[number];

export interface UploadedModel {
  id: string;
  fileName: string;
}

function getFormat(fileName: string): ModelFormat | undefined {
  const format = fileName.split('.').pop()?.toLowerCase();
  return ALLOWED_FORMATS.find((allowed) => allowed === format);
}

/**
 * Shared pick → upload → parse flow. Used by the standalone upload screen and
 * by the provider "request a print" screen so neither asks for a raw file ID.
 */
export function ModelUploadPanel({
  onUploaded,
  stepLabel = 'STEP 01 · UPLOAD',
  title = 'Upload a model',
  subtitle = 'STL or OBJ · up to 50 MB (3D preview up to 25 MB)',
}: {
  onUploaded: (model: UploadedModel) => void;
  stepLabel?: string;
  title?: string;
  subtitle?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const chooseFile = async () => {
    setError('');
    let result: DocumentPicker.DocumentPickerResult;
    try {
      result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the file picker.');
      return;
    }
    if (result.canceled) return;

    const file = result.assets[0];
    if (!file) {
      setError('No file was selected.');
      return;
    }
    if (!getFormat(file.name)) {
      const ext = file.name.split('.').pop()?.toLowerCase();
      setError(
        ext === '3mf'
          ? '3MF files are not supported yet. Please export your model as STL or OBJ.'
          : 'Unsupported file type. Choose an STL or OBJ model.',
      );
      return;
    }

    setBusy(true);
    setProgress(0);
    try {
      const localBlob =
        typeof file.size === 'number'
          ? undefined
          : await fetch(file.uri).then(async (response) => {
              if (!response.ok) throw new Error('Could not read the selected file.');
              return response.blob();
            });
      const sizeBytes = file.size ?? localBlob?.size;
      if (typeof sizeBytes !== 'number' || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
        throw new Error('Could not determine the selected file size.');
      }
      if (sizeBytes > MAX_FILE_BYTES) {
        throw new Error('This file is larger than 50 MB. Choose a smaller model.');
      }

      const upload = await api.createModelUploadUrl(file.name, sizeBytes);
      await api.uploadModelToSignedUrl(
        upload.signedUrl,
        file.uri,
        file.mimeType,
        setProgress,
        localBlob,
      );
      const model = await api.createModel(upload.path);
      onUploaded({ id: model.id, fileName: model.fileName });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload this model.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.content}>
      <View style={styles.intro}>
        <SpecLabel>{stepLabel}</SpecLabel>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose a model file"
        accessibilityState={{ disabled: busy, busy }}
        onPress={() => void chooseFile()}
        disabled={busy}
        style={({ pressed }) => [styles.drop, pressed && styles.pressed, busy && styles.disabled]}
      >
        {busy ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.icon}>＋</Text>}
        <Text style={styles.dropTitle}>{busy ? 'Uploading and processing…' : 'Drop your model here'}</Text>
        <Text style={styles.dropDetail}>or choose a file</Text>
      </Pressable>

      {busy ? (
        <View style={styles.progressCard}>
          <View style={styles.progressLabel}>
            <Text style={styles.progressText}>Upload progress</Text>
            <Text style={styles.progressText}>{progress}%</Text>
          </View>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={`Upload progress: ${progress}%`}
            accessibilityValue={{ min: 0, max: 100, now: progress, text: `${progress}%` }}
            style={styles.track}
          >
            <View style={[styles.fill, { width: `${progress}%` }]} />
          </View>
        </View>
      ) : null}

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      <Button title="Choose file" onPress={() => void chooseFile()} loading={busy} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: 14 },
  intro: { gap: 6 },
  title: { fontFamily: fonts.displayBold, fontSize: 27, lineHeight: 33, color: colors.text },
  subtitle: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 17, color: colors.muted },
  drop: {
    minHeight: 168,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: palette.border,
    borderStyle: 'dashed',
    backgroundColor: palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 20,
  },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.75 },
  icon: { fontSize: 34, lineHeight: 42, color: palette.accent },
  dropTitle: { fontFamily: fonts.semibold, fontSize: 15, color: palette.ink },
  dropDetail: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
  progressCard: {
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: palette.border,
  },
  progressLabel: { flexDirection: 'row', justifyContent: 'space-between' },
  progressText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.text,
    ...tabularFigures,
  },
  track: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  error: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.danger,
  },
});

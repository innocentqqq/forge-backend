import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { AppHeader, ModeBadge, Screen } from '../components/ui';
import { ModelUploadPanel } from '../components/model-upload-panel';

export default function UploadScreen() {
  const router = useRouter();

  return (
    <Screen>
      <AppHeader back section="configure" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.modeRow}>
          <ModeBadge mode="customer" />
        </View>
        <ModelUploadPanel
          onUploaded={(model) =>
            router.replace({
              pathname: '/print-settings',
              params: { modelId: model.id, fileName: model.fileName },
            })
          }
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 },
  modeRow: { alignItems: 'flex-end', marginBottom: 16 },
});

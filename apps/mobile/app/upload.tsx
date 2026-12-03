import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { AppHeader, Screen } from '../components/ui';
import { ModelUploadPanel } from '../components/model-upload-panel';

export default function UploadScreen() {
  const router = useRouter();

  return (
    <Screen>
      <AppHeader back section="configure" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
});

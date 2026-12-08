import Constants from 'expo-constants';
import {
  AndroidImportance,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';
import { api, USE_MOCK_API } from './api';

let activePushToken: string | null = null;
let handlerConfigured = false;

function ensureForegroundHandler() {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Best-effort Expo Push token registration for native iOS/Android devices.
 * Safely no-ops on web, in mock mode, on simulators, or if permission is denied.
 */
export async function registerDevicePushToken(): Promise<void> {
  if (USE_MOCK_API || Platform.OS === 'web') return;
  ensureForegroundHandler();

  try {
    if (Platform.OS === 'android') {
      await setNotificationChannelAsync('orders', {
        name: 'Order updates',
        importance: AndroidImportance.DEFAULT,
      });
    }

    const existing = await getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== 'granted') {
      const requested = await requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== 'granted') return;

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas
        ?.projectId ?? Constants.easConfig?.projectId;
    const tokenResponse = await getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const token = tokenResponse.data;
    if (!token) return;

    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    await api.registerPushToken(token, platform);
    activePushToken = token;
  } catch {
    // Push registration is best-effort (e.g. simulators lack push entitlements).
  }
}

export async function unregisterDevicePushToken(): Promise<void> {
  const token = activePushToken;
  activePushToken = null;
  if (!token || USE_MOCK_API) return;
  try {
    await api.unregisterPushToken(token);
  } catch {
    // Ignore cleanup errors during sign-out.
  }
}

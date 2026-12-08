import { supabaseAdmin } from '../../config/supabase';

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/**
 * Best-effort Expo Push notification delivery. Respects user notification
 * settings (`notify_push`, `notify_order_updates`) and never throws into
 * business-logic callers.
 */
export async function sendPushToUser(
  userId: string | null | undefined,
  payload: PushPayload,
  category: 'order' | 'message' = 'order',
): Promise<void> {
  if (!userId) return;
  if (process.env.NODE_ENV === 'test' && process.env.ENABLE_PUSH_IN_TEST !== 'true') {
    return;
  }

  try {
    const [{ data: profile }, { data: tokens }] = await Promise.all([
      supabaseAdmin
        .from('profiles')
        .select('notify_push, notify_order_updates')
        .eq('id', userId)
        .maybeSingle(),
      supabaseAdmin.from('expo_push_tokens').select('token').eq('user_id', userId),
    ]);

    if (profile && profile.notify_push === false) return;
    if (category === 'order' && profile && profile.notify_order_updates === false) return;

    const recipients = ((tokens ?? []) as Array<{ token: string }>)
      .map((row) => row.token)
      .filter(
        (token) => token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken['),
      );

    if (recipients.length === 0) return;

    const messages = recipients.map((to) => ({
      to,
      sound: 'default',
      title: payload.title,
      body: payload.body,
      data: payload.data ?? {},
    }));

    await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
  } catch {
    // Push delivery is best-effort; never fail an order or message mutation.
  }
}

/** Looks up the provider's user_id and sends a best-effort push notification. */
export async function sendPushToProvider(
  providerId: string | null | undefined,
  payload: PushPayload,
  category: 'order' | 'message' = 'order',
): Promise<void> {
  if (!providerId) return;
  if (process.env.NODE_ENV === 'test' && process.env.ENABLE_PUSH_IN_TEST !== 'true') {
    return;
  }

  try {
    const { data: provider } = await supabaseAdmin
      .from('providers')
      .select('user_id')
      .eq('id', providerId)
      .maybeSingle();
    await sendPushToUser(provider?.user_id as string | null | undefined, payload, category);
  } catch {
    // Best-effort push notification delivery.
  }
}

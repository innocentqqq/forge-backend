import type { User } from '@supabase/supabase-js';

/** Shows the account label without exposing the email domain in personal details. */
export function emailDisplayName(email: string | null | undefined): string {
  const localPart = email?.split('@')[0]?.trim();
  if (!localPart) return 'Google account';
  return localPart.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Google account';
}

/** Resolves the name from the account used to sign in, including Google OAuth. */
export function accountDisplayName(user: User | null, fallback = 'Forge Maker'): string {
  const metadata = user?.user_metadata as Record<string, unknown> | undefined;
  const candidates = ['full_name', 'name', 'preferred_username', 'username'];

  for (const key of candidates) {
    const value = metadata?.[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  if (user?.email) {
    const localPart = user.email.split('@')[0] ?? '';
    const fromEmail = localPart
      .replace(/[._-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (fromEmail) return fromEmail;
  }

  return fallback;
}

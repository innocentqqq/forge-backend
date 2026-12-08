import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import { accountDisplayName } from '../lib/account';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  findRatingForOrder,
  saveProviderRating,
  type StoredProviderRating,
} from '../lib/provider-ratings';
import { colors, touchTarget } from '../lib/theme';
import { Icon, icons } from './icons';
import {
  Banner,
  Body,
  Button,
  Card,
  CardTitle,
  Caption,
  SpecLabel,
  TextField,
} from './ui';

export function ProviderRatingCard({
  providerId,
  orderId,
  providerName,
}: {
  providerId: string;
  orderId: string;
  providerName: string;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [selected, setSelected] = useState(0);
  const [body, setBody] = useState('');
  const [saved, setSaved] = useState<StoredProviderRating | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void findRatingForOrder(orderId)
      .then((rating) => {
        if (!active) return;
        setSaved(rating);
        setSelected(rating?.rating ?? 0);
        setBody(rating?.body ?? '');
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  const submit = async () => {
    if (selected < 1) {
      setError('Choose a star rating before submitting.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      try {
        await api.submitOrderReview(orderId, {
          rating: selected,
          comment: body.trim(),
        });
      } catch (apiErr) {
        // Ignore duplicate review conflicts so local state still syncs cleanly.
        if (!(apiErr instanceof ApiError && apiErr.code === 'ALREADY_REVIEWED')) {
          throw apiErr;
        }
      }
      const rating = await saveProviderRating({
        providerId,
        orderId,
        author: accountDisplayName(user),
        rating: selected,
        body,
      });
      setSaved(rating);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your rating.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <SpecLabel>RATE THIS PRINT</SpecLabel>
        <Caption>Loading your rating…</Caption>
      </Card>
    );
  }

  if (saved && !editing) {
    return (
      <Card>
        <SpecLabel>YOUR RATING</SpecLabel>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Icon
              key={star}
              name={star <= saved.rating ? icons.star : icons.starOutline}
              size={20}
              color={colors.accent}
            />
          ))}
        </View>
        <Caption>
          Thanks for rating {providerName}. Your review is now visible on their profile.
        </Caption>
        {saved.body ? <Body>“{saved.body}”</Body> : null}
        <Button
          title="View provider profile"
          variant="secondary"
          onPress={() => router.push(`/maker/${providerId}` as never)}
        />
        <Button
          title="Edit rating"
          variant="secondary"
          onPress={() => setEditing(true)}
        />
      </Card>
    );
  }

  return (
    <Card>
      <SpecLabel>RATE THIS PRINT</SpecLabel>
      <CardTitle>How was your print with {providerName}?</CardTitle>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable
            key={star}
            accessibilityRole="button"
            accessibilityLabel={`${star} star${star === 1 ? '' : 's'}`}
            accessibilityState={{ selected: star === selected }}
            onPress={() => {
              setSelected(star);
              setError('');
            }}
            style={({ pressed }) => [styles.starTarget, pressed && styles.pressed]}
          >
            <Icon
              name={star <= selected ? icons.star : icons.starOutline}
              size={28}
              color={colors.accent}
            />
          </Pressable>
        ))}
      </View>
      <TextField
        label="Review details"
        value={body}
        onChangeText={setBody}
        placeholder="Tell other customers about the print (optional)"
        multiline
        accessibilityLabel="Review details"
      />
      {error ? <Banner message={error} /> : null}
      <Button
        title={saved ? 'Update rating' : 'Submit rating'}
        loading={saving}
        disabled={selected < 1}
        onPress={() => void submit()}
      />
      <Caption>Your rating is saved with this order and included in the provider’s public profile.</Caption>
    </Card>
  );
}

const styles = StyleSheet.create({
  stars: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  starTarget: {
    width: touchTarget,
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
});

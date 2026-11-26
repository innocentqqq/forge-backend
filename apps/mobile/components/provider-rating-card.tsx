import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { StyleSheet } from "../lib/themed-style-sheet";
import { Button, Card, SpecLabel } from "./ui";
import { Icon, icons } from "./icons";
import { accountDisplayName } from "../lib/account";
import { useAuth } from "../lib/auth";
import {
  findRatingForOrder,
  saveProviderRating,
  type StoredProviderRating,
} from "../lib/provider-ratings";
import { fonts } from "../lib/fonts";
import { colors, radius } from "../lib/theme";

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
  const [body, setBody] = useState("");
  const [saved, setSaved] = useState<StoredProviderRating | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void findRatingForOrder(orderId)
      .then((rating) => {
        if (!active) return;
        setSaved(rating);
        setSelected(rating?.rating ?? 0);
        setBody(rating?.body ?? "");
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
      setError("Choose a star rating before submitting.");
      return;
    }
    setSaving(true);
    setError("");
    try {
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
      setError(err instanceof Error ? err.message : "Could not save your rating.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <SpecLabel>RATE THIS PRINT</SpecLabel>
        <Text style={styles.muted}>Loading your rating…</Text>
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
        <Text style={styles.savedCopy}>
          Thanks for rating {providerName}. Your review is now visible on their profile.
        </Text>
        {saved.body ? <Text style={styles.review}>“{saved.body}”</Text> : null}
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
      <Text style={styles.prompt}>How was your print with {providerName}?</Text>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable
            key={star}
            accessibilityRole="button"
            accessibilityLabel={`${star} star${star === 1 ? "" : "s"}`}
            accessibilityState={{ selected: star === selected }}
            onPress={() => {
              setSelected(star);
              setError("");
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
      <TextInput
        value={body}
        onChangeText={setBody}
        placeholder="Tell other customers about the print (optional)"
        placeholderTextColor={colors.muted}
        multiline
        textAlignVertical="top"
        accessibilityLabel="Review details"
        style={styles.input}
      />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Button
        title={saved ? "Update rating" : "Submit rating"}
        loading={saving}
        disabled={selected < 1}
        onPress={() => void submit()}
      />
      <Text style={styles.note}>Saved on this device and included in the provider’s profile rating.</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  prompt: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
  stars: { flexDirection: "row", gap: 4 },
  starTarget: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.7 },
  input: {
    minHeight: 76,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  savedCopy: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
  review: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  note: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, color: colors.muted },
  error: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.danger },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
});

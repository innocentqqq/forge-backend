import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { StyleSheet } from "../../lib/themed-style-sheet";
import {
  AppHeader,
  Button,
  ErrorView,
  ForgeAvatar,
  LoadingView,
  Screen,
  SectionHero,
  SettingRow,
  SettingSwitchRow,
} from "../../components/ui";
import { icons, type IconName } from "../../components/icons";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { fonts } from "../../lib/fonts";
import { colors, radius, sectionPalettes } from "../../lib/theme";
import { useTheme } from "../../lib/theme-context";
import type { Profile, ProfileStats } from "../../lib/types";

const palette = sectionPalettes.profile;

export default function ProfileScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { mode, setMode } = useTheme();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [hasProviderProfile, setHasProviderProfile] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextProfile, nextStats] = await Promise.all([
        api.getProfile(),
        api.getProfileStats(),
      ]);
      setProfile(nextProfile);
      setStats(nextStats);
      try {
        const provider = await api.getMyProvider();
        setHasProviderProfile(provider.status !== "draft");
      } catch {
        setHasProviderProfile(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load profile");
    } finally {
      setLoading(false);
    }
  }, []);

  const confirmSignOut = () => {
    Alert.alert("Log out?", "You will need to sign in again to place or manage orders.", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: () => void signOut() },
    ]);
  };

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (loading)
    return (
      <Screen>
        <AppHeader compact section="profile" />
        <LoadingView label="Loading profile…" />
      </Screen>
    );
  if (error || !profile) {
    return (
      <Screen>
        <AppHeader compact section="profile" />
        <ErrorView
          message={error || "Profile unavailable"}
          onRetry={() => void load()}
        />
      </Screen>
    );
  }

  const name = profile.fullName?.trim() || "Forge Maker";
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const totalOrders = stats?.totalOrders ?? 0;
  const uploadedModels = stats?.uploadedModels ?? 0;
  const savedProviders = stats?.savedProviders ?? 0;

  return (
    <Screen>
      <AppHeader compact section="profile" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <SectionHero
          section="profile"
          title="Your profile"
          subtitle="Details, preferences, and maker tools."
          action={
            <Pressable
              onPress={() => router.push("/edit-profile")}
              style={({ pressed }) => [
                styles.editPill,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.editPillText}>Edit profile</Text>
            </Pressable>
          }
        />

        <View style={styles.summary}>
          <ForgeAvatar initials={initials} />
          <View style={styles.summaryCopy}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.email}>{profile.email}</Text>
            <Text style={styles.plan}>
              {totalOrders} {totalOrders === 1 ? "order" : "orders"} · {uploadedModels} {uploadedModels === 1 ? "model" : "models"} · {savedProviders} saved
            </Text>
          </View>
        </View>

        <Section
          title="Account"
          rows={[
            {
              icon: icons.user,
              title: "Personal details",
              detail: "Name and contact information",
              to: "/edit-profile",
            },
            {
              icon: icons.printer,
              title: "Printers & lab",
              detail: "Browse nearby printers and makers",
              to: "/nearby",
            },
          ]}
        />

        <Section
          title="Settings"
          switchRow={{
            icon: icons.moon,
            title: "Dark mode",
            detail: mode === "dark" ? "Dark navy theme active" : "Light theme active",
            value: mode === "dark",
            onValueChange: (value) => setMode(value ? "dark" : "light"),
          }}
          rows={[
            {
              icon: icons.bell,
              title: "Notifications & preferences",
              detail: "Print updates, nearby makers and units",
              to: "/notifications",
            },
            {
              icon: icons.shield,
              title: "Security",
              detail: "Password and account protection",
              to: "/security",
            },
          ]}
        />

        <Section
          title="Help"
          rows={[
            {
              icon: icons.help,
              title: "Support",
              detail: "Help center and contact Forge",
              to: "/help",
            },
            {
              icon: icons.logout,
              title: "Log out",
              detail: undefined,
              danger: true,
              onPress: confirmSignOut,
            },
          ]}
        />

        <View style={styles.maker}>
          <Text style={styles.makerTitle}>Print provider</Text>
          <Text style={styles.makerCopy}>
            {hasProviderProfile
              ? "Manage your shop, printers, and incoming print jobs."
              : "Put your printer to work and support your maker community."}
          </Text>
          <Button
            title={
              hasProviderProfile
                ? "Open provider dashboard"
                : "Become a provider"
            }
            size="sm"
            labelSize="md"
            onPress={() =>
              router.push(
                (hasProviderProfile
                  ? "/provider"
                  : "/provider-onboarding") as never,
              )
            }
            style={styles.makerButton}
          />
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>
    </Screen>
  );
}

type Row = {
  icon: IconName;
  title: string;
  detail?: string;
  to?: string;
  danger?: boolean;
  onPress?: () => void;
};

type SwitchRow = {
  icon: IconName;
  title: string;
  detail?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
};

function Section({
  title,
  rows,
  switchRow,
}: {
  title: string;
  rows: Row[];
  switchRow?: SwitchRow;
}) {
  const router = useRouter();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionCard}>
        {switchRow ? (
          <>
            <SettingSwitchRow
              icon={switchRow.icon}
              title={switchRow.title}
              detail={switchRow.detail}
              value={switchRow.value}
              onValueChange={switchRow.onValueChange}
            />
            {rows.length ? <View style={styles.rowDivider} /> : null}
          </>
        ) : null}
        {rows.map((row, index) => (
          <React.Fragment key={row.title}>
            {index > 0 ? <View style={styles.rowDivider} /> : null}
            <SettingRow
              icon={row.icon}
              title={row.title}
              detail={row.detail}
              danger={row.danger}
              accent={row.danger ? undefined : palette.accent}
              onPress={row.onPress ?? (() => router.push(row.to as never))}
            />
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 96, gap: 14 },
  pressed: { opacity: 0.85 },

  editPill: {
    minHeight: 36,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  editPillText: {
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    lineHeight: 17,
    color: palette.accent,
  },

  summary: {
    backgroundColor: palette.soft,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontFamily: fonts.extrabold,
    fontSize: 20,
    lineHeight: 24.2,
    color: palette.accent,
  },
  summaryCopy: { flex: 1, gap: 3 },
  name: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.text,
  },
  email: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
  },
  plan: {
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: 15,
    color: palette.accent,
  },

  section: { gap: 6 },
  sectionTitle: {
    fontFamily: fonts.display,
    fontSize: 17,
    lineHeight: 22,
    color: palette.ink,
  },
  sectionCard: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 2,
  },
  rowDivider: { height: 1, backgroundColor: colors.surfaceSubtle },

  maker: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    padding: 14,
    gap: 8,
  },
  makerTitle: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: palette.ink,
  },
  makerCopy: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  makerButton: { alignSelf: "flex-start", marginTop: 4, paddingHorizontal: 24 },
});

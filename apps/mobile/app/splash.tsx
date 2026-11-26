import { useRouter } from "expo-router";
import React, { useEffect } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "../lib/themed-style-sheet";
import { ForgeLogo, LOGO_SIZE } from "../components/ui";
import { fonts } from "../lib/fonts";
import { colors, radius } from "../lib/theme";

export default function SplashScreen() {
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(() => router.replace("/onboarding" as never), 1800);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <View style={styles.screen}>
      <View style={styles.center}>
        <View style={styles.logoWell}>
          <ForgeLogo />
        </View>
        <Text style={styles.wordmark}>FORGE</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 16, justifyContent: "center" },
  center: { alignItems: "center", gap: 14 },
  logoWell: {
    ...LOGO_SIZE,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.onAccent,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  wordmark: { fontFamily: fonts.displayBold, fontSize: 42, lineHeight: 48, letterSpacing: 4, color: colors.text },
});

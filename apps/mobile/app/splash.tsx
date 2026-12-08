import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import React, { useEffect } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "../lib/themed-style-sheet";
import { ForgeLogo, SPLASH_LOGO_SIZE } from "../components/ui";
import { fonts } from "../lib/fonts";
import { colors } from "../lib/theme";
import { ONBOARDING_SEEN_KEY } from "./onboarding";

export default function SplashScreen() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    AsyncStorage.getItem(ONBOARDING_SEEN_KEY)
      .then((seen) => {
        if (!active) return;
        const target = seen === "1" ? "/sign-in" : "/onboarding";
        const delay = seen === "1" ? 600 : 1400;
        timer = setTimeout(() => {
          if (active) router.replace(target as never);
        }, delay);
      })
      .catch(() => {
        if (!active) return;
        timer = setTimeout(() => {
          if (active) router.replace("/onboarding" as never);
        }, 1400);
      });

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [router]);

  return (
    <View style={styles.screen}>
      <View style={styles.center}>
        <ForgeLogo style={SPLASH_LOGO_SIZE} />
        <Text style={styles.wordmark}>FORGE</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 16, justifyContent: "center" },
  center: { alignItems: "center", gap: 14 },
  wordmark: { fontFamily: fonts.displayBold, fontSize: 42, lineHeight: 48, letterSpacing: 4, color: colors.text },
});

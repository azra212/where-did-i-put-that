import LanguageOptions from "@/components/LanguageOptions";
import { Colors } from "@/constants/theme";
import { I18nProvider, useI18n } from "@/lib/i18n/provider";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { initDb } from "@/lib/db";
import { AuthProvider } from "@/lib/authService";
import { EntitlementProvider } from "@/lib/entitlements";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "@react-navigation/native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import "../global.css";

export const unstable_settings = {
  anchor: "(tabs)",
};

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <I18nProvider>
      <StartupGate />
    </I18nProvider>
  );
}

function StartupGate() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === "dark" ? Colors.dark : Colors.light;
  const { status, t, rereadLanguage, useTemporaryEnglish } = useI18n();

  useEffect(() => {
    SplashScreen.setOptions({ duration: 400, fade: true });
  }, []);

  useEffect(() => {
    if (status === "choose" || status === "unavailable") {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [status]);

  if (status === "loading") return null;
  if (status === "ready") return <InventoryApp />;

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, gap: 16 }}
    >
      {status === "choose" ? (
        <>
          <Text accessibilityRole="header" style={{ color: theme.textPrimary, fontSize: 26, fontWeight: "700" }}>
            {t("chooseLanguage")}
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 16 }}>{t("chooseLanguageHint")}</Text>
          <LanguageOptions theme={theme} />
        </>
      ) : (
        <>
          <Text accessibilityRole="alert" style={{ color: theme.textPrimary, fontSize: 18 }}>
            {t("languageReadFailed")}
          </Text>
          <Button title={t("retry")} onPress={() => void rereadLanguage()} />
          <Button title={t("continueEnglish")} onPress={useTemporaryEnglish} />
        </>
      )}
      <StatusBar style="auto" />
    </ScrollView>
  );
}

function InventoryApp() {
  const colorScheme = useColorScheme();
  const { locale, t, alert } = useI18n();
  const [startup, setStartup] = useState<"loading" | "ready" | "error">("loading");
  const [hasSeparateLegacyDatabase, setHasSeparateLegacyDatabase] = useState(false);
  const showedLegacyNotice = useRef(false);
  const theme = colorScheme === "dark" ? DarkTheme : DefaultTheme;
  const initialLocale = useRef(locale);

  const initialize = useCallback(async () => {
    setStartup("loading");
    try {
      const result = await initDb(initialLocale.current);
      setHasSeparateLegacyDatabase(result.hasSeparateLegacyDatabase);
      setStartup("ready");
    } catch (error) {
      console.error("Database initialization failed:", error);
      setStartup("error");
    } finally {
      await SplashScreen.hideAsync().catch(() => {});
    }
  }, []);

  useEffect(() => { void initialize(); }, [initialize]);
  useEffect(() => {
    if (startup === "ready" && hasSeparateLegacyDatabase && !showedLegacyNotice.current) {
      showedLegacyNotice.current = true;
      alert(t("olderInventoryTitle"), t("olderInventoryMessage"));
    }
  }, [alert, hasSeparateLegacyDatabase, startup, t]);

  if (startup === "loading") return null;
  if (startup === "error") {
    return (
      <View style={{
        flex: 1,
        justifyContent: "center",
        padding: 24,
        gap: 16,
        backgroundColor: theme.colors.background,
      }}>
        <Text accessibilityRole="alert" style={{ color: theme.colors.text, fontSize: 18 }}>
          {t("openInventoryFailed")}
        </Text>
        <Button title={t("retry")} onPress={() => void initialize()} />
      </View>
    );
  }

  return (
    <AuthProvider>
      <EntitlementProvider>
        <ThemeProvider value={theme}>
          <Animated.View style={{ flex: 1 }} entering={FadeIn.duration(280)}>
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="add-item" options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="edit-item/[id]" />
              <Stack.Screen name="location/[id]" />
              <Stack.Screen name="paywall" options={{ presentation: "modal" }} />
              <Stack.Screen name="backup-restore" />
            </Stack>
            <StatusBar style="auto" />
          </Animated.View>
        </ThemeProvider>
      </EntitlementProvider>
    </AuthProvider>
  );
}

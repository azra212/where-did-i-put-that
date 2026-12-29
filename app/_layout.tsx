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
import { Alert, Button, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import "../global.css";

export const unstable_settings = {
  anchor: "(tabs)",
};

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [startup, setStartup] = useState<"loading" | "ready" | "error">("loading");
  const showedLegacyNotice = useRef(false);
  const theme = colorScheme === "dark" ? DarkTheme : DefaultTheme;

  const initialize = useCallback(async () => {
    setStartup("loading");
    try {
      const { hasSeparateLegacyDatabase } = await initDb();
      setStartup("ready");
      if (hasSeparateLegacyDatabase && !showedLegacyNotice.current) {
        showedLegacyNotice.current = true;
        Alert.alert(
          "Older inventory found",
          "Where Is It? opened your current inventory. The older inventory file is still on this device.",
        );
      }
    } catch (error) {
      console.error("Database initialization failed:", error);
      setStartup("error");
    } finally {
      await SplashScreen.hideAsync().catch(() => {});
    }
  }, []);

  useEffect(() => {
    SplashScreen.setOptions({ duration: 400, fade: true });
    void initialize();
  }, [initialize]);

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
          Couldn’t open your inventory.
        </Text>
        <Button title="Try again" onPress={() => void initialize()} />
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

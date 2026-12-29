import { Stack, useRouter } from "expo-router";
import { Button, Text, View } from "react-native";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useI18n } from "@/lib/i18n/provider";

export default function NotFoundScreen() {
  const { t } = useI18n();
  const theme = useColorScheme() === "dark" ? Colors.dark : Colors.light;
  const router = useRouter();

  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 16, backgroundColor: theme.background }}>
      <Stack.Screen options={{ title: t("unmatchedRoute") }} />
      <Text accessibilityRole="header" style={{ color: theme.textPrimary, fontSize: 22 }}>
        {t("unmatchedRoute")}
      </Text>
      <Button title={t("back")} onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)")} />
    </View>
  );
}

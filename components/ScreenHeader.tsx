// components/ScreenHeader.tsx
import { useI18n } from "@/lib/i18n/provider";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

type ScreenHeaderProps = {
  screenName: string;
  backButton?: boolean;
  showLogo?: boolean;
};

export default function ScreenHeader({
  screenName,
  backButton = false,
  showLogo = false,
}: ScreenHeaderProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: theme.card,
          borderBottomColor: theme.border,
          paddingTop: Math.max(insets.top, 14),
        },
      ]}
    >
      {backButton && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("back")}
          onPress={() => {
            haptics.selection();
            router.back();
          }}
          hitSlop={12}
          style={styles.backButton}
        >
          <Icon name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
      )}

      {showLogo && (
        <Image
          source={require("@/assets/images/icon.png")}
          style={styles.logo}
          resizeMode="contain"
        />
      )}

      <Text
        style={[styles.title, { color: theme.textPrimary }]}
        numberOfLines={2}
      >
        {screenName}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backButton: {
    padding: 4,
    marginRight: 2,
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.4,
    flex: 1,
  },
});

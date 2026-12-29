import { useI18n } from "@/lib/i18n/provider";
import { Tabs, useRouter, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { View, TouchableOpacity, StyleSheet } from "react-native";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { isLocalBeta } from "@/lib/localBeta";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptics } from "@/lib/haptics";
import { Colors } from "@/constants/theme";

const AdBanner = isLocalBeta
  ? null
  : (require("@/components/AdBanner") as typeof import("@/components/AdBanner")).default;

export default function TabLayout() {
  const { t } = useI18n();
  const colorScheme = useColorScheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;
  const activeColor = theme.brandPrimary;
  const inactiveColor = isDark ? "#94A3B8" : "#64748B";

  const isHome = pathname.endsWith("/index") || pathname === "/";

  return (
    <View style={styles.container}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: true,
          tabBarActiveTintColor: activeColor,
          tabBarInactiveTintColor: inactiveColor,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: "600",
            marginTop: -2,
          },
          tabBarStyle: {
            height: 62 + insets.bottom,
            paddingBottom: insets.bottom > 0 ? insets.bottom - 4 : 8,
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: isDark ? "#2A2E30" : "#E2E6E4",
            backgroundColor: isDark ? "#121415" : "#FFFFFF",
            elevation: 8,
            shadowColor: "#000",
            shadowOpacity: 0.06,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: -2 },
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t("items"),
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? "cube" : "cube-outline"}
                size={22}
                color={focused ? activeColor : inactiveColor}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="locations"
          options={{
            title: t("locations"),
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? "folder-open" : "folder-outline"}
                size={22}
                color={focused ? activeColor : inactiveColor}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="scan"
          options={{
            title: t("scanTab"),
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? "qr-code" : "qr-code-outline"}
                size={22}
                color={focused ? activeColor : inactiveColor}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="settings"
          options={{
            title: t("settings"),
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? "settings" : "settings-outline"}
                size={22}
                color={focused ? activeColor : inactiveColor}
              />
            ),
          }}
        />

        {/* Hide legacy rooms tab from tab bar if route remains */}
        <Tabs.Screen
          name="rooms"
          options={{
            href: null,
          }}
        />
      </Tabs>

      {/* Floating Add Item action when on Home */}
      {isHome && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("addItem")}
          onPress={() => {
            haptics.selection();
            router.push("/add-item");
          }}
          activeOpacity={0.88}
          style={[
            styles.fab,
            { bottom: 74 + insets.bottom, backgroundColor: theme.brandPrimary },
          ]}
        >
          <Ionicons name="add" size={32} color="#FFFFFF" />
        </TouchableOpacity>
      )}

      {/* Anchored AdMob Banner for Free Users */}
      {AdBanner && <AdBanner />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F7F5",
  },
  fab: {
    position: "absolute",
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#4F8A8B",
    alignItems: "center",
    justifyContent: "center",
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    zIndex: 99,
  },
});

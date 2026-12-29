// components/EmptyState.tsx
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

type EmptyStateType = "search" | "items" | "favorites" | "location";

type EmptyStateProps = {
  type?: EmptyStateType;
  title?: string;
  subtitle?: string;
  searchQuery?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
};

const DEFAULT_CONFIGS: Record<
  EmptyStateType,
  {
    icon: string;
    title: string;
    subtitle: string;
    actionLabel?: string;
    iconColor: string;
    badgeBg: string;
    badgeBgDark: string;
  }
> = {
  items: {
    icon: "cube-outline",
    title: "No items stored yet",
    subtitle: "Put it away. Find it again! Tap below to catalog your first item.",
    actionLabel: "+ Add Your First Item",
    iconColor: "#4F8A8B",
    badgeBg: "#EBF3F3",
    badgeBgDark: "#1B2F30",
  },
  search: {
    icon: "search-outline",
    title: "No matching items found",
    subtitle: "We couldn't find anything matching your search. Try different keywords or check spelling.",
    actionLabel: "Clear Search",
    iconColor: "#3B82F6",
    badgeBg: "#EFF6FF",
    badgeBgDark: "#172740",
  },
  favorites: {
    icon: "star-outline",
    title: "No starred favorites yet",
    subtitle: "Star the items you reach for most often to access them in one tap here.",
    actionLabel: "Browse All Items",
    iconColor: "#F59E0B",
    badgeBg: "#FEF3C7",
    badgeBgDark: "#3A2808",
  },
  location: {
    icon: "folder-open-outline",
    title: "This location is empty",
    subtitle: "No items or sub-containers have been placed here yet.",
    actionLabel: "+ Add Item Here",
    iconColor: "#10B981",
    badgeBg: "#ECFDF5",
    badgeBgDark: "#0B2D21",
  },
};

export default function EmptyState({
  type = "items",
  title,
  subtitle,
  searchQuery,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}: EmptyStateProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const config = DEFAULT_CONFIGS[type] || DEFAULT_CONFIGS.items;

  const displayTitle =
    title ||
    (type === "search" && searchQuery
      ? `No items found for "${searchQuery}"`
      : config.title);

  const displaySubtitle = subtitle || config.subtitle;
  const displayAction = actionLabel !== undefined ? actionLabel : config.actionLabel;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
        },
      ]}
    >
      {/* Decorative Illustrated Icon Circle */}
      <View
        style={[
          styles.outerRing,
          {
            backgroundColor: isDark ? config.badgeBgDark : config.badgeBg,
            borderColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.04)",
          },
        ]}
      >
        <Icon name={config.icon as any} size={36} color={config.iconColor} />
      </View>

      <Text style={[styles.title, { color: theme.textPrimary }]}>
        {displayTitle}
      </Text>

      <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
        {displaySubtitle}
      </Text>

      {displayAction && onAction && (
        <TouchableOpacity
          onPress={() => {
            haptics.selection();
            onAction();
          }}
          activeOpacity={0.8}
          style={[
            styles.actionButton,
            { backgroundColor: theme.brandPrimary },
          ]}
        >
          <Text style={styles.actionButtonText}>{displayAction}</Text>
        </TouchableOpacity>
      )}

      {secondaryActionLabel && onSecondaryAction && (
        <TouchableOpacity
          onPress={() => {
            haptics.selection();
            onSecondaryAction();
          }}
          activeOpacity={0.7}
          style={styles.secondaryButton}
        >
          <Text style={[styles.secondaryButtonText, { color: theme.brandPrimary }]}>
            {secondaryActionLabel}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 36,
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
    marginHorizontal: 4,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  outerRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
    maxWidth: 280,
    marginBottom: 20,
  },
  actionButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  actionButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  secondaryButton: {
    marginTop: 10,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  secondaryButtonText: {
    fontSize: 13,
    fontWeight: "600",
  },
});

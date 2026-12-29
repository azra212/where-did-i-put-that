import { useI18n } from "@/lib/i18n/provider";
// components/BatchActionBar.tsx
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

type BatchActionBarProps = {
  selectedCount: number;
  totalCount: number;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onCancel: () => void;
  onMove: () => void;
  onSetCategory: () => void;
  onDelete: () => void;
};

export default function BatchActionBar({
  selectedCount,
  totalCount,
  onSelectAll,
  onDeselectAll,
  onCancel,
  onMove,
  onSetCategory,
  onDelete,
}: BatchActionBarProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const isAllSelected = selectedCount > 0 && selectedCount === totalCount;

  return (
    <View
      style={[
        styles.barContainer,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
          bottom: 24 + insets.bottom,
        },
      ]}
    >
      {/* Top summary row */}
      <View style={[styles.topRow, { borderBottomColor: theme.borderSubtle }]}>
        <View style={styles.countBadge}>
          <Text style={[styles.countText, { color: theme.brandPrimary }]}>
            {t("selectedCount", { count: selectedCount })}
          </Text>
        </View>

        <View style={styles.selectToggleRow}>
          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              if (isAllSelected) {
                onDeselectAll();
              } else {
                onSelectAll();
              }
            }}
            hitSlop={8}
            style={styles.textButton}
          >
            <Text style={[styles.textButtonLabel, { color: theme.brandPrimary }]}>
              {isAllSelected ? t("deselectAll") : t("selectAll")}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              onCancel();
            }}
            accessibilityRole="button"
            accessibilityLabel={t("cancel")}
            hitSlop={8}
            style={styles.cancelButton}
          >
            <Icon name="close" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Action buttons row */}
      <View style={styles.actionButtonsRow}>
        <TouchableOpacity
          onPress={() => {
            if (selectedCount === 0) return;
            haptics.mediumImpact();
            onMove();
          }}
          disabled={selectedCount === 0}
          activeOpacity={0.7}
          style={[
            styles.actionItem,
            selectedCount === 0 && styles.actionItemDisabled,
          ]}
        >
          <View style={[styles.actionIconCircle, { backgroundColor: theme.surface }]}>
            <Icon
              name="folder-outline"
              size={18}
              color={selectedCount > 0 ? theme.brandPrimary : theme.textMuted}
            />
          </View>
          <Text
            style={[
              styles.actionLabel,
              { color: selectedCount > 0 ? theme.textPrimary : theme.textMuted },
            ]}
          >
            {t("move")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            if (selectedCount === 0) return;
            haptics.mediumImpact();
            onSetCategory();
          }}
          disabled={selectedCount === 0}
          activeOpacity={0.7}
          style={[
            styles.actionItem,
            selectedCount === 0 && styles.actionItemDisabled,
          ]}
        >
          <View style={[styles.actionIconCircle, { backgroundColor: theme.surface }]}>
            <Icon
              name="pricetag-outline"
              size={18}
              color={selectedCount > 0 ? theme.brandPrimary : theme.textMuted}
            />
          </View>
          <Text
            style={[
              styles.actionLabel,
              { color: selectedCount > 0 ? theme.textPrimary : theme.textMuted },
            ]}
          >
            {t("category")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            if (selectedCount === 0) return;
            haptics.warningNotification();
            onDelete();
          }}
          disabled={selectedCount === 0}
          activeOpacity={0.7}
          style={[
            styles.actionItem,
            selectedCount === 0 && styles.actionItemDisabled,
          ]}
        >
          <View style={[styles.actionIconCircle, { backgroundColor: isDark ? "#381515" : "#FEE2E2" }]}>
            <Icon
              name="trash-outline"
              size={18}
              color={selectedCount > 0 ? theme.danger : theme.textMuted}
            />
          </View>
          <Text
            style={[
              styles.actionLabel,
              { color: selectedCount > 0 ? theme.danger : theme.textMuted },
            ]}
          >
            {t("delete")}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  barContainer: {
    position: "absolute",
    left: 16,
    right: 16,
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
    zIndex: 900,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  countBadge: {
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  countText: {
    fontSize: 13,
    fontWeight: "700",
  },
  selectToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  textButton: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  textButtonLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  cancelButton: {
    padding: 4,
  },
  actionButtonsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingTop: 8,
  },
  actionItem: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 64,
  },
  actionItemDisabled: {
    opacity: 0.5,
  },
  actionIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
});

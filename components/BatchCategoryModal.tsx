import { useI18n } from "@/lib/i18n/provider";
// components/BatchCategoryModal.tsx
import React, { useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ItemCategory } from "@/lib/categoriesRepo";
import { categoryLabel } from "@/lib/categories";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors, getCategoryStyle } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

type BatchCategoryModalProps = {
  categories: ItemCategory[];
  visible: boolean;
  selectedCount: number;
  onClose: () => void;
  onConfirm: (category: string) => void;
};

export default function BatchCategoryModal({
  categories,
  visible,
  selectedCount,
  onClose,
  onConfirm,
}: BatchCategoryModalProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const [selectedCat, setSelectedCat] = useState<string>("Miscellaneous");

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: theme.card,
              paddingBottom: Math.max(insets.bottom, 20),
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                {t("assignCategory", { count: selectedCount })}
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                {t("chooseCategory")}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} hitSlop={12} style={styles.closeBtn}>
              <Icon name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Categories Grid */}
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            <View style={styles.grid}>
              {categories.map((cat) => {
                const isSelected = selectedCat === cat.label;
                const catStyle = getCategoryStyle(cat.label, isDark);

                return (
                  <TouchableOpacity
                    key={cat.label}
                    onPress={() => {
                      haptics.selection();
                      setSelectedCat(cat.label);
                    }}
                    style={[
                      styles.categoryCard,
                      {
                        backgroundColor: isSelected ? catStyle.backgroundColor : theme.surface,
                        borderColor: isSelected ? catStyle.color : "transparent",
                      },
                    ]}
                  >
                    <Icon
                      name={cat.icon}
                      size={24}
                      color={isSelected ? catStyle.color : theme.icon}
                    />
                    <Text
                      style={[
                        styles.catLabel,
                        {
                          color: isSelected ? catStyle.color : theme.textPrimary,
                          fontWeight: isSelected ? "700" : "500",
                        },
                      ]}
                      numberOfLines={2}
                    >
                      {categoryLabel(t, cat.label)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          {/* Confirm Button */}
          <View style={styles.footer}>
            <TouchableOpacity
              onPress={() => {
                haptics.successNotification();
                onConfirm(categories.some((entry) => entry.label === selectedCat) ? selectedCat : "Miscellaneous");
              }}
              style={[styles.confirmBtn, { backgroundColor: theme.brandPrimary }]}
            >
              <Text style={styles.confirmBtnText}>{t("applyCategory")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  sheetContainer: {
    maxHeight: "75%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  list: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  categoryCard: {
    width: "31%",
    borderRadius: 14,
    borderWidth: 1.5,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  catLabel: {
    fontSize: 12,
    marginTop: 6,
    textAlign: "center",
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  confirmBtn: {
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});

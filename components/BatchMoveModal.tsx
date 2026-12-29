import { useI18n } from "@/lib/i18n/provider";
// components/BatchMoveModal.tsx
import React, { useEffect, useState } from "react";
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
import { listLocationsWithMeta, type LocationWithMeta } from "@/lib/locationsRepo";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

type BatchMoveModalProps = {
  visible: boolean;
  selectedCount: number;
  onClose: () => void;
  onConfirm: (targetLocationId: string | null) => void;
};

export default function BatchMoveModal({
  visible,
  selectedCount,
  onClose,
  onConfirm,
}: BatchMoveModalProps) {
  const { t, count } = useI18n();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const [locations, setLocations] = useState<LocationWithMeta[]>([]);
  const [selectedLocId, setSelectedLocId] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      listLocationsWithMeta("personal")
        .then(setLocations)
        .catch((err) => console.error("Failed to load locations for move:", err));
    }
  }, [visible]);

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
                {t("moveItems", { items: count("items", selectedCount) })}
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                {t("chooseDestination")}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} hitSlop={12} style={styles.closeBtn}>
              <Icon name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Location choices list */}
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {/* No Location / Unassigned option */}
            <TouchableOpacity
              onPress={() => {
                haptics.selection();
                setSelectedLocId(null);
              }}
              style={[
                styles.locationItem,
                {
                  backgroundColor: selectedLocId === null ? theme.brandPrimaryMuted : theme.surface,
                  borderColor: selectedLocId === null ? theme.brandPrimary : "transparent",
                },
              ]}
            >
              <View style={[styles.locIconBox, { backgroundColor: theme.surfaceHover }]}>
                <Icon name="cube-outline" size={20} color={theme.brandPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.locName, { color: theme.textPrimary }]}>
                  {t("unassignedOption")}
                </Text>
                <Text style={[styles.locPath, { color: theme.textMuted }]}>
                  {t("unassignItems")}
                </Text>
              </View>
              {selectedLocId === null && (
                <Icon name="checkmark-circle" size={20} color={theme.brandPrimary} />
              )}
            </TouchableOpacity>

            {/* List of locations */}
            {locations.map((loc) => {
              const isSelected = selectedLocId === loc.id;
              return (
                <TouchableOpacity
                  key={loc.id}
                  onPress={() => {
                    haptics.selection();
                    setSelectedLocId(loc.id);
                  }}
                  style={[
                    styles.locationItem,
                    {
                      backgroundColor: isSelected ? theme.brandPrimaryMuted : theme.surface,
                      borderColor: isSelected ? theme.brandPrimary : "transparent",
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.locIconBox,
                      { backgroundColor: loc.color ? `${loc.color}20` : theme.surfaceHover },
                    ]}
                  >
                    <Icon
                      name={(loc.icon as any) || "folder-outline"}
                      size={20}
                      color={loc.color || theme.brandPrimary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.locName, { color: theme.textPrimary }]}>
                      {loc.name}
                    </Text>
                    {loc.breadcrumb ? (
                      <Text style={[styles.locPath, { color: theme.textMuted }]}>
                        {loc.breadcrumb}
                      </Text>
                    ) : null}
                  </View>
                  {isSelected && (
                    <Icon name="checkmark-circle" size={20} color={theme.brandPrimary} />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Confirm Button */}
          <View style={styles.footer}>
            <TouchableOpacity
              onPress={() => {
                haptics.successNotification();
                onConfirm(selectedLocId);
              }}
              style={[styles.confirmBtn, { backgroundColor: theme.brandPrimary }]}
            >
              <Text style={styles.confirmBtnText}>{t("applyMove")}</Text>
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
    paddingTop: 12,
  },
  locationItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    marginBottom: 8,
    gap: 12,
  },
  locIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  locName: {
    fontSize: 15,
    fontWeight: "600",
  },
  locPath: {
    fontSize: 12,
    marginTop: 2,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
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

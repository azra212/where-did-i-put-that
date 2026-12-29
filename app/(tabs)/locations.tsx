import { locationColorLabel, locationIconLabel } from "@/lib/i18n/locationOptions";
import { errorMessage } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
// app/(tabs)/locations.tsx
import React, { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { haptics } from "@/lib/haptics";
import EmptyState from "@/components/EmptyState";

import {
  createLocation,
  deleteLocation,
  listLocationsWithMeta,
  updateLocation,
  type LocationWithMeta,
} from "@/lib/locationsRepo";

const LOCATION_ICONS = [
  "folder-outline",
  "home-outline",
  "cube-outline",
  "archive-outline",
  "briefcase-outline",
  "file-tray-full-outline",
  "construct-outline",
  "shirt-outline",
  "car-outline",
  "gift-outline",
];

const LOCATION_COLORS = [
  "#4F8A8B",
  "#3B82F6",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#8B5CF6",
  "#64748B",
];

/** Shared form state for create/edit modals */
type LocationFormState = {
  name: string;
  description: string;
  parentId: string | null;
  icon: string;
  color: string;
};

const DEFAULT_FORM: LocationFormState = {
  name: "",
  description: "",
  parentId: null,
  icon: "folder-outline",
  color: "#4F8A8B",
};

export default function LocationsScreen() {
  const { t, count, alert } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const [locations, setLocations] = useState<LocationWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Create modal
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [createForm, setCreateForm] = useState<LocationFormState>(DEFAULT_FORM);

  // Edit modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingLocation, setEditingLocation] = useState<LocationWithMeta | null>(null);
  const [editForm, setEditForm] = useState<LocationFormState>(DEFAULT_FORM);

  const loadLocations = useCallback(async () => {
    try {
      setLoading(true);
      const data = await listLocationsWithMeta("personal");
      setLocations(data);
    } catch (err) {
      console.error("Failed to load locations:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadLocations();
    }, [loadLocations]),
  );

  /** Filtered list based on search query */
  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return locations;
    return locations.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        loc.description?.toLowerCase().includes(q) ||
        loc.breadcrumb?.toLowerCase().includes(q),
    );
  }, [locations, searchQuery]);

  // ─── Create ────────────────────────────────────────────────────────────────

  const openCreateModal = () => {
    setCreateForm(DEFAULT_FORM);
    setCreateModalVisible(true);
  };

  const handleCreate = async () => {
    if (!createForm.name.trim()) return;

    try {
      await createLocation({
        name: createForm.name.trim(),
        description: createForm.description.trim(),
        parentId: createForm.parentId,
        icon: createForm.icon,
        color: createForm.color,
      });
      setCreateModalVisible(false);
      await loadLocations();
    } catch (err) {
      alert(t("error"), errorMessage(t, err, "createLocationFailed"));
    }
  };

  // ─── Edit ──────────────────────────────────────────────────────────────────

  const openEditModal = (loc: LocationWithMeta) => {
    setEditingLocation(loc);
    setEditForm({
      name: loc.name,
      description: loc.description ?? "",
      parentId: loc.parentId,
      icon: loc.icon ?? "folder-outline",
      color: loc.color ?? "#4F8A8B",
    });
    setEditModalVisible(true);
  };

  const handleUpdate = async () => {
    if (!editingLocation || !editForm.name.trim()) return;

    try {
      await updateLocation(editingLocation.id, {
        name: editForm.name.trim(),
        description: editForm.description.trim(),
        parentId: editForm.parentId,
        icon: editForm.icon,
        color: editForm.color,
      });
      setEditModalVisible(false);
      setEditingLocation(null);
      await loadLocations();
    } catch (err) {
      alert(t("error"), errorMessage(t, err, "updateLocationFailed"));
    }
  };

  // ─── Delete ────────────────────────────────────────────────────────────────

  const confirmDelete = (loc: LocationWithMeta) => {
    alert(
      t("deleteLocation"),
      t("deleteLocationPrompt", { name: loc.name }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("delete"),
          style: "destructive",
          onPress: async () => {
            try {
              await deleteLocation(loc.id, true);
              await loadLocations();
            } catch (err) {
              alert(t("error"), errorMessage(t, err, "deleteLocationFailed"));
            }
          },
        },
      ],
    );
  };

  // ─── Shared form renderer ──────────────────────────────────────────────────

  const renderLocationForm = (
    form: LocationFormState,
    setForm: (f: LocationFormState) => void,
    excludeId?: string,
  ) => {
    const availableParents = locations.filter((l) => l.id !== excludeId);

    return (
      <>
        {/* Name */}
        <Text style={styles.label}>{t("locationName")}</Text>
        <TextInput
          accessibilityLabel={t("locationName")}
          value={form.name}
          onChangeText={(v) => setForm({ ...form, name: v })}
          placeholder={t("locationExample")}
          placeholderTextColor="#94A3B8"
          style={styles.input}
        />

        {/* Description */}
        <Text style={styles.label}>{t("locationDescription")}</Text>
        <TextInput
          accessibilityLabel={t("locationDescription")}
          value={form.description}
          onChangeText={(v) => setForm({ ...form, description: v })}
          placeholder={t("placementNotes")}
          placeholderTextColor="#94A3B8"
          style={styles.input}
        />

        {/* Parent Location Picker */}
        <Text style={styles.label}>{t("parentLocation")}</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.parentScroll}
        >
          <Pressable
            onPress={() => setForm({ ...form, parentId: null })}
            style={[
              styles.parentChip,
              form.parentId === null && styles.parentChipActive,
            ]}
          >
            <Text
              style={[
                styles.parentChipText,
                form.parentId === null && styles.parentChipTextActive,
              ]}
            >
              {t("topLevel")}
            </Text>
          </Pressable>

          {availableParents.map((loc) => (
            <Pressable
              key={loc.id}
              onPress={() => setForm({ ...form, parentId: loc.id })}
              style={[
                styles.parentChip,
                form.parentId === loc.id && styles.parentChipActive,
              ]}
            >
              <Text
                style={[
                  styles.parentChipText,
                  form.parentId === loc.id && styles.parentChipTextActive,
                ]}
              >
                {loc.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Icon Selector */}
        <Text style={styles.label}>{t("icon")}</Text>
        <View style={styles.iconGrid}>
          {LOCATION_ICONS.map((iconName) => (
            <Pressable
              key={iconName}
              accessibilityRole="radio"
              accessibilityLabel={locationIconLabel(t, iconName)}
              accessibilityState={{ checked: form.icon === iconName }}
              onPress={() => setForm({ ...form, icon: iconName })}
              style={[
                styles.iconOption,
                form.icon === iconName && styles.iconOptionActive,
              ]}
            >
              <Icon
                name={iconName as any}
                size={22}
                color={form.icon === iconName ? "#4F8A8B" : "#64748B"}
              />
            </Pressable>
          ))}
        </View>

        {/* Color Selector */}
        <Text style={styles.label}>{t("color")}</Text>
        <View style={styles.colorRow}>
          {LOCATION_COLORS.map((col) => (
            <Pressable
              key={col}
              accessibilityRole="radio"
              accessibilityLabel={locationColorLabel(t, col)}
              accessibilityState={{ checked: form.color === col }}
              onPress={() => setForm({ ...form, color: col })}
              style={[
                styles.colorDot,
                { backgroundColor: col },
                form.color === col && styles.colorDotActive,
              ]}
            />
          ))}
        </View>
      </>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.card,
            borderBottomColor: theme.border,
            paddingTop: Math.max(insets.top, 16),
          },
        ]}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>{t("storageLocations")}</Text>
            <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>
              {t("organizeLocations")}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              openCreateModal();
            }}
            style={[styles.addButton, { backgroundColor: theme.brandPrimary }]}
          >
            <Icon name="add" size={20} color="#FFFFFF" />
            <Text style={styles.addButtonText}>{t("add")}</Text>
          </TouchableOpacity>
        </View>

        {/* Search bar */}
        <View
          style={[
            styles.searchRow,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}
        >
          <Icon
            name="search-outline"
            size={16}
            color={theme.textMuted}
            style={{ marginRight: 8 }}
          />
          <TextInput
            accessibilityLabel={t("searchLocations")}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t("searchLocations")}
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {searchQuery.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("clearSearch")}
              onPress={() => {
                haptics.lightImpact();
                setSearchQuery("");
              }}
            >
              <Icon name="close-circle" size={16} color={theme.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Locations List */}
      <FlatList
        data={filteredLocations}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: 100 + insets.bottom },
        ]}
        refreshing={loading}
        onRefresh={loadLocations}
        ListEmptyComponent={
          !loading ? (
            searchQuery ? (
              <EmptyState
                type="search"
                title={t("emptyLocationSearch", { query: searchQuery })}
                subtitle={t("emptySearchHint")}
                onAction={() => {
                  haptics.lightImpact();
                  setSearchQuery("");
                }}
              />
            ) : (
              <EmptyState
                type="location"
                title={t("noLocations")}
                subtitle={t("noLocationsHint")}
                actionLabel={t("firstLocation")}
                onAction={() => {
                  haptics.selection();
                  openCreateModal();
                }}
              />
            )
          ) : null
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              haptics.selection();
              router.push(`/location/${item.id}`);
            }}
            style={({ pressed }) => [
              styles.locationCard,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
              },
              pressed && (isDark ? styles.cardPressedDark : styles.cardPressed),
            ]}
          >
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: `${item.color || theme.brandPrimary}15` },
              ]}
            >
              <Icon
                name={(item.icon as any) || "folder-outline"}
                size={24}
                color={item.color || theme.brandPrimary}
              />
            </View>

            <View style={styles.cardContent}>
              <Text style={[styles.locationName, { color: theme.textPrimary }]} numberOfLines={1}>
                {item.name}
              </Text>
              {item.breadcrumb && item.breadcrumb !== item.name ? (
                <Text style={[styles.breadcrumbText, { color: theme.textMuted }]} numberOfLines={1}>
                  {item.breadcrumb}
                </Text>
              ) : null}
              {item.description ? (
                <Text style={[styles.descText, { color: theme.textSecondary }]} numberOfLines={1}>
                  {item.description}
                </Text>
              ) : null}
            </View>

            <View style={[styles.countBadge, { backgroundColor: theme.surface }]}>
              <Text style={[styles.countText, { color: theme.brandPrimary }]}>{count("items", item.itemCount)}</Text>
            </View>

            {/* Edit button */}
            <Pressable
              onPress={(e) => {
                e?.stopPropagation?.();
                haptics.selection();
                openEditModal(item);
              }}
              accessibilityRole="button"
              accessibilityLabel={t("editLocation")}
              style={styles.editIconBtn}
              hitSlop={8}
            >
              <Icon name="pencil-outline" size={16} color={theme.textMuted} />
            </Pressable>

            <Icon name="chevron-forward" size={18} color={theme.textMuted} style={{ marginLeft: 4 }} />
          </Pressable>
        )}
      />

      {/* ─── Create Location Modal ──────────────────────────────────────────── */}
      <Modal
        visible={createModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("newLocation")}</Text>
              <Pressable onPress={() => setCreateModalVisible(false)} accessibilityRole="button" accessibilityLabel={t("close")}>
                <Icon name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {renderLocationForm(createForm, setCreateForm)}

              <TouchableOpacity
                onPress={handleCreate}
                disabled={!createForm.name.trim()}
                style={[
                  styles.saveButton,
                  !createForm.name.trim() && styles.saveButtonDisabled,
                ]}
              >
                <Text style={styles.saveButtonText}>{t("createLocation")}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ─── Edit Location Modal ────────────────────────────────────────────── */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("editLocation")}</Text>
              <View style={styles.modalHeaderActions}>
                {editingLocation && (
                  <Pressable
                    onPress={() => {
                      setEditModalVisible(false);
                      confirmDelete(editingLocation);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t("deleteLocation")}
                    style={styles.deleteIconBtn}
                  >
                    <Icon name="trash-outline" size={20} color="#EF4444" />
                  </Pressable>
                )}
                <Pressable onPress={() => setEditModalVisible(false)} accessibilityRole="button" accessibilityLabel={t("close")}>
                  <Icon name="close" size={24} color="#64748B" />
                </Pressable>
              </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {renderLocationForm(editForm, setEditForm, editingLocation?.id)}

              <TouchableOpacity
                onPress={handleUpdate}
                disabled={!editForm.name.trim()}
                style={[
                  styles.saveButton,
                  !editForm.name.trim() && styles.saveButtonDisabled,
                ]}
              >
                <Text style={styles.saveButtonText}>{t("saveChanges")}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F7F5",
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E6E4",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.4,
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  addButton: {
    backgroundColor: "#4F8A8B",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 4,
  },
  addButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F3F2",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#0F172A",
    padding: 0,
  },
  listContent: {
    padding: 16,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    marginTop: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },
  locationCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E6E4",
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  cardPressed: {
    backgroundColor: "#F8FAF9",
  },
  cardPressedDark: {
    backgroundColor: "#222527",
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  cardContent: {
    flex: 1,
  },
  locationName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },
  breadcrumbText: {
    fontSize: 12,
    color: "#4F8A8B",
    fontWeight: "500",
    marginTop: 2,
  },
  descText: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  countBadge: {
    backgroundColor: "#F1F3F2",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  countText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748B",
  },
  editIconBtn: {
    padding: 6,
    marginLeft: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: "85%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  modalHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  deleteIconBtn: {
    padding: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#F7F7F5",
    borderWidth: 1,
    borderColor: "#E2E6E4",
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: "#0F172A",
  },
  parentScroll: {
    flexDirection: "row",
    marginBottom: 6,
  },
  parentChip: {
    backgroundColor: "#F1F3F2",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  parentChipActive: {
    backgroundColor: "#4F8A8B",
  },
  parentChipText: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
  },
  parentChipTextActive: {
    color: "#FFFFFF",
  },
  iconGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  iconOption: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E6E4",
    alignItems: "center",
    justifyContent: "center",
  },
  iconOptionActive: {
    borderColor: "#4F8A8B",
    backgroundColor: "#EBF3F3",
  },
  colorRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 4,
  },
  colorDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  colorDotActive: {
    borderWidth: 3,
    borderColor: "#0F172A",
  },
  saveButton: {
    backgroundColor: "#4F8A8B",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    marginBottom: 16,
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});

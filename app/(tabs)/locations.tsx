import { locationColorLabel, locationIconLabel } from "@/lib/i18n/locationOptions";
import { errorMessage } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
// app/(tabs)/locations.tsx
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
import { Colors, getCategoryStyle } from "@/constants/theme";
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
] as const;

const ROOM_ICON_PALETTES: Partial<Record<string, string>> = {
  water: "Electronics",
  bed: "Supplies",
  car: "Sports",
  restaurant: "Kitchen",
  tv: "Electronics",
  briefcase: "Documents",
  cube: "Keepsakes",
};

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
  const labelStyle = [styles.label, { color: theme.textPrimary }];
  const inputStyle = [styles.input, {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    color: theme.textPrimary,
  }];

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
        <Text style={labelStyle}>{t("locationName")}</Text>
        <TextInput
          accessibilityLabel={t("locationName")}
          value={form.name}
          onChangeText={(v) => setForm({ ...form, name: v })}
          placeholder={t("locationExample")}
          placeholderTextColor={theme.textSecondary}
          style={inputStyle}
        />

        {/* Description */}
        <Text style={labelStyle}>{t("locationDescription")}</Text>
        <TextInput
          accessibilityLabel={t("locationDescription")}
          value={form.description}
          onChangeText={(v) => setForm({ ...form, description: v })}
          placeholder={t("placementNotes")}
          placeholderTextColor={theme.textSecondary}
          style={inputStyle}
        />

        {/* Parent Location Picker */}
        <Text style={labelStyle}>{t("parentLocation")}</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.parentScroll}
        >
          <Pressable
            onPress={() => setForm({ ...form, parentId: null })}
            style={[
              styles.parentChip,
              { backgroundColor: theme.surface },
              form.parentId === null && { backgroundColor: theme.brandPrimaryDark },
            ]}
          >
            <Text
              style={[
                styles.parentChipText,
                { color: theme.textSecondary },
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
                { backgroundColor: theme.surface },
                form.parentId === loc.id && { backgroundColor: theme.brandPrimaryDark },
              ]}
            >
              <Text
                style={[
                  styles.parentChipText,
                  { color: theme.textSecondary },
                  form.parentId === loc.id && styles.parentChipTextActive,
                ]}
              >
                {loc.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Icon Selector */}
        <Text style={labelStyle}>{t("icon")}</Text>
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
                { borderColor: theme.border },
                form.icon === iconName && { borderColor: theme.brandPrimary, backgroundColor: theme.brandPrimaryMuted },
              ]}
            >
              <Icon
                name={iconName}
                size={22}
                color={form.icon === iconName ? theme.textPrimary : theme.icon}
              />
            </Pressable>
          ))}
        </View>

        {/* Color Selector */}
        <Text style={labelStyle}>{t("color")}</Text>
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
                form.color === col && { borderWidth: 3, borderColor: theme.textPrimary },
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
          <View style={styles.headerCopy}>
            <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.textPrimary }]}>{t("storageLocations")}</Text>
            <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>
              {t("organizeLocations")}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("addLocation")}
            onPress={() => {
              haptics.selection();
              openCreateModal();
            }}
            style={[styles.addButton, { backgroundColor: theme.brandPrimaryDark }]}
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
            style={styles.searchIcon}
          />
          <TextInput
            accessibilityLabel={t("searchLocations")}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t("searchLocations")}
            placeholderTextColor={theme.textSecondary}
            style={[styles.searchInput, { color: theme.textPrimary }]}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("clearSearch")}
              style={styles.iconButton}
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

      <FlatList
        data={filteredLocations}
        numColumns={2}
        showsVerticalScrollIndicator={false}
        style={styles.grid}
        columnWrapperStyle={styles.gridRow}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: 100 + insets.bottom },
        ]}
        refreshing={loading}
        onRefresh={loadLocations}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator
              accessibilityLabel={t("loadingLocations")}
              style={styles.loading}
              color={theme.brandPrimary}
            />
          ) : (
            searchQuery.trim() ? (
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
          )
        }
        renderItem={({ item }) => {
          const parentPath = item.parentId
            ? item.breadcrumb.slice(0, -(item.name.length + " > ".length))
            : "";
          const countLabel = count("items", item.itemCount);
          const iconName = item.icon as React.ComponentProps<typeof Icon>["name"];
          const preset = ROOM_ICON_PALETTES[item.icon];
          const accent = /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : theme.brandPrimary;
          const iconSurface = preset && accent === DEFAULT_FORM.color
            ? getCategoryStyle(preset, isDark).backgroundColor
            : `${accent}${isDark ? "35" : "1F"}`;

          return (
            <View style={styles.gridCell}>
              <View style={[styles.locationCard, { borderColor: theme.border, backgroundColor: theme.card }]}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={[item.name, parentPath, item.description, countLabel].filter(Boolean).join(", ")}
                  activeOpacity={0.72}
                  onPress={() => {
                    haptics.selection();
                    router.push(`/location/${item.id}`);
                  }}
                  style={styles.cardContent}
                >
                  <View style={[styles.iconContainer, { backgroundColor: iconSurface }]}>
                    <Icon
                      name={Object.prototype.hasOwnProperty.call(Icon.glyphMap, iconName) ? iconName : "folder-outline"}
                      size={22}
                      color={theme.textPrimary}
                    />
                  </View>
                  <Text style={[styles.locationName, { color: theme.textPrimary }]} numberOfLines={2}>
                    {item.name}
                  </Text>
                  {!!parentPath && (
                    <View style={styles.pathRow}>
                      <Icon name="git-branch-outline" color={theme.icon} size={12} />
                      <Text style={[styles.cardDetail, { color: theme.textSecondary }]} numberOfLines={1} ellipsizeMode="middle">
                        {parentPath}
                      </Text>
                    </View>
                  )}
                  {!!item.description && (
                    <Text style={[styles.cardDetail, { color: theme.textSecondary }]} numberOfLines={1}>
                      {item.description}
                    </Text>
                  )}
                  <View style={styles.cardFooter}>
                    <Text style={[styles.countText, { color: theme.badgeText }]}>{countLabel}</Text>
                    <View style={[styles.openIcon, { backgroundColor: theme.surface }]}>
                      <Icon name="chevron-forward" size={14} color={theme.icon} />
                    </View>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t("editNamedLocation", { name: item.name })}
                  activeOpacity={0.6}
                  onPress={() => {
                    haptics.selection();
                    openEditModal(item);
                  }}
                  style={[styles.iconButton, styles.editIconBtn]}
                >
                  <Icon name="pencil-outline" size={16} color={theme.icon} />
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />

      {/* ─── Create Location Modal ──────────────────────────────────────────── */}
      <Modal
        visible={createModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View accessibilityViewIsModal style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <Text accessibilityRole="header" style={[styles.modalTitle, { color: theme.textPrimary }]}>{t("newLocation")}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("close")}
                style={styles.iconButton}
                onPress={() => setCreateModalVisible(false)}
              >
                <Icon name="close" size={24} color={theme.icon} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {renderLocationForm(createForm, setCreateForm)}

              <TouchableOpacity
                onPress={handleCreate}
                disabled={!createForm.name.trim()}
                style={[
                  styles.saveButton,
                  { backgroundColor: theme.brandPrimaryDark },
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
          <View accessibilityViewIsModal style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <Text accessibilityRole="header" style={[styles.modalTitle, { color: theme.textPrimary }]}>{t("editLocation")}</Text>
              <View style={styles.modalHeaderActions}>
                {editingLocation && (
                  <Pressable
                    onPress={() => {
                      setEditModalVisible(false);
                      confirmDelete(editingLocation);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t("deleteLocation")}
                    style={styles.iconButton}
                  >
                    <Icon name="trash-outline" size={20} color={theme.danger} />
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("close")}
                  style={styles.iconButton}
                  onPress={() => setEditModalVisible(false)}
                >
                  <Icon name="close" size={24} color={theme.icon} />
                </Pressable>
              </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {renderLocationForm(editForm, setEditForm, editingLocation?.id)}

              <TouchableOpacity
                onPress={handleUpdate}
                disabled={!editForm.name.trim()}
                style={[
                  styles.saveButton,
                  { backgroundColor: theme.brandPrimaryDark },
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
  headerCopy: {
    flex: 1,
    marginEnd: 8,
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
    minHeight: 48,
    borderRadius: 24,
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
    borderWidth: 1,
    paddingStart: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#0F172A",
    minHeight: 48,
    paddingEnd: 12,
  },
  searchIcon: {
    marginEnd: 8,
  },
  grid: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  listContent: {
    paddingTop: 16,
    paddingHorizontal: 10,
  },
  gridRow: {
    marginBottom: 10,
  },
  gridCell: {
    width: "50%",
    paddingHorizontal: 5,
  },
  loading: {
    marginTop: 32,
  },
  locationCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },
  cardContent: {
    flexGrow: 1,
    minHeight: 132,
    paddingHorizontal: 12,
    paddingTop: 11,
    paddingBottom: 9,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  locationName: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  pathRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
    gap: 4,
  },
  cardDetail: {
    fontSize: 12,
    flexShrink: 1,
    marginTop: 2,
  },
  cardFooter: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 5,
    paddingTop: 7,
  },
  countText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "600",
    paddingBottom: 4,
  },
  openIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  editIconBtn: {
    position: "absolute",
    top: 4,
    end: 4,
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
    flexShrink: 1,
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
  colorRow: {
    flexDirection: "row",
    gap: 12,
    flexWrap: "wrap",
    marginTop: 4,
  },
  colorDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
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

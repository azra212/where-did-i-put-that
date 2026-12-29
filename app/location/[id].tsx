import { locationColorLabel, locationIconLabel } from "@/lib/i18n/locationOptions";
import { errorMessage } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
// app/location/[id].tsx
import QRCode from "react-native-qrcode-svg";
import { isLocalBeta } from "@/lib/localBeta";
import React, { useCallback, useState } from "react";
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
import { useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import ScreenHeader from "@/components/ScreenHeader";
import ItemCard from "@/components/ItemCard";
import ItemCardSkeleton, { ItemCardSkeletonList } from "@/components/ItemCardSkeleton";
import EmptyState from "@/components/EmptyState";
import ItemDetailModal from "@/components/ItemDetailModal";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { haptics } from "@/lib/haptics";
import {
  deleteLocation,
  getChildLocations,
  getLocationById,
  listLocations,
  updateLocation,
  buildBreadcrumb,
  type Location,
  type LocationWithMeta,
} from "@/lib/locationsRepo";
import { deleteItem, duplicateItem, listItems, toggleFavorite, type Item } from "@/lib/itemsRepo";
import { formatLocationQrUri, printStorageLabel, shareStorageLabelPdf } from "@/lib/qrService";
import { useEntitlements } from "@/lib/entitlements";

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

export default function LocationDetailScreen() {
  const { t, count, locale, alert } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isPro } = useEntitlements();

  const [location, setLocation] = useState<Location | null>(null);
  const [allLocations, setAllLocations] = useState<Location[]>([]);
  const [breadcrumb, setBreadcrumb] = useState<string>("");
  const [subLocations, setSubLocations] = useState<LocationWithMeta[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit Modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editParentId, setEditParentId] = useState<string | null>(null);
  const [editIcon, setEditIcon] = useState("folder-outline");
  const [editColor, setEditColor] = useState("#4F8A8B");

  // QR Modal
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [printing, setPrinting] = useState(false);

  // Quick View Modal
  const [viewItemId, setViewItemId] = useState<string | null>(null);

  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const [loc, allLocs, childLocs, locItems] = await Promise.all([
        getLocationById(id),
        listLocations("personal"),
        getChildLocations(id, "personal"),
        listItems({ locationId: id, scope: "personal" }),
      ]);

      setLocation(null);
      if (loc && (!isLocalBeta || loc.scope === "personal")) {
        setLocation(loc);
        setAllLocations(allLocs);
        setBreadcrumb(buildBreadcrumb(loc.id, allLocs));
        setSubLocations(childLocs);
        setItems(locItems);
      }
    } catch (err) {
      console.error("Failed to load location details:", err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const handlePrintLabel = async () => {
    if (!location) return;
    if (!isPro) {
      alert(
        t("proFeature"),
        t("printProMessage"),
        [
          { text: t("viewPlans"), onPress: () => router.push("/paywall") },
          { text: t("cancel"), style: "cancel" },
        ],
      );
      return;
    }

    try {
      setPrinting(true);
      const qrPayload = formatLocationQrUri(location);
      await printStorageLabel({
        locationName: location.name,
        breadcrumb,
        qrPayload,
        locale,
      });
    } catch (err) {
      alert(t("printNotice"), errorMessage(t, err, "printFailed"));
    } finally {
      setPrinting(false);
    }
  };

  const handleShareLabelPdf = async () => {
    if (!location) return;
    if (!isPro) {
      alert(
        t("proFeature"),
        t("pdfProMessage"),
        [
          { text: t("viewPlans"), onPress: () => router.push("/paywall") },
          { text: t("cancel"), style: "cancel" },
        ],
      );
      return;
    }

    try {
      setPrinting(true);
      const qrPayload = formatLocationQrUri(location);
      await shareStorageLabelPdf({
        locationName: location.name,
        breadcrumb,
        qrPayload,
        locale,
      });
    } catch (err) {
      alert(t("pdfNotice"), errorMessage(t, err, "pdfFailed"));
    } finally {
      setPrinting(false);
    }
  };

  const openEditModal = () => {
    if (!location) return;
    setEditName(location.name);
    setEditDesc(location.description || "");
    setEditParentId(location.parentId);
    setEditIcon(location.icon || "folder-outline");
    setEditColor(location.color || "#4F8A8B");
    setEditModalVisible(true);
  };

  const handleUpdate = async () => {
    if (!location || !editName.trim()) return;
    try {
      await updateLocation(location.id, {
        name: editName.trim(),
        description: editDesc.trim(),
        parentId: editParentId,
        icon: editIcon,
        color: editColor,
      });
      setEditModalVisible(false);
      await loadData();
    } catch (err) {
      alert(t("error"), errorMessage(t, err, "updateLocationFailed"));
    }
  };

  const confirmDelete = () => {
    if (!location) return;
    alert(
      t("deleteLocationQuestion"),
      t("deleteLocationPrompt", { name: location.name }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("delete"),
          style: "destructive",
          onPress: async () => {
            await deleteLocation(location.id, true);
            router.back();
          },
        },
      ],
    );
  };

  const handleDuplicate = (itemId: string) => {
    const target = items.find((i) => i.id === itemId);
    if (!target) return;

    alert(
      t("duplicateItemQuestion"),
      t("duplicateHerePrompt", { name: target.name }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("duplicateAndEdit"),
          onPress: async () => {
            try {
              const cloned = await duplicateItem(itemId, locale);
              await loadData();
              router.push(`/edit-item/${cloned.id}`);
            } catch (err) {
              alert(t("duplicationError"), errorMessage(t, err, "duplicateFailed"));
            }
          },
        },
      ],
    );
  };

  const handleDeleteItem = (itemId: string) => {
    const target = items.find((i) => i.id === itemId);
    if (!target) return;

    alert(
      t("deleteItemQuestion"),
      t("deleteItemPrompt", { name: target.name }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("delete"),
          style: "destructive",
          onPress: async () => {
            try {
              await deleteItem(itemId);
              await loadData();
            } catch (err) {
              alert(t("deleteError"), errorMessage(t, err, "deleteFailed"));
            }
          },
        },
      ],
    );
  };

  if (loading && !location) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <ScreenHeader screenName={t("loadingLocation")} backButton />
        <View style={{ padding: 16 }}>
          <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={{ height: 60, backgroundColor: theme.surface, borderRadius: 12 }} />
          </View>
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>{t("storedItems")}</Text>
          <ItemCardSkeletonList count={3} />
        </View>
      </View>
    );
  }

  if (!location) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={[styles.notFoundText, { color: theme.textPrimary }]}>{t("locationNotFound")}</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>{t("back")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenHeader screenName={location.name} backButton />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 60 + insets.bottom },
        ]}
      >
        {/* Location Info Banner */}
        <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.infoHeader}>
            <View
              style={[
                styles.iconWrap,
                { backgroundColor: `${location.color || theme.brandPrimary}15` },
              ]}
            >
              <Icon
                name={(location.icon as any) || "folder-outline"}
                size={28}
                color={location.color || theme.brandPrimary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.titleText, { color: theme.textPrimary }]}>{location.name}</Text>
              {breadcrumb ? (
                <Text style={[styles.breadcrumbText, { color: theme.textMuted }]}>{breadcrumb}</Text>
              ) : null}
            </View>
          </View>

          {location.description ? (
            <Text style={[styles.descText, { color: theme.textSecondary }]}>{location.description}</Text>
          ) : null}

          {/* Action Row: Print QR Label, Edit & Delete */}
          <View style={[styles.actionRow, { borderTopColor: theme.borderSubtle }]}>
            <TouchableOpacity
              onPress={() => {
                haptics.selection();
                setQrModalVisible(true);
              }}
              style={[styles.qrButton, { backgroundColor: theme.brandPrimary }]}
            >
              <Icon name="qr-code-outline" size={18} color="#FFFFFF" />
              <Text style={styles.qrButtonText}>{t("qrLabel")}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                haptics.selection();
                openEditModal();
              }}
              accessibilityRole="button"
              accessibilityLabel={t("editLocation")}
              style={[styles.editButton, { backgroundColor: theme.surface }]}
            >
              <Icon name="pencil-outline" size={18} color={theme.brandPrimary} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                haptics.warningNotification();
                confirmDelete();
              }}
              accessibilityRole="button"
              accessibilityLabel={t("deleteLocation")}
              style={[styles.deleteButton, { backgroundColor: isDark ? "#381515" : "#FEE2E2" }]}
            >
              <Icon name="trash-outline" size={18} color={theme.danger} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Sub-locations if any */}
        {subLocations.length > 0 && (
          <View style={{ marginBottom: 16 }}>
            <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
              {t("subLocationsCount", { count: subLocations.length })}
            </Text>
            {subLocations.map((sub) => (
              <Pressable
                key={sub.id}
                onPress={() => {
                  haptics.selection();
                  router.push(`/location/${sub.id}`);
                }}
                style={[
                  styles.subCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <Icon
                  name={(sub.icon as any) || "folder-outline"}
                  size={20}
                  color={sub.color || theme.brandPrimary}
                />
                <Text style={[styles.subTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                  {sub.name}
                </Text>
                <Text style={[styles.subCount, { color: theme.textMuted }]}>{count("items", sub.itemCount)}</Text>
                <Icon name="chevron-forward" size={16} color={theme.textMuted} />
              </Pressable>
            ))}
          </View>
        )}

        {/* Contained Items */}
        <View style={styles.itemsHeaderRow}>
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
            {t("storedItemsCount", { count: items.length })}
          </Text>
          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              router.push({
                pathname: "/add-item",
                params: { locationId: location.id },
              });
            }}
            style={styles.addItemShortcut}
          >
            <Icon name="add" size={16} color={theme.brandPrimary} />
            <Text style={[styles.addItemShortcutText, { color: theme.brandPrimary }]}>{t("addHere")}</Text>
          </TouchableOpacity>
        </View>

        {items.length === 0 ? (
          <EmptyState
            type="location"
            title={t("emptyContainer")}
            subtitle={t("noAssignedItems")}
            actionLabel={t("addHereAction")}
            onAction={() => {
              haptics.selection();
              router.push({
                pathname: "/add-item",
                params: { locationId: location.id },
              });
            }}
          />
        ) : (
          items.map((it) => (
            <ItemCard
              key={it.id}
              id={it.id}
              title={it.name}
              description={it.description}
              location={it.location || breadcrumb}
              category={it.category}
              tags={it.tags}
              isFavorite={it.isFavorite}
              coverPhotoUri={it.coverPhotoUri}
              photoCount={it.photoCount}
              datetime={it.createdAt}
              onPress={(itemId) => setViewItemId(itemId)}
              onEdit={(itemId) => router.push(`/edit-item/${itemId}`)}
              onDuplicate={handleDuplicate}
              onDelete={handleDeleteItem}
              onToggleFavorite={async (itemId) => {
                await toggleFavorite(itemId);
                await loadData();
              }}
            />
          ))
        )}
      </ScrollView>

      {/* Item Quick-View Modal */}
      <ItemDetailModal
        itemId={viewItemId}
        visible={viewItemId !== null}
        onClose={() => setViewItemId(null)}
        onEdit={(id) => {
          setViewItemId(null);
          router.push(`/edit-item/${id}`);
        }}
        onDelete={(id) => {
          setViewItemId(null);
          handleDeleteItem(id);
        }}
        onDuplicate={handleDuplicate}
        onToggleFavorite={async (id) => {
          await toggleFavorite(id);
          await loadData();
        }}
      />

      {/* QR Label Modal */}
      <Modal
        visible={qrModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setQrModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>{t("storageBoxLabel")}</Text>
              <Pressable onPress={() => setQrModalVisible(false)} accessibilityRole="button" accessibilityLabel={t("close")}>
                <Icon name="close" size={24} color={theme.textMuted} />
              </Pressable>
            </View>

            {/* Label Preview Card */}
            <View style={[styles.labelPreview, { backgroundColor: "#FFFFFF", borderColor: "#E2E6E4" }]}>
              <View style={styles.labelPreviewHeader}>
                <Text style={styles.labelBrand}>WHERE IS IT?</Text>
                <Text style={styles.labelTagline}>{t("tagline")}</Text>
              </View>

              <View style={styles.labelBody}>
                <View style={styles.qrPlaceholder} accessible accessibilityRole="image" accessibilityLabel={t("qrLabel")}>
                  <QRCode value={formatLocationQrUri(location)} size={70} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.labelLocName, { color: "#0F172A" }]}>{location.name}</Text>
                  {breadcrumb ? (
                    <Text style={styles.labelLocPath} numberOfLines={2}>
                      {breadcrumb}
                    </Text>
                  ) : null}
                  <Text style={styles.labelScanHint}>{t("scanWithApp")}</Text>
                </View>
              </View>
            </View>

            <Text style={[styles.labelDescription, { color: theme.textSecondary }]}>
              {isLocalBeta
                ? t("qrBetaNote")
                : t("qrLabelNote")}
            </Text>

            {!isLocalBeta && (
              <View style={styles.qrActionRow}>
                <TouchableOpacity
                  onPress={handlePrintLabel}
                  disabled={printing}
                  style={[styles.printButton, { backgroundColor: theme.brandPrimary }]}
                >
                  <Icon name="print-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.printButtonText}>{t("printLabel")}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleShareLabelPdf}
                  disabled={printing}
                  style={[styles.sharePdfButton, { borderColor: theme.brandPrimary }]}
                >
                  <Icon name="share-outline" size={18} color={theme.brandPrimary} />
                  <Text style={[styles.sharePdfButtonText, { color: theme.brandPrimary }]}>{t("exportPdf")}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
      {/* Edit Location Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>{t("editLocation")}</Text>
              <Pressable onPress={() => setEditModalVisible(false)} accessibilityRole="button" accessibilityLabel={t("close")}>
                <Icon name="close" size={24} color={theme.textMuted} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Name */}
              <Text style={[styles.label, { color: theme.textSecondary }]}>{t("locationName")}</Text>
              <TextInput
                accessibilityLabel={t("locationName")}
                value={editName}
                onChangeText={setEditName}
                placeholder={t("shortLocationExample")}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />

              {/* Description */}
              <Text style={[styles.label, { color: theme.textSecondary }]}>{t("locationDescription")}</Text>
              <TextInput
                accessibilityLabel={t("locationDescription")}
                value={editDesc}
                onChangeText={setEditDesc}
                placeholder={t("placementNotes")}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />

              {/* Parent Location Picker */}
              <Text style={styles.label}>{t("parentLocation")}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.parentScroll}
              >
                <Pressable
                  onPress={() => setEditParentId(null)}
                  style={[
                    styles.parentChip,
                    editParentId === null && styles.parentChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.parentChipText,
                      editParentId === null && styles.parentChipTextActive,
                    ]}
                  >
                    {t("topLevel")}
                  </Text>
                </Pressable>

                {allLocations
                  .filter((l) => l.id !== location.id)
                  .map((loc) => (
                    <Pressable
                      key={loc.id}
                      onPress={() => setEditParentId(loc.id)}
                      style={[
                        styles.parentChip,
                        editParentId === loc.id && styles.parentChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.parentChipText,
                          editParentId === loc.id && styles.parentChipTextActive,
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
                    accessibilityState={{ checked: editIcon === iconName }}
                    onPress={() => setEditIcon(iconName)}
                    style={[
                      styles.iconOption,
                      editIcon === iconName && styles.iconOptionActive,
                    ]}
                  >
                    <Icon
                      name={iconName as any}
                      size={22}
                      color={editIcon === iconName ? "#4F8A8B" : "#64748B"}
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
                    accessibilityState={{ checked: editColor === col }}
                    onPress={() => setEditColor(col)}
                    style={[
                      styles.colorDot,
                      { backgroundColor: col },
                      editColor === col && styles.colorDotActive,
                    ]}
                  />
                ))}
              </View>

              <TouchableOpacity
                onPress={handleUpdate}
                disabled={!editName.trim()}
                style={[
                  styles.saveButton,
                  !editName.trim() && styles.saveButtonDisabled,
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
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F7F7F5",
  },
  notFoundText: {
    fontSize: 16,
    color: "#64748B",
    marginBottom: 12,
  },
  backBtn: {
    backgroundColor: "#4F8A8B",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  content: {
    padding: 16,
  },
  infoCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E6E4",
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  infoHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  titleText: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
  },
  breadcrumbText: {
    fontSize: 12,
    color: "#4F8A8B",
    fontWeight: "600",
    marginTop: 2,
  },
  descText: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 10,
    lineHeight: 18,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#F1F3F2",
  },
  qrButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#4F8A8B",
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  qrButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  editButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#EBF3F3",
    alignItems: "center",
    justifyContent: "center",
  },
  deleteButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 1,
    marginBottom: 8,
    marginLeft: 4,
  },
  subCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E6E4",
    padding: 12,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  subTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    flex: 1,
  },
  subCount: {
    fontSize: 11,
    color: "#64748B",
  },
  itemsHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  addItemShortcut: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  addItemShortcutText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#4F8A8B",
  },
  emptyItemsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E6E4",
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyItemsTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 8,
  },
  emptyItemsSubtitle: {
    fontSize: 12,
    color: "#64748B",
    textAlign: "center",
    marginTop: 4,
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
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  labelPreview: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#E2E6E4",
    padding: 16,
    marginVertical: 12,
  },
  labelPreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E6E4",
    paddingBottom: 6,
    marginBottom: 10,
  },
  labelBrand: {
    fontSize: 14,
    fontWeight: "800",
    color: "#4F8A8B",
    letterSpacing: -0.5,
  },
  labelTagline: {
    fontSize: 9,
    color: "#64748B",
  },
  labelBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  qrPlaceholder: {
    width: 70,
    height: 70,
    backgroundColor: "#F1F3F2",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  labelLocName: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  labelLocPath: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  labelScanHint: {
    fontSize: 9,
    color: "#4F8A8B",
    fontWeight: "700",
    textTransform: "uppercase",
    marginTop: 6,
  },
  labelDescription: {
    fontSize: 12,
    color: "#64748B",
    lineHeight: 17,
    marginBottom: 16,
  },
  qrActionRow: {
    flexDirection: "row",
    gap: 10,
  },
  printButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#4F8A8B",
    borderRadius: 12,
    paddingVertical: 14,
    gap: 6,
  },
  printButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  sharePdfButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EBF3F3",
    borderRadius: 12,
    paddingVertical: 14,
    gap: 6,
  },
  sharePdfButtonText: {
    color: "#4F8A8B",
    fontSize: 14,
    fontWeight: "700",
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

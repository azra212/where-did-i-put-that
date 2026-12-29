import { errorMessage } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { isLocalBeta } from "@/lib/localBeta";
// app/edit-item/[id].tsx
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import ScreenHeader from "@/components/ScreenHeader";
import { deleteItem, duplicateItem, getItemById, updateItem, type ItemWithPhotos } from "@/lib/itemsRepo";
import { listLocationsWithMeta, type LocationWithMeta } from "@/lib/locationsRepo";
import { categoryLabel, ITEM_CATEGORIES } from "@/lib/categories";
import { listItemCategories, type ItemCategory } from "@/lib/categoriesRepo";
import { savePhotoLocally, removePhoto, setCoverPhoto } from "@/lib/photoService";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

export default function EditItemScreen() {
  const { t, locale, alert } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [item, setItem] = useState<ItemWithPhotos | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [placeDetail, setPlaceDetail] = useState("");
  const [category, setCategory] = useState("Miscellaneous");
  const [categories, setCategories] = useState<ItemCategory[]>([...ITEM_CATEGORIES]);
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [isFavorite, setIsFavorite] = useState(false);
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
  const [locations, setLocations] = useState<LocationWithMeta[]>([]);

  useEffect(() => {
    async function loadItemData() {
      if (!id) return;
      try {
        setLoading(true);
        const [loadedItem, locs] = await Promise.all([
          getItemById(id),
          listLocationsWithMeta("personal"),
        ]);

        setLocations(locs);

        setItem(null);
        if (loadedItem && (!isLocalBeta || loadedItem.scope === "personal")) {
          setItem(loadedItem);
          setName(loadedItem.name);
          setDescription(loadedItem.description || "");
          setPlaceDetail(loadedItem.location || "");
          setCategory(loadedItem.category || "Miscellaneous");
          try {
            setCategories(await listItemCategories(loadedItem.scope, loadedItem.householdId));
          } catch (error) {
            console.warn("Could not load item categories:", error);
          }
          setTags(loadedItem.tags || []);
          setIsFavorite(loadedItem.isFavorite);
          setSelectedLocationId(loadedItem.locationId);
        }
      } catch (err) {
        console.error("Failed to load item:", err);
      } finally {
        setLoading(false);
      }
    }
    loadItemData();
  }, [id]);

  // Photo handlers
  const handleTakePhoto = async () => {
    if (!id) return;
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        alert(t("cameraPermissionTitle"), t("cameraPhotoPermission"));
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        await savePhotoLocally(result.assets[0].uri, id, item?.photos.length === 0);
        const refreshed = await getItemById(id);
        setItem(refreshed);
      }
    } catch (err) {
      console.warn("Could not save photo:", err);
    }
  };

  const handlePickPhoto = async () => {
    if (!id) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        await savePhotoLocally(result.assets[0].uri, id, item?.photos.length === 0);
        const refreshed = await getItemById(id);
        setItem(refreshed);
      }
    } catch (err) {
      console.warn("Could not pick photo:", err);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!item) return;
    const target = item.photos.find((p) => p.id === photoId);
    if (!target) return;

    try {
      await removePhoto(target);
      const refreshed = await getItemById(item.id);
      setItem(refreshed);
    } catch (err) {
      console.error("Failed to delete photo:", err);
    }
  };

  const handleMakeCover = async (photoId: string) => {
    if (!item) return;
    try {
      await setCoverPhoto(item.id, photoId);
      const refreshed = await getItemById(item.id);
      setItem(refreshed);
    } catch (err) {
      console.error("Failed to set cover photo:", err);
    }
  };

  // Tag management
  const handleAddTag = () => {
    const trimmed = tagInput.trim().replace(/^#/, "");
    if (trimmed && !tags.includes(trimmed)) {
      setTags((prev) => [...prev, trimmed]);
      setTagInput("");
    }
  };

  const handleRemoveTag = (t: string) => {
    setTags((prev) => prev.filter((tag) => tag !== t));
  };

  // Save changes
  const handleSave = async () => {
    if (!id || !name.trim()) return;
    try {
      setSaving(true);
      await updateItem(id, {
        name: name.trim(),
        description: description.trim(),
        location: placeDetail.trim(),
        category,
        tags,
        isFavorite,
        locationId: selectedLocationId,
      });
      router.back();
    } catch (err) {
      alert(t("updateError"), errorMessage(t, err, "updateItemFailed"));
    } finally {
      setSaving(false);
    }
  };

  // Duplicate item
  const handleDuplicateItem = () => {
    if (!id || !item) return;
    alert(
      t("duplicateItemQuestion"),
      t("duplicateItemPrompt", { name: item.name }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("duplicate"),
          onPress: async () => {
            try {
              setSaving(true);
              const cloned = await duplicateItem(id, locale);
              router.replace(`/edit-item/${cloned.id}`);
            } catch (err) {
              alert(t("duplicationError"), errorMessage(t, err, "duplicateFailed"));
            } finally {
              setSaving(false);
            }
          },
        },
      ],
    );
  };

  // Delete item
  const handleDeleteItem = () => {
    if (!id || !item) return;
    alert(t("deleteItemQuestion"), t("deleteItemPrompt", { name: item.name }), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("delete"),
        style: "destructive",
        onPress: async () => {
          await deleteItem(id);
          router.back();
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.brandPrimary} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={[styles.notFoundText, { color: theme.textPrimary }]}>{t("itemNotFound")}</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>{t("back")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenHeader screenName={t("editItem")} backButton />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: 130 + insets.bottom },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Photos */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t("photos")}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.photosScroll}
          >
            <TouchableOpacity
              onPress={handleTakePhoto}
              style={[styles.photoActionButton, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Icon name="camera" size={24} color={theme.brandPrimary} />
              <Text style={[styles.photoActionText, { color: theme.brandPrimary }]}>{t("takePhoto")}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handlePickPhoto}
              style={[styles.photoActionButton, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Icon name="images-outline" size={24} color={theme.textMuted} />
              <Text style={[styles.photoActionText, { color: theme.textSecondary }]}>{t("gallery")}</Text>
            </TouchableOpacity>

            {item.photos.map((photo) => (
              <View key={photo.id} style={styles.thumbWrapper}>
                <Image source={{ uri: photo.localUri }} style={styles.thumbImage} />
                {photo.isCover ? (
                  <View style={styles.coverBadge}>
                    <Text style={styles.coverBadgeText}>{t("cover")}</Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => handleMakeCover(photo.id)}
                    style={styles.makeCoverBadge}
                  >
                    <Text style={styles.makeCoverText}>{t("setCover")}</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => handleDeletePhoto(photo.id)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t("removePhoto")}
                  style={styles.removePhotoButton}
                >
                  <Icon name="close-circle" size={20} color={theme.danger} />
                </Pressable>
              </View>
            ))}
          </ScrollView>

          {/* Item Name */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t("itemName")}</Text>
          <TextInput
            accessibilityLabel={t("itemName")}
            value={name}
            onChangeText={setName}
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
                color: theme.textPrimary,
              },
            ]}
          />

          {/* Storage Location */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t("storageLocation")}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.horizontalScroll}
          >
            <Pressable
              onPress={() => setSelectedLocationId(null)}
              style={[
                styles.choiceChip,
                { backgroundColor: theme.card, borderColor: theme.border },
                selectedLocationId === null && [styles.choiceChipActive, { backgroundColor: theme.brandPrimary, borderColor: theme.brandPrimary }],
              ]}
            >
              <Text
                style={[
                  styles.choiceChipText,
                  { color: theme.textSecondary },
                  selectedLocationId === null && styles.choiceChipTextActive,
                ]}
              >
                {t("unassigned")}
              </Text>
            </Pressable>

            {locations.map((loc) => (
              <Pressable
                key={loc.id}
                onPress={() => setSelectedLocationId(loc.id)}
                style={[
                  styles.choiceChip,
                  { backgroundColor: theme.card, borderColor: theme.border },
                  selectedLocationId === loc.id && [styles.choiceChipActive, { backgroundColor: theme.brandPrimary, borderColor: theme.brandPrimary }],
                ]}
              >
                <Icon
                  name={(loc.icon as any) || "folder-outline"}
                  size={14}
                  color={selectedLocationId === loc.id ? "#FFFFFF" : theme.brandPrimary}
                />
                <Text
                  style={[
                    styles.choiceChipText,
                    { color: theme.textSecondary },
                    selectedLocationId === loc.id && styles.choiceChipTextActive,
                  ]}
                >
                  {loc.breadcrumb || loc.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Specific Spot */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t("specificSpot")}</Text>
          <TextInput
            accessibilityLabel={t("specificSpot")}
            value={placeDetail}
            onChangeText={setPlaceDetail}
            placeholder={t("shortSpotExample")}
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
                color: theme.textPrimary,
              },
            ]}
          />

          {/* Category */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t("category")}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.horizontalScroll}
          >
            {categories.map((cat) => (
              <Pressable
                key={cat.label}
                onPress={() => setCategory(cat.label)}
                style={[
                  styles.choiceChip,
                  { backgroundColor: theme.card, borderColor: theme.border },
                  category === cat.label && [styles.choiceChipActive, { backgroundColor: theme.brandPrimary, borderColor: theme.brandPrimary }],
                ]}
              >
                <Icon
                  name={cat.icon}
                  size={14}
                  color={category === cat.label ? "#FFFFFF" : theme.textMuted}
                />
                <Text
                  style={[
                    styles.choiceChipText,
                    { color: theme.textSecondary },
                    category === cat.label && styles.choiceChipTextActive,
                  ]}
                >
                  {categoryLabel(t, cat.label)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Tags */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t("tags")}</Text>
          <View style={styles.tagInputRow}>
            <TextInput
              accessibilityLabel={t("tags")}
              value={tagInput}
              onChangeText={setTagInput}
              onSubmitEditing={handleAddTag}
              placeholder={t("addTag")}
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  flex: 1,
                  marginBottom: 0,
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                },
              ]}
            />
            <TouchableOpacity
              onPress={handleAddTag}
              style={[styles.addTagButton, { backgroundColor: theme.brandPrimaryMuted }]}
            >
              <Text style={[styles.addTagButtonText, { color: theme.brandPrimary }]}>{t("add")}</Text>
            </TouchableOpacity>
          </View>

          {tags.length > 0 && (
            <View style={styles.tagsContainer}>
              {tags.map((tag) => (
                <View key={tag} style={[styles.tagBadge, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={[styles.tagBadgeText, { color: theme.textPrimary }]}>#{tag}</Text>
                  <Pressable onPress={() => handleRemoveTag(tag)} accessibilityRole="button" accessibilityLabel={t("removeTag", { tag })} hitSlop={6}>
                    <Icon name="close" size={14} color={theme.textMuted} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {/* Notes & Description */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t("notes")}</Text>
          <TextInput
            accessibilityLabel={t("notes")}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={3}
            placeholder={t("extraNotes")}
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              {
                minHeight: 70,
                textAlignVertical: "top",
                backgroundColor: theme.card,
                borderColor: theme.border,
                color: theme.textPrimary,
              },
            ]}
          />

          {/* Favorite Toggle */}
          <View style={[styles.switchRow, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="star" size={20} color={isFavorite ? theme.accentAmber : theme.textMuted} />
              <Text style={[styles.switchLabel, { color: theme.textPrimary }]}>{t("markFavorite")}</Text>
            </View>
            <Switch
              value={isFavorite}
              accessibilityLabel={t("markFavorite")}
              onValueChange={setIsFavorite}
              trackColor={{ false: theme.border, true: theme.brandPrimary }}
            />
          </View>

          {/* Action Buttons: Duplicate & Delete */}
          <View style={styles.actionButtonsRow}>
            <TouchableOpacity
              onPress={() => {
                haptics.mediumImpact();
                handleDuplicateItem();
              }}
              style={[styles.duplicateItemButton, { backgroundColor: theme.brandPrimaryMuted }]}
            >
              <Icon name="copy-outline" size={18} color={theme.brandPrimary} />
              <Text style={[styles.duplicateItemButtonText, { color: theme.brandPrimary }]}>{t("duplicate")}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                haptics.warningNotification();
                handleDeleteItem();
              }}
              style={[styles.deleteItemButton, { backgroundColor: isDark ? "#381515" : "#FEE2E2" }]}
            >
              <Icon name="trash-outline" size={18} color={theme.danger} />
              <Text style={styles.deleteItemButtonText}>{t("delete")}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* Sticky Update Button */}
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: theme.background,
              borderTopColor: theme.border,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <TouchableOpacity
            onPress={() => {
              haptics.successNotification();
              handleSave();
            }}
            disabled={saving || !name.trim()}
            style={[
              styles.saveButton,
              { backgroundColor: theme.brandPrimary },
              (saving || !name.trim()) && styles.saveButtonDisabled,
            ]}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Icon name="checkmark-circle" size={20} color="#FFFFFF" />
                <Text style={styles.saveButtonText}>{t("updateItem")}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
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
    padding: 20,
    backgroundColor: "#F7F7F5",
  },
  notFoundText: {
    fontSize: 16,
    color: "#64748B",
    marginBottom: 12,
  },
  backButton: {
    backgroundColor: "#4F8A8B",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  scrollContent: {
    padding: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E6E4",
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    color: "#0F172A",
  },
  photosScroll: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 4,
  },
  photoActionButton: {
    width: 90,
    height: 90,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#E2E6E4",
    borderStyle: "dashed",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  photoActionText: {
    fontSize: 11,
    color: "#64748B",
    fontWeight: "600",
    marginTop: 4,
  },
  thumbWrapper: {
    width: 90,
    height: 90,
    borderRadius: 14,
    overflow: "hidden",
    position: "relative",
    marginRight: 10,
    borderWidth: 1,
    borderColor: "#E2E6E4",
  },
  thumbImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  coverBadge: {
    position: "absolute",
    bottom: 4,
    left: 4,
    backgroundColor: "#4F8A8B",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  coverBadgeText: {
    fontSize: 9,
    color: "#FFFFFF",
    fontWeight: "800",
  },
  makeCoverBadge: {
    position: "absolute",
    bottom: 4,
    left: 4,
    backgroundColor: "rgba(15, 23, 42, 0.75)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  makeCoverText: {
    fontSize: 9,
    color: "#FFFFFF",
    fontWeight: "600",
  },
  removePhotoButton: {
    position: "absolute",
    top: 4,
    right: 4,
  },
  horizontalScroll: {
    flexDirection: "row",
    marginBottom: 4,
  },
  choiceChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E6E4",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    gap: 6,
  },
  choiceChipActive: {
    backgroundColor: "#4F8A8B",
    borderColor: "#4F8A8B",
  },
  choiceChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
  },
  choiceChipTextActive: {
    color: "#FFFFFF",
  },
  tagInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  addTagButton: {
    backgroundColor: "#EBF3F3",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  addTagButtonText: {
    color: "#4F8A8B",
    fontSize: 14,
    fontWeight: "700",
  },
  tagsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  tagBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E6E4",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 6,
  },
  tagBadgeText: {
    fontSize: 12,
    color: "#0F172A",
    fontWeight: "500",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E6E4",
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 20,
  },
  duplicateItemButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EBF3F3",
    borderWidth: 1,
    borderColor: "rgba(79, 138, 139, 0.25)",
    borderRadius: 12,
    paddingVertical: 14,
    gap: 8,
  },
  duplicateItemButtonText: {
    color: "#4F8A8B",
    fontSize: 14,
    fontWeight: "700",
  },
  deleteItemButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEE2E2",
    borderRadius: 12,
    paddingVertical: 14,
    gap: 8,
  },
  deleteItemButtonText: {
    color: "#EF4444",
    fontSize: 14,
    fontWeight: "700",
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#F7F7F5",
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#E2E6E4",
  },
  saveButton: {
    backgroundColor: "#4F8A8B",
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
});

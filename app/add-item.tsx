// app/add-item.tsx
import { isLocalBeta } from "@/lib/localBeta";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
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
import { createItem, generateDuplicateName, getItemById } from "@/lib/itemsRepo";
import { createLocation, listLocations, listLocationsWithMeta, type LocationWithMeta } from "@/lib/locationsRepo";
import {
  createPersonalCategory,
  inventoryNameKey,
  isValidInventoryName,
  listItemCategories,
  MAX_INVENTORY_NAME_LENGTH,
  type ItemCategory,
} from "@/lib/categoriesRepo";
import { ITEM_CATEGORIES } from "@/lib/categories";
import { savePhotoLocally } from "@/lib/photoService";
import { recognizeItemWithGemini } from "@/lib/geminiService";
import { useEntitlements } from "@/lib/entitlements";
import { useAuth } from "@/lib/authService";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";

const QUICK_CREATE_COPY = {
  location: {
    title: "Add new location",
    name: "Location name",
    duplicate: "A top-level location with this name already exists.",
    failed: "Could not create the location. Try again.",
  },
  category: {
    title: "Add new category",
    name: "Category name",
    duplicate: "This category name is already in use or reserved.",
    failed: "Could not create the category. Try again.",
  },
  nameRequired: "Enter a name.",
  nameTooLong: (max: number) => `Use ${max} characters or fewer.`,
  cancel: "Cancel",
  create: "Create",
};

type QuickCreateKind = "location" | "category";

export default function AddItemScreen() {
  const router = useRouter();
  const { locationId: preselectedLocationId, duplicateFromId } = useLocalSearchParams<{
    locationId?: string;
    duplicateFromId?: string;
  }>();
  const insets = useSafeAreaInsets();
  const { isPro, aiQuotaRemaining } = useEntitlements();
  const { profile } = useAuth();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  // Item fields
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [placeDetail, setPlaceDetail] = useState("");
  const [category, setCategory] = useState("Miscellaneous");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [isFavorite, setIsFavorite] = useState(false);
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(
    preselectedLocationId || null,
  );
  const [locations, setLocations] = useState<LocationWithMeta[]>([]);
  const [categories, setCategories] = useState<ItemCategory[]>([...ITEM_CATEGORIES]);
  const [draftReady, setDraftReady] = useState(false);
  const [quickCreateKind, setQuickCreateKind] = useState<QuickCreateKind | null>(null);
  const [quickName, setQuickName] = useState("");
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickSaving, setQuickSaving] = useState(false);
  const quickSaveInProgress = useRef(false);
  const quickCopy = quickCreateKind ? QUICK_CREATE_COPY[quickCreateKind] : null;

  // Photos state (array of local temporary URIs)
  const [attachedPhotos, setAttachedPhotos] = useState<string[]>([]);
  const [coverPhotoIndex, setCoverPhotoIndex] = useState<number>(0);

  // AI State
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);

  // Saving state
  const [saving, setSaving] = useState(false);

  const nameInputRef = useRef<TextInput>(null);

  useEffect(() => {
    async function loadData() {
      const [locationResult, categoryResult] = await Promise.allSettled([
        listLocationsWithMeta("personal"),
        listItemCategories(),
      ]);
      if (locationResult.status === "fulfilled") {
        const locs = locationResult.value;
        setLocations(locs);
        setSelectedLocationId((current) => current ?? locs[0]?.id ?? null);
      } else {
        console.warn("Could not load item locations:", locationResult.reason);
      }
      if (categoryResult.status === "fulfilled") {
        setCategories(categoryResult.value);
      } else {
        console.warn("Could not load item categories:", categoryResult.reason);
      }

      if (duplicateFromId) {
        try {
          const source = await getItemById(duplicateFromId);
          if (source && (!isLocalBeta || source.scope === "personal")) {
            setName(generateDuplicateName(source.name));
            setDescription(source.description || "");
            setPlaceDetail(source.location || "");
            setCategory(source.category || "Miscellaneous");
            setTags(source.tags || []);
            if (source.locationId) {
              setSelectedLocationId(source.locationId);
            }
            if (source.photos && source.photos.length > 0) {
              setAttachedPhotos(source.photos.map((p) => p.localUri));
              const coverIdx = source.photos.findIndex((p) => p.isCover);
              setCoverPhotoIndex(coverIdx >= 0 ? coverIdx : 0);
            }
          }
        } catch (e) {
          console.warn("Could not load duplicate source:", e);
        }
      }
    }
    loadData().finally(() => setDraftReady(true));

    const timer = setTimeout(() => {
      nameInputRef.current?.focus();
    }, 150);
    return () => clearTimeout(timer);
  }, [duplicateFromId]);

  const openQuickCreate = (kind: QuickCreateKind) => {
    Keyboard.dismiss();
    setQuickName("");
    setQuickError(null);
    setQuickCreateKind(kind);
  };

  const closeQuickCreate = () => {
    if (!quickSaveInProgress.current) setQuickCreateKind(null);
  };

  const saveQuickChoice = async () => {
    if (!quickCreateKind || quickSaveInProgress.current) return;
    const label = quickName.trim();
    const copy = QUICK_CREATE_COPY[quickCreateKind];
    if (!isValidInventoryName(label)) {
      setQuickError(label ? QUICK_CREATE_COPY.nameTooLong(MAX_INVENTORY_NAME_LENGTH) : QUICK_CREATE_COPY.nameRequired);
      return;
    }

    quickSaveInProgress.current = true;
    setQuickSaving(true);
    setQuickError(null);
    try {
      if (quickCreateKind === "location") {
        const personalLocations = await listLocations("personal");
        const key = inventoryNameKey(label);
        if (personalLocations.some((loc) => !loc.parentId && inventoryNameKey(loc.name) === key)) {
          setQuickError(copy.duplicate);
          return;
        }
        const location = await createLocation({ name: label, scope: "personal" });
        setLocations((current) => [{ ...location, itemCount: 0, breadcrumb: location.name }, ...current]);
        setSelectedLocationId(location.id);
      } else {
        const created = await createPersonalCategory(label);
        if (!created) {
          setQuickError(copy.duplicate);
          return;
        }
        setCategories((current) => [created, ...current]);
        setCategory(created.label);
      }
      setQuickCreateKind(null);
    } catch (error) {
      console.warn("Could not create item choice:", error);
      setQuickError(copy.failed);
    } finally {
      quickSaveInProgress.current = false;
      setQuickSaving(false);
    }
  };

  const renderQuickCreateChip = (kind: QuickCreateKind) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={QUICK_CREATE_COPY[kind].title}
      accessibilityState={{ disabled: !draftReady }}
      disabled={!draftReady}
      onPress={() => openQuickCreate(kind)}
      style={[styles.choiceChip, { backgroundColor: theme.brandPrimaryMuted, borderColor: theme.brandPrimary }]}
    >
      <Icon name="add" size={16} color={theme.textPrimary} />
      <Text style={[styles.choiceChipText, { color: theme.textPrimary }]}>{QUICK_CREATE_COPY[kind].title}</Text>
    </Pressable>
  );

  // Camera capture
  const handleTakePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Permission Needed", "Camera access is needed to photograph your items.");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]?.uri) {
        setAttachedPhotos((prev) => [...prev, result.assets[0].uri]);
      }
    } catch (err) {
      console.warn("Failed to take photo:", err);
    }
  };

  // Gallery pick
  const handlePickPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: false,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]?.uri) {
        setAttachedPhotos((prev) => [...prev, result.assets[0].uri]);
      }
    } catch (err) {
      console.warn("Failed to pick photo:", err);
    }
  };

  // Delete photo from draft
  const handleRemovePhoto = (index: number) => {
    setAttachedPhotos((prev) => prev.filter((_, i) => i !== index));
    if (coverPhotoIndex >= index && coverPhotoIndex > 0) {
      setCoverPhotoIndex((prev) => prev - 1);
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

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  // Gemini AI item recognition
  const handleRecognizeWithAi = async () => {
    if (!isPro) {
      Alert.alert(
        "Where Is It? Pro Feature",
        "AI item recognition powered by Google Gemini is available with Where Is It? Pro ($3.99/mo). Upgrade to automatically identify objects, descriptions, and tags.",
        [
          { text: "View Plans", onPress: () => router.push("/paywall") },
          { text: "Cancel", style: "cancel" },
        ],
      );
      return;
    }

    if (attachedPhotos.length === 0) {
      Alert.alert("Photograph Needed", "Please photograph or select an image of your item first so Gemini AI can inspect it.");
      return;
    }

    const photoToAnalyze = attachedPhotos[coverPhotoIndex] || attachedPhotos[0];

    try {
      setAiLoading(true);
      setAiNote(null);

      const suggestion = await recognizeItemWithGemini(photoToAnalyze);

      // Pre-fill fields safely
      if (suggestion.suggestedName && !name.trim()) {
        setName(suggestion.suggestedName);
      }
      if (suggestion.suggestedDescription && !description.trim()) {
        setDescription(suggestion.suggestedDescription);
      }
      if (suggestion.suggestedCategory) {
        const matched = ITEM_CATEGORIES.find(
          (c) => c.label.toLowerCase() === suggestion.suggestedCategory.toLowerCase(),
        );
        if (matched) {
          setCategory(matched.label);
        }
      }
      if (suggestion.suggestedTags && suggestion.suggestedTags.length > 0) {
        setTags((prev) => Array.from(new Set([...prev, ...suggestion.suggestedTags])));
      }

      setAiNote("Gemini AI pre-filled suggestions based on your photo. Please review and choose a location.");
    } catch (err) {
      Alert.alert("AI Notice", err instanceof Error ? err.message : "Could not analyze image with Gemini. You can still enter details manually.");
    } finally {
      setAiLoading(false);
    }
  };

  // Save Item
  const onSave = async () => {
    if (!name.trim()) {
      Alert.alert("Name Required", "Please provide a name for this item.");
      return;
    }

    try {
      setSaving(true);

      // 1. Create SQLite item record
      const item = await createItem({
        name: name.trim(),
        description: description.trim(),
        category,
        tags,
        isFavorite,
        locationId: selectedLocationId,
        location: placeDetail.trim(),
        scope: "personal",
        householdId: profile?.householdId,
      });

      // 2. Persist attached photos into durable app storage
      for (let i = 0; i < attachedPhotos.length; i++) {
        const photoUri = attachedPhotos[i];
        const isCover = i === coverPhotoIndex;
        await savePhotoLocally(photoUri, item.id, isCover);
      }

      router.back();
    } catch (err) {
      console.error("Save failed:", err);
      Alert.alert("Save Error", err instanceof Error ? err.message : "Could not save item.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenHeader screenName={duplicateFromId ? "Duplicate Item" : "Add Item"} backButton />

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
          {/* Photo Gallery & Camera Row */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>Photographs</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.photosScroll}
          >
            {/* Take Photo Button */}
            <TouchableOpacity
              onPress={handleTakePhoto}
              style={[styles.photoActionButton, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Icon name="camera" size={24} color={theme.brandPrimary} />
              <Text style={[styles.photoActionText, { color: theme.brandPrimary }]}>Take Photo</Text>
            </TouchableOpacity>

            {/* Gallery Pick Button */}
            <TouchableOpacity
              onPress={handlePickPhoto}
              style={[styles.photoActionButton, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Icon name="images-outline" size={24} color={theme.textMuted} />
              <Text style={[styles.photoActionText, { color: theme.textSecondary }]}>Gallery</Text>
            </TouchableOpacity>

            {/* Attached Thumbnails */}
            {attachedPhotos.map((uri, idx) => (
              <View key={idx} style={styles.thumbWrapper}>
                <Image source={{ uri }} style={styles.thumbImage} />
                {idx === coverPhotoIndex && (
                  <View style={styles.coverBadge}>
                    <Text style={styles.coverBadgeText}>Cover</Text>
                  </View>
                )}
                <Pressable
                  onPress={() => handleRemovePhoto(idx)}
                  hitSlop={8}
                  style={styles.removePhotoButton}
                >
                  <Icon name="close-circle" size={20} color={theme.danger} />
                </Pressable>
              </View>
            ))}
          </ScrollView>

          {!isLocalBeta && (
            <View style={[styles.aiCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.aiCardHeader}>
                <View style={[styles.aiIconBadge, { backgroundColor: theme.brandPrimaryMuted }]}>
                  <Icon name="sparkles" size={18} color={theme.brandPrimary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.aiTitle, { color: theme.textPrimary }]}>Google Gemini AI Recognition</Text>
                  <Text style={[styles.aiSubtitle, { color: theme.textSecondary }]}>
                    {isPro
                      ? `Pro • ${aiQuotaRemaining} requests remaining this month`
                      : "Pro feature • Auto-identify name, category & tags from photo"}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={handleRecognizeWithAi}
                disabled={aiLoading}
                style={[
                  styles.aiButton,
                  { backgroundColor: theme.brandPrimary },
                  attachedPhotos.length === 0 && styles.aiButtonDisabled,
                ]}
              >
                {aiLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Icon name="scan-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.aiButtonText}>Recognize with AI</Text>
                  </>
                )}
              </TouchableOpacity>

              {aiNote && <Text style={[styles.aiNoteText, { color: theme.brandPrimary }]}>{aiNote}</Text>}
            </View>

          )}

          {/* Item Name (Required) */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>Item Name *</Text>
          <TextInput
            ref={nameInputRef}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Winter Jacket, Passport, HDMI Cable"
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

          {/* Hierarchical Storage Location Picker */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>Storage Location *</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.horizontalScroll}
            keyboardShouldPersistTaps="handled"
          >
            {renderQuickCreateChip("location")}
            {locations.map((loc) => (
              <Pressable
                key={loc.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selectedLocationId === loc.id }}
                onPress={() => setSelectedLocationId(loc.id)}
                style={[
                  styles.choiceChip,
                  { backgroundColor: theme.card, borderColor: theme.border },
                  selectedLocationId === loc.id && [styles.choiceChipActive, { backgroundColor: theme.brandPrimary, borderColor: theme.brandPrimary }],
                ]}
              >
                <Icon
                  name={(loc.icon || "folder-outline") as React.ComponentProps<typeof Icon>["name"]}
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

          {/* Place Detail */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>Specific Spot (optional)</Text>
          <TextInput
            value={placeDetail}
            onChangeText={setPlaceDetail}
            placeholder="e.g. Shelf 2, blue storage tote, bottom drawer"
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

          {/* Category Chips */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>Category</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.horizontalScroll}
            keyboardShouldPersistTaps="handled"
          >
            {renderQuickCreateChip("category")}
            {categories.map((cat) => (
              <Pressable
                key={cat.label}
                accessibilityRole="radio"
                accessibilityState={{ checked: category === cat.label }}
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
                  {cat.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Tags */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>Tags</Text>
          <View style={styles.tagInputRow}>
            <TextInput
              value={tagInput}
              onChangeText={setTagInput}
              onSubmitEditing={handleAddTag}
              placeholder="Add tag (e.g. cables, fragile) and tap Add"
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
              <Text style={[styles.addTagButtonText, { color: theme.brandPrimary }]}>Add</Text>
            </TouchableOpacity>
          </View>

          {tags.length > 0 && (
            <View style={styles.tagsContainer}>
              {tags.map((tag) => (
                <View key={tag} style={[styles.tagBadge, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={[styles.tagBadgeText, { color: theme.textPrimary }]}>#{tag}</Text>
                  <Pressable onPress={() => handleRemoveTag(tag)} hitSlop={6}>
                    <Icon name="close" size={14} color={theme.textMuted} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {/* Description */}
          <Text style={[styles.label, { color: theme.textSecondary }]}>Notes & Description (optional)</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={3}
            placeholder="Details, serial numbers, quantity, or warranty info"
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
              <Text style={[styles.switchLabel, { color: theme.textPrimary }]}>Mark as Favorite</Text>
            </View>
            <Switch
              value={isFavorite}
              onValueChange={setIsFavorite}
              trackColor={{ false: theme.border, true: theme.brandPrimary }}
            />
          </View>
        </ScrollView>

        {/* Sticky Save Button */}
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
            onPress={onSave}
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
                <Text style={styles.saveButtonText}>Save Item</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
      {quickCopy && (
        <Modal transparent animationType="fade" visible onRequestClose={closeQuickCreate}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.quickOverlay}
          >
            <View accessibilityViewIsModal style={[styles.quickCard, { backgroundColor: theme.card }]}>
              <Text accessibilityRole="header" style={[styles.quickTitle, { color: theme.textPrimary }]}>
                {quickCopy.title}
              </Text>
              <Text style={[styles.label, { color: theme.textSecondary }]}>{quickCopy.name}</Text>
              <TextInput
                accessibilityLabel={quickCopy.name}
                autoFocus
                editable={!quickSaving}
                value={quickName}
                onChangeText={(value) => {
                  setQuickName(value);
                  setQuickError(null);
                }}
                onSubmitEditing={saveQuickChoice}
                returnKeyType="done"
                style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
              />
              {quickError && (
                <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: theme.textPrimary }}>
                  {quickError}
                </Text>
              )}
              <View style={styles.quickActions}>
                <Pressable accessibilityRole="button" disabled={quickSaving} onPress={closeQuickCreate} style={styles.quickButton}>
                  <Text style={[styles.choiceChipText, { color: theme.textPrimary }]}>{QUICK_CREATE_COPY.cancel}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={QUICK_CREATE_COPY.create}
                  accessibilityState={{ busy: quickSaving, disabled: quickSaving }}
                  disabled={quickSaving}
                  onPress={saveQuickChoice}
                  style={[styles.quickButton, { backgroundColor: theme.brandPrimaryDark }]}
                >
                  {quickSaving
                    ? <ActivityIndicator color="#FFFFFF" />
                    : <Text style={[styles.choiceChipText, styles.choiceChipTextActive]}>{QUICK_CREATE_COPY.create}</Text>}
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F7F5",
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
  removePhotoButton: {
    position: "absolute",
    top: 4,
    right: 4,
  },
  aiCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#4F8A8B",
    padding: 14,
    marginTop: 14,
    marginBottom: 6,
  },
  aiCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  aiIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#EBF3F3",
    alignItems: "center",
    justifyContent: "center",
  },
  aiTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  aiSubtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
  },
  aiButton: {
    backgroundColor: "#4F8A8B",
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  aiButtonDisabled: {
    opacity: 0.6,
  },
  aiButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  aiNoteText: {
    fontSize: 12,
    color: "#10B981",
    fontWeight: "500",
    marginTop: 8,
    lineHeight: 16,
  },
  horizontalScroll: {
    flexDirection: "row",
    marginBottom: 4,
  },
  choiceChip: {
    minHeight: 48,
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
  quickOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
    padding: 16,
  },
  quickCard: {
    width: "100%",
    maxWidth: 440,
    padding: 20,
    borderRadius: 16,
    gap: 6,
  },
  quickTitle: {
    fontSize: 20,
    fontWeight: "700",
  },
  quickActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 8,
  },
  quickButton: {
    minHeight: 48,
    minWidth: 76,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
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
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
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

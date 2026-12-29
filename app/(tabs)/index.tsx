import { errorMessage } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
// app/(tabs)/index.tsx
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Image,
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
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import ItemCard from "@/components/ItemCard";
import { ItemCardSkeletonList } from "@/components/ItemCardSkeleton";
import EmptyState from "@/components/EmptyState";
import ItemDetailModal from "@/components/ItemDetailModal";
import BatchActionBar from "@/components/BatchActionBar";
import BatchMoveModal from "@/components/BatchMoveModal";
import BatchCategoryModal from "@/components/BatchCategoryModal";

import {
  batchDeleteItems,
  batchMoveItems,
  batchUpdateCategory,
  deleteItem,
  duplicateItem,
  listItems,
  toggleFavorite,
  type Item,
} from "@/lib/itemsRepo";
import { categoryLabel, ITEM_CATEGORIES } from "@/lib/categories";
import { listItemCategories, type ItemCategory } from "@/lib/categoriesRepo";
import { useAuth } from "@/lib/authService";
import { useEntitlements } from "@/lib/entitlements";
import { syncEngine, type SyncStatus } from "@/lib/syncEngine";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors, getCategoryStyle } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

const RECENT_SEARCHES_KEY = "@wherezit_recent_searches";

export default function HomeScreen() {
  const { t, count, locale, alert } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const { isPro } = useEntitlements();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  // Items State
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<ItemCategory[]>([...ITEM_CATEGORIES]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [favoritesOnly, setFavoritesOnly] = useState<boolean>(false);
  const [activeScope, setActiveScope] = useState<"personal" | "household">("personal");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("synced");

  // Item Quick-View Modal
  const [viewItemId, setViewItemId] = useState<string | null>(null);

  // Batch Selection State
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [batchMoveModalVisible, setBatchMoveModalVisible] = useState(false);
  const [batchCategoryModalVisible, setBatchCategoryModalVisible] = useState(false);

  // Undo delete timer
  const [undoItem, setUndoItem] = useState<Item | null>(null);
  const [undoSeconds, setUndoSeconds] = useState(5);
  const undoDeleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoCountdownTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load recent searches
  useEffect(() => {
    AsyncStorage.getItem(RECENT_SEARCHES_KEY)
      .then((val) => {
        if (val) {
          try {
            setRecentSearches(JSON.parse(val));
          } catch {
            setRecentSearches([]);
          }
        }
      })
      .catch(() => {});
  }, []);

  const saveRecentSearch = async (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    const filtered = [trimmed, ...recentSearches.filter((s) => s.toLowerCase() !== trimmed.toLowerCase())].slice(0, 5);
    setRecentSearches(filtered);
    await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(filtered)).catch(() => {});
  };

  const clearRecentSearches = async () => {
    haptics.lightImpact();
    setRecentSearches([]);
    await AsyncStorage.removeItem(RECENT_SEARCHES_KEY).catch(() => {});
  };

  /** Load items from SQLite with active filters */
  const loadItems = useCallback(async () => {
    try {
      setLoadFailed(false);
      setLoading(true);
      const data = await listItems({
        scope: activeScope,
        householdId: profile?.householdId,
        category: selectedCategory,
        favoritesOnly,
        searchQuery: query,
      });
      setItems(data);
    } catch (err) {
      console.error("Failed to load items:", err);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [activeScope, profile?.householdId, selectedCategory, favoritesOnly, query]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setCategories([...ITEM_CATEGORIES]);
      listItemCategories(activeScope, profile?.householdId)
        .then((choices) => {
          if (active) setCategories(choices);
        })
        .catch((error) => console.warn("Could not load item categories:", error));
      return () => { active = false; };
    }, [activeScope, profile?.householdId]),
  );

  // Sync status listener & focus effect
  useFocusEffect(
    useCallback(() => {
      loadItems();
      const unsub = syncEngine.subscribe((status) => setSyncStatus(status));
      return () => {
        unsub();
        if (undoDeleteTimer.current) clearTimeout(undoDeleteTimer.current);
        if (undoCountdownTimer.current) clearInterval(undoCountdownTimer.current);
      };
    }, [loadItems]),
  );

  /** Trigger manual cloud sync */
  const handleTriggerSync = async () => {
    haptics.selection();
    if (!profile) {
      alert(t("cloudSync"), t("syncSignInSettings"), [
        { text: t("goToSettings"), onPress: () => router.push("/(tabs)/settings") },
        { text: t("cancel"), style: "cancel" },
      ]);
      return;
    }
    try {
      await syncEngine.sync({
        userId: profile.uid,
        scope: activeScope,
        householdId: profile.householdId,
      });
      await loadItems();
    } catch (e) {
      alert(t("syncNotice"), errorMessage(t, e, "syncFailed"));
    }
  };

  /** Toggle favorite */
  const handleToggleFavorite = async (id: string) => {
    try {
      await toggleFavorite(id);
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, isFavorite: !it.isFavorite } : it)),
      );
    } catch (err) {
      console.error("Failed to toggle favorite:", err);
    }
  };

  /** Duplicate item */
  const handleDuplicate = (id: string) => {
    const targetItem = items.find((i) => i.id === id);
    if (!targetItem) return;

    alert(
      t("duplicateItemQuestion"),
      t("duplicateItemPrompt", { name: targetItem.name }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("duplicateAndEdit"),
          onPress: async () => {
            try {
              haptics.successNotification();
              const cloned = await duplicateItem(id, locale);
              await loadItems();
              router.push(`/edit-item/${cloned.id}`);
            } catch (err) {
              alert(t("duplicationError"), errorMessage(t, err, "duplicateFailed"));
            }
          },
        },
      ],
    );
  };

  /** Start 5s undo countdown */
  function startUndoCountdown(item: Item) {
    if (undoDeleteTimer.current) clearTimeout(undoDeleteTimer.current);
    if (undoCountdownTimer.current) clearInterval(undoCountdownTimer.current);

    setUndoItem(item);
    setUndoSeconds(5);

    undoCountdownTimer.current = setInterval(() => {
      setUndoSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(undoCountdownTimer.current!);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    undoDeleteTimer.current = setTimeout(async () => {
      try {
        await deleteItem(item.id);
      } catch (err) {
        console.error("Failed to delete item:", err);
      } finally {
        clearInterval(undoCountdownTimer.current!);
        setUndoItem(null);
        setUndoSeconds(5);
      }
    }, 5000);
  }

  /** Undo deletion */
  function handleUndo() {
    haptics.selection();
    if (!undoItem) return;
    if (undoDeleteTimer.current) clearTimeout(undoDeleteTimer.current);
    if (undoCountdownTimer.current) clearInterval(undoCountdownTimer.current);

    setItems((prev) => [undoItem, ...prev]);
    setUndoItem(null);
    setUndoSeconds(5);
  }

  /** Confirm delete */
  function confirmDelete(id: string) {
    const item = items.find((x) => x.id === id);
    if (!item) return;

    alert(t("deleteItemQuestion"), t("deleteItemUndoPrompt", { name: item.name }), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("delete"),
        style: "destructive",
        onPress: () => {
          haptics.warningNotification();
          setItems((prev) => prev.filter((x) => x.id !== id));
          startUndoCountdown(item);
        },
      },
    ]);
  }

  // --- Batch Selection Handlers ---
  const handleStartSelectMode = (initialId?: string) => {
    setIsSelectMode(true);
    if (initialId) {
      setSelectedItemIds(new Set([initialId]));
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedItemIds(new Set(items.map((i) => i.id)));
  };

  const handleDeselectAll = () => {
    setSelectedItemIds(new Set());
  };

  const handleCancelSelectMode = () => {
    setIsSelectMode(false);
    setSelectedItemIds(new Set());
  };

  const handleBatchDelete = () => {
    const ids = Array.from(selectedItemIds);
    if (ids.length === 0) return;

    alert(
      t("deleteSelectedQuestion"),
      t("deleteSelectedPrompt", { items: count("items", ids.length) }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("delete"),
          style: "destructive",
          onPress: async () => {
            try {
              haptics.warningNotification();
              await batchDeleteItems(ids);
              handleCancelSelectMode();
              await loadItems();
            } catch (err) {
              alert(t("error"), errorMessage(t, err, "deleteSelectedFailed"));
            }
          },
        },
      ],
    );
  };

  const handleBatchMoveConfirm = async (targetLocationId: string | null) => {
    const ids = Array.from(selectedItemIds);
    setBatchMoveModalVisible(false);
    try {
      await batchMoveItems(ids, targetLocationId, activeScope, profile?.householdId);
      handleCancelSelectMode();
      await loadItems();
    } catch (err) {
      alert(t("moveError"), errorMessage(t, err, "moveFailed"));
    }
  };

  const handleBatchCategoryConfirm = async (category: string) => {
    const ids = Array.from(selectedItemIds);
    setBatchCategoryModalVisible(false);
    try {
      await batchUpdateCategory(ids, category);
      handleCancelSelectMode();
      await loadItems();
    } catch (err) {
      alert(t("categoryError"), errorMessage(t, err, "categoryFailed"));
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Top Header */}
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
        <View style={styles.headerTitleRow}>
          <View style={styles.brand}>
            <View style={[styles.brandArtwork, { backgroundColor: theme.brandPrimaryMuted }]}>
              <Image source={require("@/assets/images/adaptive-icon.png")} style={styles.brandImage} accessible={false} />
            </View>
            <View style={styles.brandCopy}>
              <Text accessibilityRole="header" style={[styles.brandTitle, { color: theme.textPrimary }]}>Where Is It?</Text>
              <Text style={[styles.brandTagline, { color: theme.textSecondary }]}>{t("tagline")}</Text>
            </View>
          </View>

          {/* Sync Status Badge or Multi-Select Exit */}
          {isSelectMode ? (
            <TouchableOpacity
              onPress={handleCancelSelectMode}
              style={[styles.exitSelectBtn, { backgroundColor: theme.surface }]}
            >
              <Text style={[styles.exitSelectText, { color: theme.textPrimary }]}>{t("done")}</Text>
            </TouchableOpacity>
          ) : (
            isPro && (
              <Pressable onPress={handleTriggerSync} style={[styles.syncBadge, { backgroundColor: theme.brandPrimaryMuted }]}>
                <Icon
                  name={
                    syncStatus === "syncing"
                      ? "sync"
                      : syncStatus === "synced"
                      ? "cloud-done-outline"
                      : syncStatus === "offline"
                      ? "cloud-offline-outline"
                      : "alert-circle-outline"
                  }
                  size={16}
                  color={theme.brandPrimary}
                />
                <Text style={[styles.syncText, { color: theme.brandPrimary }]}>
                  {syncStatus === "syncing"
                    ? t("syncing")
                    : syncStatus === "synced"
                    ? t("synced")
                    : syncStatus === "offline"
                    ? t("offline")
                    : t("sync")}
                </Text>
              </Pressable>
            )
          )}
        </View>

        {/* Scope Selector: Personal vs Household */}
        {profile?.householdId && (
          <View style={[styles.scopeSwitcher, { backgroundColor: theme.surface }]}>
            <Pressable
              onPress={() => {
                haptics.selection();
                setActiveScope("personal");
              }}
              style={[
                styles.scopeTab,
                activeScope === "personal" && { backgroundColor: theme.brandPrimary },
              ]}
            >
              <Icon
                name="person-outline"
                size={14}
                color={activeScope === "personal" ? "#FFFFFF" : theme.textMuted}
              />
              <Text
                style={[
                  styles.scopeTabText,
                  { color: activeScope === "personal" ? "#FFFFFF" : theme.textSecondary },
                ]}
              >
                {t("personal")}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                haptics.selection();
                setActiveScope("household");
              }}
              style={[
                styles.scopeTab,
                activeScope === "household" && { backgroundColor: theme.brandPrimary },
              ]}
            >
              <Icon
                name="people-outline"
                size={14}
                color={activeScope === "household" ? "#FFFFFF" : theme.textMuted}
              />
              <Text
                style={[
                  styles.scopeTabText,
                  { color: activeScope === "household" ? "#FFFFFF" : theme.textSecondary },
                ]}
              >
                {t("household")}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Search Bar */}
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: theme.surface,
              borderColor: isSearchFocused ? theme.brandPrimary : theme.border,
            },
          ]}
        >
          <Icon name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            onSubmitEditing={() => {
              if (query.trim()) saveRecentSearch(query);
            }}
            accessibilityLabel={t("itemSearch")}
            placeholder={t("itemSearch")}
            placeholderTextColor={theme.textSecondary}
            style={[styles.searchInput, { color: theme.textPrimary }]}
            returnKeyType="search"
          />
          {query.length > 0 && (
            <Pressable
              onPress={() => {
                haptics.lightImpact();
                setQuery("");
              }}
              accessibilityRole="button"
              accessibilityLabel={t("clearSearch")}
              hitSlop={10}
              style={styles.clearSearchBtn}
            >
              <Icon name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          )}
        </View>

        {/* Recent Searches Chips (when search is focused or query is empty and recents exist) */}
        {!query && recentSearches.length > 0 && isSearchFocused && (
          <View style={styles.recentSearchesContainer}>
            <View style={styles.recentHeader}>
              <Text style={[styles.recentTitle, { color: theme.textMuted }]}>{t("recentSearches")}</Text>
              <TouchableOpacity onPress={clearRecentSearches} hitSlop={6}>
                <Text style={[styles.clearRecentText, { color: theme.brandPrimary }]}>{t("clear")}</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentScroll}>
              {recentSearches.map((term, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => {
                    haptics.selection();
                    setQuery(term);
                  }}
                  style={[styles.recentChip, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <Icon name="time-outline" size={12} color={theme.textMuted} style={{ marginRight: 4 }} />
                  <Text style={[styles.recentChipText, { color: theme.textSecondary }]}>{term}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Filter Chips: All, Favorites, Categories */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          <Pressable
            onPress={() => {
              haptics.selection();
              setSelectedCategory("All");
              setFavoritesOnly(false);
            }}
            style={[
              styles.filterChip,
              { backgroundColor: theme.surface, borderColor: theme.border },
              selectedCategory === "All" && !favoritesOnly && {
                backgroundColor: theme.brandPrimary,
                borderColor: theme.brandPrimary,
              },
            ]}
          >
            <Text
              style={[
                styles.filterChipText,
                { color: theme.textSecondary },
                selectedCategory === "All" && !favoritesOnly && styles.filterChipTextActive,
              ]}
            >
              {t("allItemsCount", { count: items.length })}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              haptics.selection();
              setFavoritesOnly((prev) => !prev);
            }}
            style={[
              styles.filterChip,
              { backgroundColor: theme.surface, borderColor: theme.border },
              favoritesOnly && {
                backgroundColor: isDark ? "#382909" : "#FEF3C7",
                borderColor: theme.accentAmber,
              },
            ]}
          >
            <Icon
              name="star"
              size={14}
              color={favoritesOnly ? theme.accentAmber : theme.textMuted}
              style={{ marginRight: 4 }}
            />
            <Text
              style={[
                styles.filterChipText,
                { color: theme.textSecondary },
                favoritesOnly && { color: theme.accentAmber, fontWeight: "700" },
              ]}
            >
              {t("favorites")}
            </Text>
          </Pressable>

          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.label;
            const catStyle = getCategoryStyle(cat.label, isDark);
            return (
              <Pressable
                key={cat.label}
                onPress={() => {
                  haptics.selection();
                  setSelectedCategory(cat.label === selectedCategory ? "All" : cat.label);
                }}
                style={[
                  styles.filterChip,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                  isSelected && {
                    backgroundColor: catStyle.backgroundColor,
                    borderColor: catStyle.color,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: theme.textSecondary },
                    isSelected && { color: catStyle.color, fontWeight: "700" },
                  ]}
                >
                  {categoryLabel(t, cat.label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Loading Skeleton */}
      {loading && items.length === 0 ? (
        <ItemCardSkeletonList count={4} />
      ) : (
        /* Items FlatList */
        <FlatList
          data={items}
          style={styles.inventoryList}
          showsVerticalScrollIndicator={false}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listContainer,
            { paddingBottom: isSelectMode ? 140 + insets.bottom : 100 + insets.bottom },
          ]}
          refreshing={loading}
          onRefresh={loadItems}
          ListEmptyComponent={
            !loading ? (
              loadFailed ? (
                <EmptyState title={t("loadItemsFailed")} subtitle="" actionLabel={t("retry")} onAction={loadItems} />
              ) : query ? (
                <EmptyState
                  type="search"
                  searchQuery={query}
                  onAction={() => {
                    haptics.lightImpact();
                    setQuery("");
                  }}
                />
              ) : favoritesOnly ? (
                <EmptyState
                  type="favorites"
                  onAction={() => {
                    haptics.selection();
                    setFavoritesOnly(false);
                  }}
                />
              ) : (
                <EmptyState
                  type="items"
                  onAction={() => {
                    haptics.selection();
                    router.push("/add-item");
                  }}
                />
              )
            ) : null
          }
          renderItem={({ item }) => (
            <ItemCard
              id={item.id}
              title={item.name}
              description={item.description}
              location={item.locationPath || item.location}
              category={item.category}
              tags={item.tags}
              isFavorite={item.isFavorite}
              coverPhotoUri={item.coverPhotoUri}
              photoCount={item.photoCount}
              datetime={item.createdAt}
              showDate={false}
              isSelectMode={isSelectMode}
              isSelected={selectedItemIds.has(item.id)}
              onSelect={handleToggleSelect}
              onPress={(id) => setViewItemId(id)}
              onEdit={(id) => router.push(`/edit-item/${id}`)}
              onToggleFavorite={handleToggleFavorite}
              onLongPress={(id) => handleStartSelectMode(id)}
            />
          )}
        />
      )}

      {/* Batch Action Bar */}
      {isSelectMode && (
        <BatchActionBar
          selectedCount={selectedItemIds.size}
          totalCount={items.length}
          onSelectAll={handleSelectAll}
          onDeselectAll={handleDeselectAll}
          onCancel={handleCancelSelectMode}
          onMove={() => setBatchMoveModalVisible(true)}
          onSetCategory={() => setBatchCategoryModalVisible(true)}
          onDelete={handleBatchDelete}
        />
      )}

      {/* Batch Move Modal */}
      <BatchMoveModal
        visible={batchMoveModalVisible}
        selectedCount={selectedItemIds.size}
        onClose={() => setBatchMoveModalVisible(false)}
        onConfirm={handleBatchMoveConfirm}
      />

      {/* Batch Category Modal */}
      <BatchCategoryModal
        categories={categories}
        visible={batchCategoryModalVisible}
        selectedCount={selectedItemIds.size}
        onClose={() => setBatchCategoryModalVisible(false)}
        onConfirm={handleBatchCategoryConfirm}
      />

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
          confirmDelete(id);
        }}
        onDuplicate={handleDuplicate}
        onToggleFavorite={handleToggleFavorite}
        onNavigateToLocation={(locationId) => {
          router.push(`/location/${locationId}`);
        }}
      />

      {/* Undo Notification Snackbar */}
      {undoItem && (
        <Animated.View
          entering={FadeInDown}
          exiting={FadeOutDown}
          style={[styles.undoSnackbar, { bottom: 80 + insets.bottom }]}
        >
          <Text style={styles.undoText} numberOfLines={1}>
            {t("undoDeletion", { name: undoItem.name, seconds: undoSeconds })}
          </Text>
          <Pressable onPress={handleUndo} hitSlop={12}>
            <Text style={styles.undoButtonText}>{t("undo")}</Text>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  brand: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandArtwork: {
    width: 45,
    height: 45,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  brandImage: {
    width: 56,
    height: 56,
    resizeMode: "contain",
  },
  brandCopy: {
    flex: 1,
    minWidth: 0,
  },
  brandTitle: {
    fontSize: 23,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  brandTagline: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: 1,
  },
  exitSelectBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
  },
  exitSelectText: {
    fontSize: 13,
    fontWeight: "700",
  },
  syncBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    gap: 4,
  },
  syncText: {
    fontSize: 12,
    fontWeight: "600",
  },
  scopeSwitcher: {
    flexDirection: "row",
    borderRadius: 10,
    padding: 3,
    marginBottom: 12,
  },
  scopeTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    borderRadius: 8,
    gap: 6,
  },
  scopeTabText: {
    fontSize: 13,
    fontWeight: "600",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 48,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
  },
  clearSearchBtn: {
    padding: 4,
  },
  recentSearchesContainer: {
    marginBottom: 8,
  },
  recentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  recentTitle: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  clearRecentText: {
    fontSize: 11,
    fontWeight: "600",
  },
  recentScroll: {
    gap: 6,
  },
  recentChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  recentChipText: {
    fontSize: 12,
  },
  filterScroll: {
    gap: 8,
    paddingVertical: 4,
  },
  filterChip: {
    minHeight: 40,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },
  inventoryList: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  undoSnackbar: {
    position: "absolute",
    left: 16,
    right: 16,
    backgroundColor: "#1E293B",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    zIndex: 999,
  },
  undoText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "500",
    flex: 1,
  },
  undoButtonText: {
    color: "#5FA1A2",
    fontSize: 14,
    fontWeight: "700",
    marginLeft: 12,
  },
});

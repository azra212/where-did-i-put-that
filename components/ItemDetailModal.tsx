import { categoryLabel } from "@/lib/categories";
import { useI18n } from "@/lib/i18n/provider";
// components/ItemDetailModal.tsx
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getItemById, type ItemWithPhotos } from "@/lib/itemsRepo";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors, getCategoryStyle } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

type ItemDetailModalProps = {
  itemId: string | null;
  visible: boolean;
  onClose: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onNavigateToLocation?: (locationId: string) => void;
};

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function ItemDetailModal({
  itemId,
  visible,
  onClose,
  onEdit,
  onDelete,
  onDuplicate,
  onToggleFavorite,
  onNavigateToLocation,
}: ItemDetailModalProps) {
  const { t, formatDate, formatNumber, count } = useI18n();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const [item, setItem] = useState<ItemWithPhotos | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [fullScreenViewerVisible, setFullScreenViewerVisible] = useState(false);

  useEffect(() => {
    if (visible && itemId) {
      setLoading(true);
      getItemById(itemId)
        .then((data) => {
          setItem(data);
          setSelectedPhotoIndex(0);
        })
        .catch((err) => console.error("Failed to load item detail:", err))
        .finally(() => setLoading(false));
    } else {
      setItem(null);
    }
  }, [visible, itemId]);

  if (!visible) return null;

  const catStyle = item ? getCategoryStyle(item.category, isDark) : null;
  const photos = item?.photos || [];
  const currentPhotoUri =
    photos.length > 0
      ? photos[selectedPhotoIndex]?.localUri || item?.coverPhotoUri
      : item?.coverPhotoUri;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.container,
          {
            backgroundColor: theme.background,
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        {/* Top Header Bar */}
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              onClose();
            }}
            accessibilityRole="button"
            accessibilityLabel={t("close")}
            hitSlop={12}
            style={[styles.circleButton, { backgroundColor: theme.surface }]}
          >
            <Icon name="close" size={20} color={theme.textPrimary} />
          </TouchableOpacity>

          <View style={styles.headerRightActions}>
            {item && (
              <>
                <TouchableOpacity
                  accessibilityLabel={t(item.isFavorite ? "unfavorite" : "favorite")}
                  onPress={() => {
                    haptics.lightImpact();
                    onToggleFavorite(item.id);
                    setItem((prev) =>
                      prev ? { ...prev, isFavorite: !prev.isFavorite } : prev,
                    );
                  }}
                  accessibilityRole="button"
                  hitSlop={8}
                  style={[styles.circleButton, { backgroundColor: theme.surface }]}
                >
                  <Icon
                    name={item.isFavorite ? "star" : "star-outline"}
                    size={20}
                    color={item.isFavorite ? theme.accentAmber : theme.textMuted}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityLabel={t("duplicateItem")}
                  onPress={() => {
                    haptics.mediumImpact();
                    onDuplicate(item.id);
                    onClose();
                  }}
                  accessibilityRole="button"
                  hitSlop={8}
                  style={[styles.circleButton, { backgroundColor: theme.surface }]}
                >
                  <Icon name="copy-outline" size={19} color={theme.brandPrimary} />
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityLabel={t("delete")}
                  onPress={() => {
                    haptics.warningNotification();
                    onDelete(item.id);
                    onClose();
                  }}
                  accessibilityRole="button"
                  hitSlop={8}
                  style={[styles.circleButton, { backgroundColor: theme.surface }]}
                >
                  <Icon name="trash-outline" size={19} color={theme.danger} />
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={theme.brandPrimary} />
            <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
              {t("loadingItem")}
            </Text>
          </View>
        ) : !item ? (
          <View style={styles.loadingContainer}>
            <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
              {t("itemDetailsNotFound")}
            </Text>
          </View>
        ) : (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Photo Section */}
            {currentPhotoUri ? (
              <View style={styles.photoContainer}>
                <Pressable
                  onPress={() => {
                    haptics.lightImpact();
                    setFullScreenViewerVisible(true);
                  }}
                  style={styles.heroImageWrapper}
                >
                  <Image
                    source={{ uri: currentPhotoUri }}
                    style={styles.heroImage}
                    resizeMode="cover"
                  />
                  <View style={styles.zoomHintPill}>
                    <Icon name="scan-outline" size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                    <Text style={styles.zoomHintText}>{t("fullScreen")}</Text>
                  </View>
                </Pressable>

                {/* Multiple photos thumbnail strip */}
                {photos.length > 1 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.thumbnailStrip}
                  >
                    {photos.map((p, idx) => (
                      <TouchableOpacity
                        key={p.id || idx}
                        accessibilityRole="button"
                        accessibilityLabel={t("photoNumber", { count: idx + 1 })}
                        accessibilityState={{ selected: selectedPhotoIndex === idx }}
                        onPress={() => {
                          haptics.selection();
                          setSelectedPhotoIndex(idx);
                        }}
                        style={[
                          styles.thumbItem,
                          {
                            borderColor:
                              selectedPhotoIndex === idx
                                ? theme.brandPrimary
                                : theme.border,
                            borderWidth: selectedPhotoIndex === idx ? 2 : 1,
                          },
                        ]}
                      >
                        <Image
                          source={{ uri: p.localUri }}
                          style={styles.thumbImage}
                          resizeMode="cover"
                        />
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </View>
            ) : (
              <View
                style={[
                  styles.noPhotoCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <Icon name="cube-outline" size={48} color={theme.brandPrimary} />
                <Text style={[styles.noPhotoText, { color: theme.textMuted }]}>
                  {t("noPhoto")}
                </Text>
              </View>
            )}

            {/* Title & Category Badge */}
            <View style={styles.titleSection}>
              <View style={styles.badgeRow}>
                {catStyle && (
                  <View
                    style={[
                      styles.categoryBadge,
                      {
                        backgroundColor: catStyle.backgroundColor,
                        borderColor: catStyle.borderColor,
                      },
                    ]}
                  >
                    <Text style={[styles.categoryBadgeText, { color: catStyle.color }]}>
                      {categoryLabel(t, item.category)}
                    </Text>
                  </View>
                )}
              </View>

              <Text style={[styles.itemName, { color: theme.textPrimary }]}>
                {item.name}
              </Text>
            </View>

            {/* Location Card */}
            {(item.locationPath || item.location) && (
              <TouchableOpacity
                onPress={() => {
                  if (item.locationId && onNavigateToLocation) {
                    haptics.selection();
                    onClose();
                    onNavigateToLocation(item.locationId);
                  }
                }}
                disabled={!item.locationId || !onNavigateToLocation}
                activeOpacity={0.8}
                style={[
                  styles.infoCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <View style={styles.infoCardHeader}>
                  <View style={[styles.infoIconBox, { backgroundColor: theme.brandPrimaryMuted }]}>
                    <Icon name="location" size={18} color={theme.brandPrimary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.infoLabel, { color: theme.textMuted }]}>
                      {t("storedAt")}
                    </Text>
                    <Text style={[styles.infoMainText, { color: theme.textPrimary }]}>
                      {item.locationPath || item.location}
                    </Text>
                  </View>
                  {item.locationId && onNavigateToLocation && (
                    <Icon name="chevron-forward" size={18} color={theme.textMuted} />
                  )}
                </View>

                {item.location ? (
                  <View style={[styles.placeDetailRow, { borderTopColor: theme.borderSubtle }]}>
                    <Icon name="bookmark-outline" size={14} color={theme.textMuted} />
                    <Text style={[styles.placeDetailText, { color: theme.textSecondary }]}>
                      {t("specificPlace", { place: item.location })}
                    </Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            )}

            {/* Description Card */}
            {item.description ? (
              <View
                style={[
                  styles.infoCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.infoLabel, { color: theme.textMuted }]}>
                  {t("notesHeading")}
                </Text>
                <Text style={[styles.descriptionBody, { color: theme.textPrimary }]}>
                  {item.description}
                </Text>
              </View>
            ) : null}

            {/* Tags Card */}
            {item.tags && item.tags.length > 0 && (
              <View
                style={[
                  styles.infoCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.infoLabel, { color: theme.textMuted }]}>
                  {t("tagsHeading")}
                </Text>
                <View style={styles.tagsContainer}>
                  {item.tags.map((tag, idx) => (
                    <View
                      key={idx}
                      style={[styles.tagPill, { backgroundColor: theme.surface }]}
                    >
                      <Text style={[styles.tagText, { color: theme.textSecondary }]}>
                        #{tag}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Timestamps */}
            <View style={styles.timestampRow}>
              <Icon name="time-outline" size={13} color={theme.textMuted} />
              <Text style={[styles.timestampText, { color: theme.textMuted }]}>
                {t("createdDate", {
                  date: formatDate(item.createdAt, {
                    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
                  }),
                })}
              </Text>
            </View>
          </ScrollView>
        )}

        {/* Bottom Primary Action Bar */}
        {item && (
          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: theme.card,
                borderTopColor: theme.border,
              },
            ]}
          >
            <TouchableOpacity
              onPress={() => {
                haptics.selection();
                onClose();
                onEdit(item.id);
              }}
              activeOpacity={0.85}
              style={[
                styles.editButton,
                { backgroundColor: theme.brandPrimary },
              ]}
            >
              <Icon name="create-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.editButtonText}>{t("editItemDetails")}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Full-Screen Photo Viewer Modal */}
        {fullScreenViewerVisible && currentPhotoUri && (
          <Modal
            visible={fullScreenViewerVisible}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setFullScreenViewerVisible(false)}
          >
            <View style={styles.fullScreenOverlay}>
              <View
                style={[
                  styles.fullScreenHeader,
                  { paddingTop: Math.max(insets.top, 16) },
                ]}
              >
                <Text style={styles.fullScreenCounter}>
                  {photos.length > 1
                    ? t("photoPosition", { position: selectedPhotoIndex + 1, total: photos.length })
                    : count("photos", 1)}
                </Text>
                <TouchableOpacity
                  onPress={() => setFullScreenViewerVisible(false)}
                  accessibilityRole="button"
                  accessibilityLabel={t("close")}
                  hitSlop={12}
                  style={styles.fullScreenCloseBtn}
                >
                  <Icon name="close" size={24} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              <View style={styles.fullScreenImageContainer}>
                <Image
                  source={{ uri: currentPhotoUri }}
                  style={styles.fullScreenImage}
                  resizeMode="contain"
                />
              </View>

              {photos.length > 1 && (
                <View
                  style={[
                    styles.fullScreenNavRow,
                    { paddingBottom: Math.max(insets.bottom, 20) },
                  ]}
                >
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t("previousPhoto")}
                    onPress={() => {
                      haptics.selection();
                      setSelectedPhotoIndex((prev) =>
                        prev > 0 ? prev - 1 : photos.length - 1,
                      );
                    }}
                    style={styles.navArrowBtn}
                  >
                    <Icon name="chevron-back" size={24} color="#FFFFFF" />
                  </TouchableOpacity>

                  <Text style={styles.fullScreenPhotoName}>
                    {photos[selectedPhotoIndex]?.isCover ? t("coverPhoto") : t("itemPhoto")}
                  </Text>

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t("nextPhoto")}
                    onPress={() => {
                      haptics.selection();
                      setSelectedPhotoIndex((prev) =>
                        prev < photos.length - 1 ? prev + 1 : 0,
                      );
                    }}
                    style={styles.navArrowBtn}
                  >
                    <Icon name="chevron-forward" size={24} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </Modal>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  circleButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  headerRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  loadingText: {
    fontSize: 14,
    marginTop: 12,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  photoContainer: {
    marginBottom: 16,
  },
  heroImageWrapper: {
    width: "100%",
    height: 240,
    borderRadius: 18,
    overflow: "hidden",
    position: "relative",
    backgroundColor: "#000",
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  zoomHintPill: {
    position: "absolute",
    bottom: 10,
    right: 10,
    backgroundColor: "rgba(15, 23, 42, 0.75)",
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
  },
  zoomHintText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "600",
  },
  thumbnailStrip: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    paddingVertical: 2,
  },
  thumbItem: {
    width: 58,
    height: 58,
    borderRadius: 10,
    overflow: "hidden",
  },
  thumbImage: {
    width: "100%",
    height: "100%",
  },
  noPhotoCard: {
    height: 140,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  noPhotoText: {
    fontSize: 13,
    marginTop: 8,
  },
  titleSection: {
    marginBottom: 16,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  categoryBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  categoryBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  itemName: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.5,
    lineHeight: 28,
  },
  infoCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  infoCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  infoIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  infoMainText: {
    fontSize: 15,
    fontWeight: "700",
  },
  placeDetailRow: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    marginTop: 10,
    paddingTop: 8,
    gap: 6,
  },
  placeDetailText: {
    fontSize: 13,
    flex: 1,
  },
  descriptionBody: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  tagsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  tagText: {
    fontSize: 12,
    fontWeight: "600",
  },
  timestampRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginTop: 10,
  },
  timestampText: {
    fontSize: 12,
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  editButton: {
    height: 48,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  editButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  fullScreenOverlay: {
    flex: 1,
    backgroundColor: "#000000",
  },
  fullScreenHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  fullScreenCounter: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  fullScreenCloseBtn: {
    padding: 6,
  },
  fullScreenImageContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  fullScreenImage: {
    width: SCREEN_WIDTH,
    height: "100%",
  },
  fullScreenNavRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingTop: 12,
  },
  navArrowBtn: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  fullScreenPhotoName: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "500",
  },
});

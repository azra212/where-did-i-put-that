import { useI18n } from "@/lib/i18n/provider";
// components/ItemCard.tsx
import React from "react";
import { View, Text, Pressable, Image, StyleSheet } from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { categoryLabel, ITEM_CATEGORIES } from "@/lib/categories";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors, getCategoryStyle } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

export type ItemCardProps = {
  id: string;
  title: string;
  description?: string;
  location: string;
  category: string;
  tags?: string[];
  isFavorite?: boolean;
  coverPhotoUri?: string | null;
  photoCount?: number;
  datetime: string;
  isSelectMode?: boolean;
  isSelected?: boolean;
  onSelect?: (id: string) => void;
  onPress?: (id: string) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onToggleFavorite?: (id: string) => void;
  onLongPress?: (id: string) => void;
};

export default function ItemCard({
  id,
  title,
  description,
  location,
  category,
  tags = [],
  isFavorite = false,
  coverPhotoUri,
  photoCount = 0,
  datetime,
  isSelectMode = false,
  isSelected = false,
  onSelect,
  onPress,
  onEdit,
  onDelete,
  onDuplicate,
  onToggleFavorite,
  onLongPress,
}: ItemCardProps) {
  const { t, formatDate, formatNumber, count } = useI18n();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const categoryMeta =
    ITEM_CATEGORIES.find((c) => c.label === category) ??
    ITEM_CATEGORIES[ITEM_CATEGORIES.length - 1];

  const catStyle = getCategoryStyle(category, isDark);

  const handlePress = () => {
    if (isSelectMode) {
      haptics.selection();
      onSelect?.(id);
    } else if (onPress) {
      onPress(id);
    } else if (onEdit) {
      onEdit(id);
    }
  };

  const handleLongPress = () => {
    haptics.mediumImpact();
    if (onLongPress) {
      onLongPress(id);
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      delayLongPress={300}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: isSelected
            ? isDark
              ? "#1F3438"
              : "#EEF8F8"
            : theme.card,
          borderColor: isSelected
            ? theme.brandPrimary
            : theme.border,
        },
        pressed && (isDark ? styles.cardPressedDark : styles.cardPressedLight),
      ]}
    >
      {/* Batch Select Checkbox */}
      {isSelectMode && (
        <Pressable
          onPress={() => {
            haptics.selection();
            onSelect?.(id);
          }}
          accessibilityRole="checkbox"
          accessibilityLabel={t("selectItem")}
          accessibilityState={{ checked: isSelected }}
          hitSlop={8}
          style={styles.selectCheckboxContainer}
        >
          <View
            style={[
              styles.checkboxCircle,
              {
                borderColor: isSelected ? theme.brandPrimary : theme.textMuted,
                backgroundColor: isSelected ? theme.brandPrimary : "transparent",
              },
            ]}
          >
            {isSelected && <Icon name="checkmark" size={14} color="#FFFFFF" />}
          </View>
        </Pressable>
      )}

      {/* Thumbnail: Real Photo or Category Icon */}
      <View
        style={[
          styles.thumbnailContainer,
          { backgroundColor: isDark ? "#282C2E" : "#F1F3F2" },
        ]}
      >
        {coverPhotoUri ? (
          <Image source={{ uri: coverPhotoUri }} style={styles.thumbnailImage} />
        ) : (
          <View style={styles.iconPlaceholder}>
            <Icon
              name={(categoryMeta.icon as any) || "cube-outline"}
              size={24}
              color={theme.brandPrimary}
            />
          </View>
        )}

        {/* Multi-photo badge */}
        {photoCount > 1 && (
          <View style={styles.photoCountBadge} accessible accessibilityLabel={count("photos", photoCount)}>
            <Icon name="camera" size={10} color="#FFFFFF" style={{ marginRight: 2 }} />
            <Text style={styles.photoCountText}>{formatNumber(photoCount)}</Text>
          </View>
        )}
      </View>

      {/* Main Content */}
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text
            style={[styles.title, { color: theme.textPrimary }]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {onToggleFavorite && !isSelectMode && (
            <Pressable
              onPress={() => {
                haptics.lightImpact();
                onToggleFavorite(id);
              }}
              hitSlop={12}
              style={styles.favoriteButton}
              accessibilityLabel={isFavorite ? t("unfavorite") : t("favorite")}
            >
              <Icon
                name={isFavorite ? "star" : "star-outline"}
                size={18}
                color={isFavorite ? theme.accentAmber : theme.textMuted}
              />
            </Pressable>
          )}
        </View>

        {/* Location Breadcrumb */}
        {location ? (
          <View style={styles.locationRow}>
            <Icon name="location-outline" size={13} color={theme.brandPrimary} />
            <Text
              style={[styles.locationText, { color: theme.brandPrimary }]}
              numberOfLines={1}
            >
              {location}
            </Text>
          </View>
        ) : null}

        {/* Description preview if present */}
        {description ? (
          <Text
            style={[styles.descriptionText, { color: theme.textSecondary }]}
            numberOfLines={1}
          >
            {description}
          </Text>
        ) : null}

        {/* Metadata row */}
        <View style={styles.metaRow}>
          {/* Color-coded category badge */}
          <View
            style={[
              styles.categoryBadge,
              {
                backgroundColor: catStyle.backgroundColor,
                borderColor: catStyle.borderColor,
                borderWidth: 1,
              },
            ]}
          >
            <Text style={[styles.categoryBadgeText, { color: catStyle.color }]}>
              {categoryLabel(t, category)}
            </Text>
          </View>

          {tags.slice(0, 2).map((tag, idx) => (
            <View
              key={idx}
              style={[
                styles.tagBadge,
                { backgroundColor: theme.surface },
              ]}
            >
              <Text style={[styles.tagBadgeText, { color: theme.textSecondary }]}>
                #{tag}
              </Text>
            </View>
          ))}

          <Text style={[styles.dateText, { color: theme.textMuted }]}>
            {formatDate(datetime, { day: "numeric", month: "short" })}
          </Text>
        </View>
      </View>

      {/* Action buttons (only in non-selection mode) */}
      {!isSelectMode && (onDuplicate || onDelete) && (
        <View style={styles.actionsContainer}>
          {onDuplicate && (
            <Pressable
              onPress={(e) => {
                e?.stopPropagation?.();
                haptics.mediumImpact();
                onDuplicate(id);
              }}
              hitSlop={8}
              style={[
                styles.actionButton,
                { backgroundColor: isDark ? "#282C2E" : "#F8FAF9" },
              ]}
              accessibilityLabel={t("duplicateItem")}
            >
              <Icon name="copy-outline" size={16} color={theme.brandPrimary} />
            </Pressable>
          )}

          {onDelete && (
            <Pressable
              onPress={(e) => {
                e?.stopPropagation?.();
                haptics.warningNotification();
                onDelete(id);
              }}
              hitSlop={8}
              style={[
                styles.actionButton,
                { backgroundColor: isDark ? "#282C2E" : "#F8FAF9" },
              ]}
              accessibilityLabel={t("delete")}
            >
              <Icon name="trash-outline" size={16} color={theme.textMuted} />
            </Pressable>
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  cardPressedLight: {
    opacity: 0.94,
    backgroundColor: "#F8FAF9",
  },
  cardPressedDark: {
    opacity: 0.92,
    backgroundColor: "#242729",
  },
  selectCheckboxContainer: {
    marginRight: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbnailContainer: {
    width: 60,
    height: 60,
    borderRadius: 12,
    overflow: "hidden",
    marginRight: 12,
    position: "relative",
  },
  thumbnailImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  iconPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  photoCountBadge: {
    position: "absolute",
    bottom: 3,
    right: 3,
    backgroundColor: "rgba(15, 23, 42, 0.75)",
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  photoCountText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "700",
  },
  content: {
    flex: 1,
    justifyContent: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    flex: 1,
    marginRight: 6,
    letterSpacing: -0.2,
  },
  favoriteButton: {
    padding: 4,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  locationText: {
    fontSize: 13,
    fontWeight: "600",
    marginLeft: 3,
    flex: 1,
  },
  descriptionText: {
    fontSize: 12,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
    flexWrap: "wrap",
    gap: 6,
  },
  categoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  categoryBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  tagBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tagBadgeText: {
    fontSize: 10,
    fontWeight: "500",
  },
  dateText: {
    fontSize: 11,
    marginLeft: "auto",
  },
  actionsContainer: {
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginLeft: 8,
  },
  actionButton: {
    padding: 6,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});

import { useI18n } from "@/lib/i18n/provider";
// components/ItemCard.tsx
import React from "react";
import { View, Text, TouchableOpacity, Image, StyleSheet } from "react-native";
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
  showDate?: boolean;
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
  showDate = true,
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

  const dateLabel = showDate ? formatDate(datetime, { day: "numeric", month: "short" }) : "";
  const displayCategory = categoryLabel(t, category);
  const cardLabel = [title, location, displayCategory, description, ...tags.slice(0, 2), dateLabel,
    photoCount > 1 ? count("photos", photoCount) : ""].filter(Boolean).join(", ");
  const borderColor = isSelected ? theme.brandPrimary : theme.border;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isSelected ? theme.brandPrimaryMuted : theme.card,
          borderColor,
        },
      ]}
    >
      <TouchableOpacity
        accessibilityRole={isSelectMode ? "checkbox" : "button"}
        accessibilityState={isSelectMode ? { checked: isSelected } : undefined}
        accessibilityLabel={cardLabel}
        onPress={handlePress}
        onLongPress={handleLongPress}
        delayLongPress={300}
        activeOpacity={0.72}
        style={styles.cardBody}
      >
        {isSelectMode && (
          <View
            style={[
              styles.checkboxCircle,
              {
                borderColor: isSelected ? theme.brandPrimary : theme.icon,
                backgroundColor: isSelected ? theme.brandPrimaryDark : "transparent",
              },
            ]}
          >
            {isSelected && <Icon name="checkmark" size={14} color="#FFFFFF" />}
          </View>
        )}

        <View style={[styles.thumbnail, { backgroundColor: catStyle.backgroundColor }]}>
          {coverPhotoUri ? (
            <Image source={{ uri: coverPhotoUri }} style={styles.thumbnailImage} />
          ) : (
            <Icon name={categoryMeta.icon} size={26} color={catStyle.color} />
          )}
          {photoCount > 1 && (
            <View style={styles.photoCountBadge}>
              <Icon name="camera" size={10} color="#FFFFFF" />
              <Text style={styles.photoCountText}>{formatNumber(photoCount)}</Text>
            </View>
          )}
        </View>

        <View style={styles.content}>
          <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={2}>
            {title}
          </Text>
          {!!location && (
            <View style={styles.locationRow}>
              <Icon name="location-outline" size={14} color={theme.icon} />
              <Text style={[styles.locationText, { color: theme.textSecondary }]} numberOfLines={1} ellipsizeMode="middle">
                {location}
              </Text>
            </View>
          )}
          {!!description && (
            <Text style={[styles.descriptionText, { color: theme.textSecondary }]} numberOfLines={1}>
              {description}
            </Text>
          )}
          <View style={styles.metaRow}>
            <Text
              style={[styles.categoryBadge, { color: theme.textPrimary, backgroundColor: catStyle.backgroundColor, borderColor: catStyle.borderColor }]}
              numberOfLines={2}
            >
              {displayCategory}
            </Text>

          </View>
          {(tags.length > 0 || !!dateLabel) && (
            <View style={styles.tagsRow}>
              {tags.slice(0, 2).map((tag, index) => (
                <Text key={index} numberOfLines={1} style={[styles.tagBadge, { backgroundColor: theme.surface, color: theme.textSecondary }]}>
                  #{tag}
                </Text>
              ))}
              {!!dateLabel && (
                <Text style={[styles.dateText, { color: theme.textSecondary }]}>{dateLabel}</Text>
              )}
            </View>
          )}
        </View>
      </TouchableOpacity>

      {!isSelectMode && (onToggleFavorite || onDuplicate || onDelete) && (
        <View style={styles.actionsContainer}>
          {onToggleFavorite && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={isFavorite ? t("unfavorite") : t("favorite")}
              onPress={() => {
                haptics.lightImpact();
                onToggleFavorite(id);
              }}
              activeOpacity={0.6}
              style={styles.actionButton}
            >
              <Icon name={isFavorite ? "star" : "star-outline"} size={19} color={isFavorite ? theme.accentAmber : theme.icon} />
            </TouchableOpacity>
          )}
          {onDuplicate && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("duplicateItem")}
              onPress={() => {
                haptics.mediumImpact();
                onDuplicate(id);
              }}
              activeOpacity={0.6}
              style={styles.actionButton}
            >
              <Icon name="copy-outline" size={17} color={theme.icon} />
            </TouchableOpacity>
          )}
          {onDelete && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("delete")}
              onPress={() => {
                haptics.warningNotification();
                onDelete(id);
              }}
              activeOpacity={0.6}
              style={styles.actionButton}
            >
              <Icon name="trash-outline" size={17} color={theme.icon} />
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 10,
    width: "100%",
    flexDirection: "row",
    overflow: "hidden",
  },
  cardBody: {
    flex: 1,
    minHeight: 96,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingStart: 12,
    paddingEnd: 4,
    gap: 12,
  },
  checkboxCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbnail: {
    width: 58,
    height: 58,
    borderRadius: 14,
    flexShrink: 0,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  thumbnailImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  photoCountBadge: {
    position: "absolute",
    bottom: 3,
    end: 3,
    backgroundColor: "rgba(15, 23, 42, 0.75)",
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  photoCountText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "700",
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.25,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  locationText: {
    fontSize: 13,
    flex: 1,
  },
  descriptionText: {
    fontSize: 12,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 2,
  },
  categoryBadge: {
    maxWidth: "100%",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 20,
    borderWidth: 1,
    fontSize: 11,
    fontWeight: "700",
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  tagBadge: {
    maxWidth: "100%",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    fontSize: 10,
    fontWeight: "500",
  },
  dateText: {
    fontSize: 11,
  },
  actionsContainer: {
    justifyContent: "center",
    alignItems: "center",
    paddingEnd: 3,
  },
  actionButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
});

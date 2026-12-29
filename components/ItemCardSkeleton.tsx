// components/ItemCardSkeleton.tsx
import React, { useEffect } from "react";
import { View, StyleSheet } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";

export function ItemCardSkeleton() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const opacity = useSharedValue(0.4);

  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0.85, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const placeholderColor = isDark ? "#2C3033" : "#E2E8F0";

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
        },
      ]}
    >
      {/* Thumbnail placeholder */}
      <Animated.View
        style={[
          styles.thumbnail,
          { backgroundColor: placeholderColor },
          animatedStyle,
        ]}
      />

      {/* Content lines */}
      <View style={styles.content}>
        {/* Title row */}
        <View style={styles.titleRow}>
          <Animated.View
            style={[
              styles.titleLine,
              { backgroundColor: placeholderColor },
              animatedStyle,
            ]}
          />
          <Animated.View
            style={[
              styles.favoriteCircle,
              { backgroundColor: placeholderColor },
              animatedStyle,
            ]}
          />
        </View>

        {/* Location breadcrumb */}
        <Animated.View
          style={[
            styles.locationLine,
            { backgroundColor: placeholderColor },
            animatedStyle,
          ]}
        />

        {/* Chips row */}
        <View style={styles.chipsRow}>
          <Animated.View
            style={[
              styles.chip,
              { backgroundColor: placeholderColor, width: 68 },
              animatedStyle,
            ]}
          />
          <Animated.View
            style={[
              styles.chip,
              { backgroundColor: placeholderColor, width: 50 },
              animatedStyle,
            ]}
          />
          <Animated.View
            style={[
              styles.dateLine,
              { backgroundColor: placeholderColor },
              animatedStyle,
            ]}
          />
        </View>
      </View>

      {/* Action buttons placeholder */}
      <View style={styles.actions}>
        <Animated.View
          style={[
            styles.actionBtn,
            { backgroundColor: placeholderColor },
            animatedStyle,
          ]}
        />
        <Animated.View
          style={[
            styles.actionBtn,
            { backgroundColor: placeholderColor },
            animatedStyle,
          ]}
        />
      </View>
    </View>
  );
}

export function ItemCardSkeletonList({ count = 3 }: { count?: number }) {
  return (
    <View style={styles.list}>
      {Array.from({ length: count }).map((_, i) => (
        <ItemCardSkeleton key={`skeleton-${i}`} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  thumbnail: {
    width: 60,
    height: 60,
    borderRadius: 12,
    marginRight: 12,
  },
  content: {
    flex: 1,
    justifyContent: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  titleLine: {
    height: 16,
    width: "65%",
    borderRadius: 6,
  },
  favoriteCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginRight: 4,
  },
  locationLine: {
    height: 12,
    width: "45%",
    borderRadius: 4,
    marginBottom: 10,
  },
  chipsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  chip: {
    height: 18,
    borderRadius: 6,
  },
  dateLine: {
    height: 10,
    width: 38,
    borderRadius: 4,
    marginLeft: "auto",
  },
  actions: {
    flexDirection: "column",
    gap: 8,
    marginLeft: 8,
  },
  actionBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
  },
});

export default ItemCardSkeleton;

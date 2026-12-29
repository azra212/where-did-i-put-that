import { categoryLabel } from "@/lib/categories";
import { useI18n } from "@/lib/i18n/provider";
// components/CategoryCard.tsx
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors, getCategoryStyle } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

type Props = {
  label: string;
  icon: string;
  selected: boolean;
  onPress: () => void;
};

export default function CategoryCard({
  label,
  icon,
  selected,
  onPress,
}: Props) {
  const { t } = useI18n();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;
  const catStyle = getCategoryStyle(label, isDark);

  const handlePress = () => {
    haptics.selection();
    onPress();
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.8}
      style={[
        styles.card,
        {
          backgroundColor: selected
            ? catStyle.backgroundColor
            : theme.card,
          borderColor: selected
            ? catStyle.color
            : theme.border,
        },
      ]}
    >
      <View
        style={[
          styles.iconContainer,
          {
            backgroundColor: selected
              ? isDark ? "rgba(255,255,255,0.08)" : "#FFFFFF"
              : theme.surface,
          },
        ]}
      >
        <Icon
          name={icon as any}
          size={22}
          color={selected ? catStyle.color : theme.icon}
        />
      </View>

      <Text
        style={[
          styles.label,
          {
            color: selected ? catStyle.color : theme.textPrimary,
            fontWeight: selected ? "700" : "500",
          },
        ]}
        numberOfLines={2}
      >
        {categoryLabel(t, label)}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "31%",
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  iconContainer: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  label: {
    fontSize: 12,
    textAlign: "center",
  },
});

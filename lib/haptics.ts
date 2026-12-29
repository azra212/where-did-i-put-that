// lib/haptics.ts
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

/**
 * Safe haptic feedback utility that handles web and unsupported platforms gracefully.
 */
export const haptics = {
  /** Light tap for selection, tab changes, chip filtering */
  selection: async () => {
    if (Platform.OS === "web") return;
    try {
      await Haptics.selectionAsync();
    } catch {
      // ignore
    }
  },

  /** Subtle impact for toggle buttons, favorites, checkboxes */
  lightImpact: async () => {
    if (Platform.OS === "web") return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // ignore
    }
  },

  /** Medium impact for duplicating, dragging, modal triggers */
  mediumImpact: async () => {
    if (Platform.OS === "web") return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {
      // ignore
    }
  },

  /** Heavy impact for primary commitments */
  heavyImpact: async () => {
    if (Platform.OS === "web") return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch {
      // ignore
    }
  },

  /** Success feedback for barcode scan matched, item saved, sync complete */
  successNotification: async () => {
    if (Platform.OS === "web") return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // ignore
    }
  },

  /** Warning feedback for deletion alert, destructive actions */
  warningNotification: async () => {
    if (Platform.OS === "web") return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } catch {
      // ignore
    }
  },

  /** Error feedback */
  errorNotification: async () => {
    if (Platform.OS === "web") return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch {
      // ignore
    }
  },
};

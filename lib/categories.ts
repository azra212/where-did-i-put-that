import type { Translate } from "./i18n";

export const ITEM_CATEGORIES = [
  { label: "Electronics", messageKey: "electronics", icon: "hardware-chip", color: "#6366F1" },
  { label: "Clothing", messageKey: "clothing", icon: "shirt", color: "#EC4899" },
  { label: "Kitchen", messageKey: "kitchen", icon: "restaurant", color: "#F97316" },
  { label: "Documents", messageKey: "documents", icon: "document-text", color: "#3B82F6" },
  { label: "Tools", messageKey: "tools", icon: "hammer", color: "#D97706" },
  { label: "Holiday", messageKey: "holiday", icon: "gift", color: "#10B981" },
  { label: "Keepsakes", messageKey: "keepsakes", icon: "heart", color: "#EF4444" },
  { label: "Garage", messageKey: "garage", icon: "construct", color: "#64748B" },
  { label: "Supplies", messageKey: "supplies", icon: "file-tray-full", color: "#8B5CF6" },
  { label: "Keys", messageKey: "keys", icon: "key", color: "#EAB308" },
  { label: "Cables", messageKey: "cables", icon: "git-network", color: "#06B6D4" },
  { label: "Sports", messageKey: "sports", icon: "football", color: "#14B8A6" },
  { label: "Miscellaneous", messageKey: "miscellaneous", icon: "cube", color: "#4F8A8B" },
] as const;

export function categoryLabel(t: Translate, category: string) {
  const entry = ITEM_CATEGORIES.find(({ label }) => label === category);
  return entry ? t(entry.messageKey) : category;
}

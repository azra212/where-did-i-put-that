import type { MessageKey, Translate } from "./index";

const icons: Partial<Record<string, MessageKey>> = {
  "folder-outline": "iconFolder",
  "home-outline": "iconHome",
  "cube-outline": "iconBox",
  "archive-outline": "iconArchive",
  "briefcase-outline": "iconBriefcase",
  "file-tray-full-outline": "iconTray",
  "construct-outline": "tools",
  "shirt-outline": "iconShirt",
  "car-outline": "iconCar",
  "gift-outline": "iconGift",
};

const colors: Partial<Record<string, MessageKey>> = {
  "#4F8A8B": "colorTeal",
  "#3B82F6": "colorBlue",
  "#10B981": "colorGreen",
  "#F59E0B": "colorOrange",
  "#EC4899": "colorPink",
  "#8B5CF6": "colorPurple",
  "#64748B": "colorGray",
};

export function locationIconLabel(t: Translate, icon: string) {
  return t(icons[icon] ?? "icon");
}

export function locationColorLabel(t: Translate, color: string) {
  return t(colors[color] ?? "color");
}

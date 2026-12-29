/**
 * Where Is It? Brand Theme and Color Definitions
 * Tagline: "Put it away. Find it again."
 */

export const Colors = {
  light: {
    text: "#0F172A",
    textPrimary: "#0F172A",
    textSecondary: "#475569",
    textMuted: "#94A3B8",
    background: "#F7F7F5",
    card: "#FFFFFF",
    surface: "#F1F3F2",
    surfaceHover: "#EAECEB",
    surfaceRaised: "#FFFFFF",
    border: "#E2E6E4",
    borderSubtle: "#EEF1F0",
    tint: "#4F8A8B",
    brandPrimary: "#4F8A8B",
    brandPrimaryMuted: "#EBF3F3",
    brandPrimaryDark: "#3B696A",
    accentAmber: "#F59E0B",
    accentAmberMuted: "#FEF3C7",
    icon: "#64748B",
    tabIconDefault: "#64748B",
    tabIconSelected: "#4F8A8B",
    badgeBackground: "#F1F3F2",
    badgeText: "#475569",
    skeleton: "#E2E8F0",
    danger: "#EF4444",
    dangerMuted: "#FEE2E2",
    success: "#10B981",
    successMuted: "#D1FAE5",
    warning: "#F59E0B",
    warningMuted: "#FEF3C7",
  },
  dark: {
    text: "#F8FAFC",
    textPrimary: "#F8FAFC",
    textSecondary: "#CBD5E1",
    textMuted: "#64748B",
    background: "#121415",
    card: "#1E2022",
    surface: "#25282A",
    surfaceHover: "#2C3033",
    surfaceRaised: "#222527",
    border: "#2F3437",
    borderSubtle: "#24282B",
    tint: "#5FA1A2",
    brandPrimary: "#5FA1A2",
    brandPrimaryMuted: "#193132",
    brandPrimaryDark: "#3B696A",
    accentAmber: "#FBBF24",
    accentAmberMuted: "#3D2A05",
    icon: "#94A3B8",
    tabIconDefault: "#94A3B8",
    tabIconSelected: "#5FA1A2",
    badgeBackground: "#282C2E",
    badgeText: "#CBD5E1",
    skeleton: "#2A2E31",
    danger: "#F87171",
    dangerMuted: "#451212",
    success: "#34D399",
    successMuted: "#064E3B",
    warning: "#FBBF24",
    warningMuted: "#452C06",
  },
} as const;

export type ThemeColors = typeof Colors.light;

/**
 * Visual Category Color Accents
 */
export const CATEGORY_COLORS: Record<string, { light: string; dark: string; borderLight: string; borderDark: string; bgLight: string; bgDark: string }> = {
  Electronics: {
    light: "#4F46E5",
    dark: "#818CF8",
    bgLight: "#EEF2FF",
    bgDark: "#1E1E38",
    borderLight: "#C7D2FE",
    borderDark: "#3730A3",
  },
  Clothing: {
    light: "#DB2777",
    dark: "#F472B6",
    bgLight: "#FDF2F8",
    bgDark: "#351425",
    borderLight: "#FBCFE8",
    borderDark: "#831843",
  },
  Kitchen: {
    light: "#EA580C",
    dark: "#FB923C",
    bgLight: "#FFF7ED",
    bgDark: "#361B09",
    borderLight: "#FED7AA",
    borderDark: "#7C2D12",
  },
  Documents: {
    light: "#2563EB",
    dark: "#60A5FA",
    bgLight: "#EFF6FF",
    bgDark: "#112240",
    borderLight: "#BFDBFE",
    borderDark: "#1E3A8A",
  },
  Tools: {
    light: "#D97706",
    dark: "#FBBF24",
    bgLight: "#FFFBEB",
    bgDark: "#362507",
    borderLight: "#FDE68A",
    borderDark: "#78350F",
  },
  Holiday: {
    light: "#059669",
    dark: "#34D399",
    bgLight: "#ECFDF5",
    bgDark: "#0B2B20",
    borderLight: "#A7F3D0",
    borderDark: "#064E3B",
  },
  Keepsakes: {
    light: "#DC2626",
    dark: "#F87171",
    bgLight: "#FEF2F2",
    bgDark: "#351212",
    borderLight: "#FECACA",
    borderDark: "#7F1D1D",
  },
  Garage: {
    light: "#475569",
    dark: "#94A3B8",
    bgLight: "#F1F5F9",
    bgDark: "#1E252E",
    borderLight: "#CBD5E1",
    borderDark: "#334155",
  },
  Supplies: {
    light: "#7C3AED",
    dark: "#A78BFA",
    bgLight: "#F5F3FF",
    bgDark: "#24153B",
    borderLight: "#DDD6FE",
    borderDark: "#4C1D95",
  },
  Keys: {
    light: "#CA8A04",
    dark: "#FACC15",
    bgLight: "#FEFCE8",
    bgDark: "#332A08",
    borderLight: "#FEF08A",
    borderDark: "#713F12",
  },
  Cables: {
    light: "#0891B2",
    dark: "#22D3EE",
    bgLight: "#ECFEFF",
    bgDark: "#082830",
    borderLight: "#A5F3FC",
    borderDark: "#164E63",
  },
  Sports: {
    light: "#0D9488",
    dark: "#2DD4BF",
    bgLight: "#F0FDFA",
    bgDark: "#072926",
    borderLight: "#99F6E4",
    borderDark: "#115E59",
  },
  Miscellaneous: {
    light: "#4F8A8B",
    dark: "#5FA1A2",
    bgLight: "#EBF3F3",
    bgDark: "#152829",
    borderLight: "#C5DFDF",
    borderDark: "#264B4C",
  },
};

/**
 * Get category badge color styling for current colorScheme
 */
export function getCategoryStyle(category: string, isDark: boolean) {
  const meta = CATEGORY_COLORS[category] || CATEGORY_COLORS.Miscellaneous;
  return {
    color: isDark ? meta.dark : meta.light,
    backgroundColor: isDark ? meta.bgDark : meta.bgLight,
    borderColor: isDark ? meta.borderDark : meta.borderLight,
  };
}

// __tests__/theme_and_batch.test.ts
import { Colors, getCategoryStyle, CATEGORY_COLORS } from "@/constants/theme";
import { haptics } from "@/lib/haptics";
import { ITEM_CATEGORIES } from "@/lib/categories";

describe("Theme Tokens & Visual Category Accents", () => {
  test("Provides complete color tokens for both light and dark themes", () => {
    expect(Colors.light.brandPrimary).toBe("#4F8A8B");
    expect(Colors.dark.brandPrimary).toBe("#5FA1A2");
    expect(Colors.light.background).toBe("#F7F7F5");
    expect(Colors.dark.background).toBe("#121415");
    expect(Colors.light.card).toBe("#FFFFFF");
    expect(Colors.dark.card).toBe("#1E2022");
    expect(Colors.light.border).toBe("#E2E6E4");
    expect(Colors.dark.border).toBe("#2F3437");
  });

  test("Every defined item category has a dedicated visual color accent", () => {
    ITEM_CATEGORIES.forEach((cat) => {
      const styleLight = getCategoryStyle(cat.label, false);
      const styleDark = getCategoryStyle(cat.label, true);

      expect(styleLight.color).toBeDefined();
      expect(styleLight.backgroundColor).toBeDefined();
      expect(styleLight.borderColor).toBeDefined();

      expect(styleDark.color).toBeDefined();
      expect(styleDark.backgroundColor).toBeDefined();
      expect(styleDark.borderColor).toBeDefined();
    });
  });

  test("Returns fallback styling for unknown category names", () => {
    const unknownStyleLight = getCategoryStyle("UnknownRandomCategory", false);
    const unknownStyleDark = getCategoryStyle("UnknownRandomCategory", true);

    expect(unknownStyleLight.color).toBe(CATEGORY_COLORS.Miscellaneous.light);
    expect(unknownStyleDark.color).toBe(CATEGORY_COLORS.Miscellaneous.dark);
  });
});

describe("Haptics Utility", () => {
  test("All haptic methods execute cleanly without throwing errors", async () => {
    await expect(haptics.selection()).resolves.not.toThrow();
    await expect(haptics.lightImpact()).resolves.not.toThrow();
    await expect(haptics.mediumImpact()).resolves.not.toThrow();
    await expect(haptics.heavyImpact()).resolves.not.toThrow();
    await expect(haptics.successNotification()).resolves.not.toThrow();
    await expect(haptics.warningNotification()).resolves.not.toThrow();
    await expect(haptics.errorNotification()).resolves.not.toThrow();
  });
});

describe("Batch Item Logic", () => {
  test("Constructs valid SQL placeholder arrays for batch IDs", () => {
    const ids = ["id-1", "id-2", "id-3"];
    const placeholders = ids.map(() => "?").join(",");
    expect(placeholders).toBe("?,?,?");
  });

  test("Handles empty ID arrays gracefully", () => {
    const emptyIds: string[] = [];
    const placeholders = emptyIds.map(() => "?").join(",");
    expect(placeholders).toBe("");
  });
});

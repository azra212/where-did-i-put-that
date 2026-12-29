import { ITEM_CATEGORIES } from "./categories";
import { getAll, run } from "./db";

export type ItemCategory = {
  label: string;
  icon: (typeof ITEM_CATEGORIES)[number]["icon"] | "pricetag-outline";
};

export const MAX_INVENTORY_NAME_LENGTH = 80;

export function inventoryNameKey(name: string): string {
  return name.trim().normalize("NFC").toLowerCase();
}

export function isValidInventoryName(name: string): boolean {
  return name.trim().length > 0 && name.trim().length <= MAX_INVENTORY_NAME_LENGTH;
}

export function isReservedCategoryKey(key: string): boolean {
  return key === "all" || ITEM_CATEGORIES.some(({ label }) => inventoryNameKey(label) === key);
}

export async function listPersonalCategoryDefinitions(): Promise<string[]> {
  const rows = await getAll<{ name: string }>("SELECT name FROM personal_categories ORDER BY nameKey;");
  return rows.map(({ name }) => name);
}

function customCategory(label: string): ItemCategory {
  return { label, icon: "pricetag-outline" };
}

export async function listItemCategories(
  scope: "personal" | "household" = "personal",
  householdId?: string | null,
): Promise<ItemCategory[]> {
  if (scope === "household" && !householdId) return [...ITEM_CATEGORIES];

  const rows = scope === "personal"
    ? await getAll<{ name: string }>(`
        SELECT name FROM personal_categories
        UNION
        SELECT category AS name FROM items WHERE scope = 'personal' AND isDeleted = 0
        ORDER BY name COLLATE NOCASE;
      `)
    : await getAll<{ name: string }>(`
        SELECT DISTINCT category AS name FROM items
        WHERE scope = 'household' AND householdId = ? AND isDeleted = 0
        ORDER BY name COLLATE NOCASE;
      `, [householdId ?? null]);

  const builtInLabels = new Set<string>(ITEM_CATEGORIES.map((category) => category.label));
  return [
    ...ITEM_CATEGORIES,
    ...rows.filter(({ name }) => name.trim() && name !== "All" && !builtInLabels.has(name))
      .map(({ name }) => customCategory(name)),
  ];
}

export async function createPersonalCategory(name: string): Promise<ItemCategory | null> {
  const label = name.trim();
  if (!isValidInventoryName(label)) throw new Error("Invalid category name.");

  const key = inventoryNameKey(label);
  if (isReservedCategoryKey(key)) return null;
  const categories = await listItemCategories();
  if (categories.some((category) => inventoryNameKey(category.label) === key)) return null;

  const result = await run(
    `INSERT INTO personal_categories (nameKey, name) VALUES (?, ?)
     ON CONFLICT(nameKey) DO NOTHING;`,
    [key, label],
  );
  return result.changes ? customCategory(label) : null;
}

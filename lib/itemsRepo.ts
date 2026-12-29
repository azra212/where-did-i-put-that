import { createI18n, defaultLocale, type Locale } from "./i18n";
// lib/itemsRepo.ts
import { randomUUID } from "expo-crypto";
import { getAll, getFirst, run } from "./db";
import { getLocationById, listLocations, buildBreadcrumb } from "./locationsRepo";
import { getCoverPhotoForItem, listPhotosForItem, type ItemPhoto } from "./photosRepo";
import { duplicatePhotosForItem } from "./photoService";

/**
 * Domain model for an item in Where Is It?.
 */
export type Item = {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  isFavorite: boolean;
  locationId: string | null;
  location: string;
  locationPath: string;
  scope: "personal" | "household";
  householdId: string | null;
  coverPhotoUri?: string | null;
  photoCount?: number;
  createdAt: string;
  updatedAt: string;
  isDeleted: number;
  syncedAt: string | null;
};

export type ItemWithPhotos = Item & {
  photos: ItemPhoto[];
};

type DbItemRow = {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string;
  isFavorite: number;
  locationId: string | null;
  location: string;
  locationPath: string;
  scope: "personal" | "household";
  householdId: string | null;
  createdAt: string;
  updatedAt: string;
  isDeleted: number;
  syncedAt: string | null;
  coverPhotoUri?: string | null;
  photoCount?: number;
};

function mapRowToItem(row: DbItemRow): Item {
  let tagsArray: string[] = [];
  try {
    tagsArray = JSON.parse(row.tags || "[]");
  } catch {
    tagsArray = [];
  }

  return {
    id: row.id,
    name: row.name,
    description: row.description || "",
    category: row.category || "Miscellaneous",
    tags: Array.isArray(tagsArray) ? tagsArray : [],
    isFavorite: Boolean(row.isFavorite),
    locationId: row.locationId ?? null,
    location: row.location || "",
    locationPath: row.locationPath || "",
    scope: row.scope || "personal",
    householdId: row.householdId ?? null,
    coverPhotoUri: row.coverPhotoUri ?? null,
    photoCount: Number(row.photoCount) || 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt || row.createdAt,
    isDeleted: row.isDeleted ?? 0,
    syncedAt: row.syncedAt ?? null,
  };
}

/**
 * Compute denormalized location path for an item.
 */
async function resolveLocationPath(
  locationId: string | null,
  scope: "personal" | "household",
  householdId: string | null,
): Promise<string> {
  if (!locationId) return "";
  const allLocations = await listLocations(scope, householdId);
  return buildBreadcrumb(locationId, allLocations);
}

export type ListItemsFilter = {
  scope?: "personal" | "household";
  householdId?: string | null;
  locationId?: string | null;
  category?: string | null;
  favoritesOnly?: boolean;
  searchQuery?: string;
};

/**
 * Fetch items matching optional filters and search query.
 */
export async function listItems(filters: ListItemsFilter = {}): Promise<Item[]> {
  const scope = filters.scope ?? "personal";
  const conditions: string[] = ["i.isDeleted = 0", "i.scope = ?"];
  const params: (string | number)[] = [scope];

  if (scope === "household" && filters.householdId) {
    conditions.push("i.householdId = ?");
    params.push(filters.householdId);
  }

  if (filters.locationId) {
    conditions.push("i.locationId = ?");
    params.push(filters.locationId);
  }

  if (filters.category && filters.category !== "All") {
    conditions.push("i.category = ?");
    params.push(filters.category);
  }

  if (filters.favoritesOnly) {
    conditions.push("i.isFavorite = 1");
  }

  if (filters.searchQuery && filters.searchQuery.trim()) {
    const q = `%${filters.searchQuery.trim().toLowerCase()}%`;
    conditions.push(`(
      LOWER(i.name) LIKE ? OR
      LOWER(i.description) LIKE ? OR
      LOWER(i.category) LIKE ? OR
      LOWER(i.tags) LIKE ? OR
      LOWER(i.location) LIKE ? OR
      LOWER(i.locationPath) LIKE ?
    )`);
    params.push(q, q, q, q, q, q);
  }

  const sql = `
    SELECT
      i.id,
      i.name,
      i.description,
      i.category,
      i.tags,
      i.isFavorite,
      i.locationId,
      i.location,
      i.locationPath,
      i.scope,
      i.householdId,
      i.createdAt,
      i.updatedAt,
      i.isDeleted,
      i.syncedAt,
      (
        SELECT p.localUri
        FROM photos p
        WHERE p.itemId = i.id AND p.isDeleted = 0
        ORDER BY p.isCover DESC, p.sortOrder ASC, p.createdAt ASC
        LIMIT 1
      ) as coverPhotoUri,
      (
        SELECT COUNT(p2.id)
        FROM photos p2
        WHERE p2.itemId = i.id AND p2.isDeleted = 0
      ) as photoCount
    FROM items i
    WHERE ${conditions.join(" AND ")}
    ORDER BY datetime(i.createdAt) DESC;
  `;

  const rows = await getAll<DbItemRow>(sql, params);
  return rows.map(mapRowToItem);
}

/**
 * Create a new item.
 */
export async function createItem(params: {
  name: string;
  description?: string;
  location?: string;
  category?: string;
  tags?: string[];
  isFavorite?: boolean;
  locationId?: string | null;
  scope?: "personal" | "household";
  householdId?: string | null;
}): Promise<Item> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const name = params.name.trim();
  const description = (params.description || "").trim();
  const category = params.category || "Miscellaneous";
  const tagsJson = JSON.stringify(params.tags || []);
  const isFavorite = params.isFavorite ? 1 : 0;
  const locationId = params.locationId || null;
  const location = (params.location || "").trim();
  const scope = params.scope || "personal";
  const householdId = params.householdId || null;

  const locationPath = await resolveLocationPath(locationId, scope, householdId);

  await run(
    `
    INSERT INTO items (
      id, name, description, category, tags, isFavorite, locationId, location, locationPath, scope, householdId, createdAt, updatedAt, isDeleted
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0);
    `,
    [
      id,
      name,
      description,
      category,
      tagsJson,
      isFavorite,
      locationId,
      location,
      locationPath,
      scope,
      householdId,
      now,
      now,
    ],
  );

  const created = await getItemById(id);
  if (!created) throw new Error("Failed to create item");
  return created;
}

/**
 * Update an existing item.
 */
export async function updateItem(
  id: string,
  updates: {
    name?: string;
    description?: string;
    location?: string;
    category?: string;
    tags?: string[];
    isFavorite?: boolean;
    locationId?: string | null;
    scope?: "personal" | "household";
    householdId?: string | null;
  },
): Promise<void> {
  const existing = await getItemById(id);
  if (!existing) throw new Error("Item not found");

  const now = new Date().toISOString();
  const name = updates.name !== undefined ? updates.name.trim() : existing.name;
  const description = updates.description !== undefined ? updates.description.trim() : existing.description;
  const location = updates.location !== undefined ? updates.location.trim() : existing.location;
  const category = updates.category !== undefined ? updates.category : existing.category;
  const tagsJson = updates.tags !== undefined ? JSON.stringify(updates.tags) : JSON.stringify(existing.tags);
  const isFavorite = updates.isFavorite !== undefined ? (updates.isFavorite ? 1 : 0) : (existing.isFavorite ? 1 : 0);
  const locationId = updates.locationId !== undefined ? updates.locationId : existing.locationId;
  const scope = updates.scope !== undefined ? updates.scope : existing.scope;
  const householdId = updates.householdId !== undefined ? updates.householdId : existing.householdId;

  const locationPath = await resolveLocationPath(locationId, scope, householdId);

  await run(
    `
    UPDATE items
    SET name = ?,
        description = ?,
        location = ?,
        category = ?,
        tags = ?,
        isFavorite = ?,
        locationId = ?,
        locationPath = ?,
        scope = ?,
        householdId = ?,
        updatedAt = ?
    WHERE id = ?;
    `,
    [
      name,
      description,
      location,
      category,
      tagsJson,
      isFavorite,
      locationId,
      locationPath,
      scope,
      householdId,
      now,
      id,
    ],
  );
}

/**
 * Toggle favorite flag for an item.
 */
export async function toggleFavorite(id: string): Promise<boolean> {
  const existing = await getItemById(id);
  if (!existing) throw new Error("Item not found");

  const newStatus = !existing.isFavorite;
  const now = new Date().toISOString();

  await run(
    `UPDATE items SET isFavorite = ?, updatedAt = ? WHERE id = ?;`,
    [newStatus ? 1 : 0, now, id],
  );

  return newStatus;
}

/**
 * Get item by ID along with all its photos.
 */
export async function getItemById(id: string): Promise<ItemWithPhotos | null> {
  const row = await getFirst<DbItemRow>(
    `
    SELECT
      i.id,
      i.name,
      i.description,
      i.category,
      i.tags,
      i.isFavorite,
      i.locationId,
      i.location,
      i.locationPath,
      i.scope,
      i.householdId,
      i.createdAt,
      i.updatedAt,
      i.isDeleted,
      i.syncedAt,
      (
        SELECT p.localUri
        FROM photos p
        WHERE p.itemId = i.id AND p.isDeleted = 0
        ORDER BY p.isCover DESC, p.sortOrder ASC, p.createdAt ASC
        LIMIT 1
      ) as coverPhotoUri,
      (
        SELECT COUNT(p2.id)
        FROM photos p2
        WHERE p2.itemId = i.id AND p2.isDeleted = 0
      ) as photoCount
    FROM items i
    WHERE i.id = ? AND i.isDeleted = 0
    LIMIT 1;
    `,
    [id],
  );

  if (!row) return null;

  const item = mapRowToItem(row);
  const photos = await listPhotosForItem(id);

  return {
    ...item,
    photos,
  };
}

/**
 * Soft delete an item (marks tombstone for cloud sync).
 */
export async function deleteItem(id: string): Promise<void> {
  const now = new Date().toISOString();
  await run(
    `UPDATE items SET isDeleted = 1, updatedAt = ? WHERE id = ?;`,
    [now, id],
  );
  // Also mark photos deleted
  await run(
    `UPDATE photos SET isDeleted = 1, updatedAt = ? WHERE itemId = ?;`,
    [now, id],
  );
}

/**
 * Restore an item from undo or backup.
 */
export async function restoreItem(item: Item): Promise<void> {
  const now = new Date().toISOString();
  await run(
    `
    INSERT OR REPLACE INTO items (
      id, name, description, category, tags, isFavorite, locationId, location, locationPath, scope, householdId, createdAt, updatedAt, isDeleted
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0);
    `,
    [
      item.id,
      item.name,
      item.description || "",
      item.category || "Miscellaneous",
      JSON.stringify(item.tags || []),
      item.isFavorite ? 1 : 0,
      item.locationId ?? null,
      item.location || "",
      item.locationPath || "",
      item.scope || "personal",
      item.householdId ?? null,
      item.createdAt,
      now,
    ],
  );
}

/**
 * Generate duplicate name such as "Winter Jacket (Copy)" or "Winter Jacket (Copy 2)".
 */
export function generateDuplicateName(originalName: string, locale = defaultLocale): string {
  const trimmed = originalName.trim();
  const copy = createI18n(locale).t("copyLabel");
  const match = trimmed.match(/^(.*?) \((?:Copy|Kopija|Kopie)(?: (\d+))?\)$/);
  if (match) {
    const base = match[1];
    const num = match[2] ? parseInt(match[2], 10) + 1 : 2;
    return `${base} (${copy} ${num})`;
  }
  return `${trimmed} (${copy})`;
}

/**
 * Duplicate an existing item with its metadata, location, tags, and photos.
 */
export async function duplicateItem(sourceItemId: string, locale: Locale = defaultLocale): Promise<ItemWithPhotos> {
  const source = await getItemById(sourceItemId);
  if (!source) throw new Error("Item not found");

  const newId = randomUUID();
  const now = new Date().toISOString();
  const newName = generateDuplicateName(source.name, locale);

  await run(
    `
    INSERT INTO items (
      id, name, description, category, tags, isFavorite, locationId, location, locationPath, scope, householdId, createdAt, updatedAt, isDeleted
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0);
    `,
    [
      newId,
      newName,
      source.description || "",
      source.category || "Miscellaneous",
      JSON.stringify(source.tags || []),
      0, // Start un-favorited
      source.locationId ?? null,
      source.location || "",
      source.locationPath || "",
      source.scope || "personal",
      source.householdId ?? null,
      now,
      now,
    ],
  );

  // Duplicate photos (if any)
  if (source.photos && source.photos.length > 0) {
    await duplicatePhotosForItem(source.photos, newId);
  }

  const created = await getItemById(newId);
  if (!created) throw new Error("Failed to duplicate item");
  return created;
}

/**
 * Batch soft-delete multiple items.
 */
export async function batchDeleteItems(ids: string[]): Promise<void> {
  if (!ids || ids.length === 0) return;
  const now = new Date().toISOString();
  const placeholders = ids.map(() => "?").join(",");

  await run(
    `UPDATE items SET isDeleted = 1, updatedAt = ? WHERE id IN (${placeholders});`,
    [now, ...ids],
  );
  await run(
    `UPDATE photos SET isDeleted = 1, updatedAt = ? WHERE itemId IN (${placeholders});`,
    [now, ...ids],
  );
}

/**
 * Batch move multiple items to a new location.
 */
export async function batchMoveItems(
  ids: string[],
  targetLocationId: string | null,
  scope: "personal" | "household" = "personal",
  householdId: string | null = null,
): Promise<void> {
  if (!ids || ids.length === 0) return;
  const now = new Date().toISOString();
  const locationPath = await resolveLocationPath(targetLocationId, scope, householdId);
  const placeholders = ids.map(() => "?").join(",");

  await run(
    `UPDATE items SET locationId = ?, locationPath = ?, updatedAt = ? WHERE id IN (${placeholders});`,
    [targetLocationId, locationPath, now, ...ids],
  );
}

/**
 * Batch update category for multiple items.
 */
export async function batchUpdateCategory(
  ids: string[],
  category: string,
): Promise<void> {
  if (!ids || ids.length === 0) return;
  const now = new Date().toISOString();
  const placeholders = ids.map(() => "?").join(",");

  await run(
    `UPDATE items SET category = ?, updatedAt = ? WHERE id IN (${placeholders});`,
    [category, now, ...ids],
  );
}


// lib/backupService.ts
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { randomUUID } from "expo-crypto";
import { openDatabaseAsync } from "expo-sqlite";
import { getDb } from "./db";
import { inventoryNameKey, isReservedCategoryKey, isValidInventoryName, listPersonalCategoryDefinitions } from "./categoriesRepo";
import { listLocations, type Location } from "./locationsRepo";
import { listItems, type Item } from "./itemsRepo";
import { listAllPhotos, type ItemPhoto } from "./photosRepo";
import { ensurePhotosDirectory, getPhotoBase64 } from "./photoService";

export const BACKUP_FORMAT_VERSION = 2;

export type WhereIsItBackupPayload = {
  formatVersion: number;
  appName: string;
  appVersion: string;
  exportedAt: string;
  locations: Location[];
  items: Item[];
  photos: ItemPhoto[];
  photoData: Record<string, string>; // filename -> base64
  personalCategories?: string[]; // Required in format 2 and absent from format 1.
};

export type WherezitBackupPayload = WhereIsItBackupPayload;

export type ImportValidationResult = {
  isValid: boolean;
  error?: string;
  locationCount: number;
  itemCount: number;
  photoCount: number;
};

/**
 * Validate backup archive before attempting restore.
 * Ensures schema version matches and protects against path traversal or malicious structures.
 */
export function validateBackup(data: any): ImportValidationResult {
  if (!data || typeof data !== "object") {
    return { isValid: false, error: "Backup file is empty or not valid JSON", locationCount: 0, itemCount: 0, photoCount: 0 };
  }

  if (data.formatVersion !== 1 && data.formatVersion !== BACKUP_FORMAT_VERSION) {
    return {
      isValid: false,
      error: `Unsupported backup version (${data.formatVersion}). Please update Where Is It?.`,
      locationCount: 0,
      itemCount: 0,
      photoCount: 0,
    };
  }

  if (!Array.isArray(data.locations) || !Array.isArray(data.items)) {
    return { isValid: false, error: "Backup data is missing required items or locations lists", locationCount: 0, itemCount: 0, photoCount: 0 };
  }

  if (data.formatVersion === BACKUP_FORMAT_VERSION && !validCategoryDefinitions(data.personalCategories)) {
    return { isValid: false, error: "Backup has invalid or duplicate Personal categories", locationCount: 0, itemCount: 0, photoCount: 0 };
  }

  // Check for malicious file paths in photo records
  if (data.photoData && typeof data.photoData === "object") {
    for (const filename of Object.keys(data.photoData)) {
      if (filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
        return { isValid: false, error: "Dangerous file path detected in backup archive", locationCount: 0, itemCount: 0, photoCount: 0 };
      }
    }
  }

  return {
    isValid: true,
    locationCount: data.locations.length,
    itemCount: data.items.length,
    photoCount: Array.isArray(data.photos) ? data.photos.length : 0,
  };
}

function validCategoryDefinitions(names: unknown): names is string[] {
  if (!Array.isArray(names)) return false;

  const keys = new Set<string>();
  for (const name of names) {
    if (typeof name !== "string" || !isValidInventoryName(name)) return false;
    const key = inventoryNameKey(name);
    if (isReservedCategoryKey(key) || keys.has(key)) return false;
    keys.add(key);
  }
  return true;
}

/**
 * Export Personal inventory to a portable Where Is It? JSON file and open Share sheet.
 */
export async function exportLocalBackup(): Promise<string> {
  const personalCategories = await listPersonalCategoryDefinitions();
  const locations = await listLocations("personal");
  const items = await listItems({ scope: "personal" });
  const itemIds = new Set(items.map(({ id }) => id));
  const photos = (await listAllPhotos()).filter(({ itemId }) => itemIds.has(itemId));

  // Read photo data as base64
  const photoData: Record<string, string> = {};
  for (const photo of photos) {
    try {
      const info = await FileSystem.getInfoAsync(photo.localUri);
      if (info.exists) {
        const base64 = await getPhotoBase64(photo.localUri);
        const filename = photo.localUri.split("/").pop() || `${photo.id}.jpg`;
        photoData[filename] = base64;
      }
    } catch (e) {
      console.warn("Could not read photo for backup export:", photo.localUri, e);
    }
  }

  const payload: WhereIsItBackupPayload = {
    formatVersion: BACKUP_FORMAT_VERSION,
    appName: "Where Is It?",
    appVersion: "1.0.0",
    exportedAt: new Date().toISOString(),
    personalCategories,
    locations,
    items,
    photos,
    photoData,
  };

  const backupJson = JSON.stringify(payload, null, 2);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `where-is-it-backup-${timestamp}.json`;
  const filePath = `${FileSystem.documentDirectory ?? ""}${filename}`;

  await FileSystem.writeAsStringAsync(filePath, backupJson, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(filePath, {
      mimeType: "application/json",
      dialogTitle: "Save Where Is It? Inventory Backup",
      UTI: "public.json",
    });
  }

  return filePath;
}

/**
 * Restore an inventory from backup payload.
 * mode: 'replace' deletes current personal records before restore.
 * mode: 'merge' inserts or updates existing records.
 */
export async function restoreFromBackupPayload(
  payload: WhereIsItBackupPayload,
  mode: "replace" | "merge" = "replace",
): Promise<{ restoredItems: number; restoredLocations: number }> {
  const validation = validateBackup(payload);
  if (!validation.isValid) {
    throw new Error(validation.error || "Invalid backup payload");
  }

  const dbPath = (await getDb()).databasePath;
  const separator = dbPath.lastIndexOf("/");
  const db = await openDatabaseAsync(
    dbPath.slice(separator + 1),
    { useNewConnection: true },
    separator === -1 ? undefined : dbPath.slice(0, separator),
  );
  const createdFiles: string[] = [];
  let transactionStarted = false;

  try {
    // A dedicated connection keeps concurrent app writes out of the restore.
    await db.execAsync("PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;");
    transactionStarted = true;
    await db.execAsync("PRAGMA defer_foreign_keys = ON;");

    const locationIds = new Set(payload.locations.map(({ id }) => id));
    const itemIds = new Set(payload.items.map(({ id }) => id));
    if (locationIds.size !== payload.locations.length || itemIds.size !== payload.items.length) {
      throw new Error("This backup contains duplicate item or location IDs.");
    }
    const locations = new Map(
      (await db.getAllAsync<{ id: string; scope: string }>("SELECT id, scope FROM locations"))
        .map(({ id, scope }) => [id, scope]),
    );
    const items = new Map(
      (await db.getAllAsync<{ id: string; scope: string }>("SELECT id, scope FROM items"))
        .map(({ id, scope }) => [id, scope]),
    );
    for (const [archived, existing] of [[payload.locations, locations], [payload.items, items]] as const) {
      for (const { id, scope } of archived) {
        if ((scope && scope !== "personal") || (existing.has(id) && existing.get(id) !== "personal")) {
          throw new Error("This backup conflicts with a Household item or location.");
        }
      }
    }
    const knownLocation = (id: string | null | undefined) =>
      id == null || locationIds.has(id) || (mode === "merge" && locations.get(id) === "personal");
    if (payload.locations.some(({ parentId }) => !knownLocation(parentId)) ||
        payload.items.some(({ locationId }) => !knownLocation(locationId))) {
      throw new Error("This backup refers to a missing or non-Personal location.");
    }

    // Older archives could include Household photos without their parent items.
    const photos = (payload.photos ?? []).filter(({ itemId }) => itemIds.has(itemId));
    if (new Set(photos.map(({ id }) => id)).size !== photos.length) {
      throw new Error("This backup contains duplicate photo IDs.");
    }
    const existingPhotos = new Map(
      (await db.getAllAsync<Pick<ItemPhoto, "id" | "itemId" | "localUri">>(
        "SELECT id, itemId, localUri FROM photos",
      )).map((photo) => [photo.id, photo]),
    );
    for (const { id, itemId } of photos) {
      if (existingPhotos.has(id) && existingPhotos.get(id)?.itemId !== itemId) {
        throw new Error("This backup contains a photo ID already used by another item.");
      }
    }

    if (mode === "replace") {
      const retainedLocations = JSON.stringify([...locationIds]);
      const linkedHouseholdRecord = await db.getFirstAsync(
        `SELECT 1 FROM locations parent JOIN locations child ON child.parentId = parent.id
          WHERE parent.scope = 'personal' AND child.scope <> 'personal'
            AND parent.id NOT IN (SELECT value FROM json_each(?))
        UNION ALL
        SELECT 1 FROM locations parent JOIN items child ON child.locationId = parent.id
          WHERE parent.scope = 'personal' AND child.scope <> 'personal'
            AND parent.id NOT IN (SELECT value FROM json_each(?))
        LIMIT 1`,
        [retainedLocations, retainedLocations],
      );
      if (linkedHouseholdRecord) {
        throw new Error("Replace would remove a location used by Household inventory.");
      }

      await db.runAsync(
        `DELETE FROM photos WHERE itemId IN (SELECT id FROM items WHERE scope = 'personal')
          AND id NOT IN (SELECT value FROM json_each(?))`,
        [JSON.stringify(photos.map(({ id }) => id))],
      );
      await db.runAsync(
        "DELETE FROM items WHERE scope = 'personal' AND id NOT IN (SELECT value FROM json_each(?))",
        [JSON.stringify([...itemIds])],
      );
      await db.runAsync(
        "DELETE FROM locations WHERE scope = 'personal' AND id NOT IN (SELECT value FROM json_each(?))",
        [retainedLocations],
      );
    }

    if (payload.formatVersion === BACKUP_FORMAT_VERSION) {
      if (mode === "replace") await db.runAsync("DELETE FROM personal_categories;");
      for (const name of payload.personalCategories ?? []) {
        await db.runAsync(
          `INSERT INTO personal_categories (nameKey, name) VALUES (?, ?)
           ON CONFLICT(nameKey) DO NOTHING;`,
          [inventoryNameKey(name), name.trim()],
        );
      }
    }

    // 1. Restore Locations
    for (const loc of payload.locations) {
      await db.runAsync(
        `
        INSERT INTO locations (
          id, name, parentId, description, icon, color, sortOrder, scope, householdId, createdAt, updatedAt, isDeleted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          parentId = excluded.parentId,
          description = excluded.description,
          icon = excluded.icon,
          color = excluded.color,
          sortOrder = excluded.sortOrder,
          createdAt = excluded.createdAt,
          updatedAt = excluded.updatedAt,
          isDeleted = excluded.isDeleted,
          syncedAt = NULL;
        `,
        [
          loc.id,
          loc.name,
          loc.parentId ?? null,
          loc.description || "",
          loc.icon || "folder-outline",
          loc.color || "#4F8A8B",
          loc.sortOrder || 0,
          "personal",
          null,
          loc.createdAt,
          loc.updatedAt || loc.createdAt,
          loc.isDeleted || 0,
        ],
      );
    }

    // 2. Restore Items
    for (const item of payload.items) {
      await db.runAsync(
        `
        INSERT INTO items (
          id, name, description, category, tags, isFavorite, locationId, location, locationPath, scope, householdId, createdAt, updatedAt, isDeleted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          description = excluded.description,
          category = excluded.category,
          tags = excluded.tags,
          isFavorite = excluded.isFavorite,
          locationId = excluded.locationId,
          location = excluded.location,
          locationPath = excluded.locationPath,
          createdAt = excluded.createdAt,
          updatedAt = excluded.updatedAt,
          isDeleted = excluded.isDeleted,
          syncedAt = NULL;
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
          "personal",
          null,
          item.createdAt,
          item.updatedAt || item.createdAt,
          item.isDeleted || 0,
        ],
      );
    }

    let photoDirectory: string | undefined;
    for (const photo of photos) {
      const originalFilename = photo.localUri.split("/").pop() || `${photo.id}.jpg`;
      const base64 = Object.prototype.hasOwnProperty.call(payload.photoData ?? {}, originalFilename)
        ? payload.photoData[originalFilename]
        : undefined;
      let localUri = existingPhotos.get(photo.id)?.localUri;

      if (base64) {
        photoDirectory ??= await ensurePhotosDirectory();
        const extension = originalFilename.toLowerCase().endsWith(".png") ? "png" : "jpg";
        localUri = `${photoDirectory}restore-${randomUUID()}.${extension}`;
        if ((await FileSystem.getInfoAsync(localUri)).exists) {
          throw new Error("Could not reserve a new photo file for restore.");
        }
        // Record the fresh path before writing so a partial write can also be removed.
        createdFiles.push(localUri);
        await FileSystem.writeAsStringAsync(localUri, base64, { encoding: FileSystem.EncodingType.Base64 });
      }
      if (!localUri) continue;

      await db.runAsync(
        `INSERT INTO photos (
          id, itemId, localUri, remoteUrl, isCover, sortOrder, createdAt, updatedAt, isDeleted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          localUri = excluded.localUri,
          remoteUrl = excluded.remoteUrl,
          isCover = excluded.isCover,
          sortOrder = excluded.sortOrder,
          createdAt = excluded.createdAt,
          updatedAt = excluded.updatedAt,
          isDeleted = excluded.isDeleted,
          syncedAt = NULL;`,
        [
          photo.id,
          photo.itemId,
          localUri,
          photo.remoteUrl ?? null,
          photo.isCover || 0,
          photo.sortOrder || 0,
          photo.createdAt,
          photo.updatedAt || photo.createdAt,
          photo.isDeleted || 0,
        ],
      );
    }

    await db.execAsync("COMMIT;");
    return {
      restoredLocations: payload.locations.length,
      restoredItems: payload.items.length,
    };
  } catch (error) {
    if (transactionStarted && await db.execAsync("ROLLBACK;").then(() => true, () => false)) {
      await Promise.allSettled(createdFiles.map((uri) => FileSystem.deleteAsync(uri, { idempotent: true })));
    }
    throw error;
  } finally {
    await db.closeAsync().catch(() => {});
  }
}

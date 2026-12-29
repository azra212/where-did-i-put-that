// lib/photosRepo.ts
import { randomUUID } from "expo-crypto";
import { getAll, getFirst, run } from "./db";

export type ItemPhoto = {
  id: string;
  itemId: string;
  localUri: string;
  remoteUrl: string | null;
  isCover: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  isDeleted: number;
  syncedAt: string | null;
};

/**
 * List all active photos for a given item.
 */
export async function listPhotosForItem(itemId: string): Promise<ItemPhoto[]> {
  return getAll<ItemPhoto>(
    `
    SELECT * FROM photos
    WHERE itemId = ? AND isDeleted = 0
    ORDER BY isCover DESC, sortOrder ASC, createdAt ASC;
    `,
    [itemId],
  );
}

/**
 * Get the cover photo for an item.
 */
export async function getCoverPhotoForItem(itemId: string): Promise<ItemPhoto | null> {
  const photo = await getFirst<ItemPhoto>(
    `
    SELECT * FROM photos
    WHERE itemId = ? AND isDeleted = 0
    ORDER BY isCover DESC, sortOrder ASC, createdAt ASC
    LIMIT 1;
    `,
    [itemId],
  );
  return photo;
}

/**
 * Add a photo record for an item.
 */
export async function addPhoto(params: {
  itemId: string;
  localUri: string;
  remoteUrl?: string | null;
  isCover?: boolean;
  sortOrder?: number;
}): Promise<ItemPhoto> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const isCoverVal = params.isCover ? 1 : 0;
  const sortOrder = params.sortOrder ?? 0;

  if (isCoverVal === 1) {
    // Demote any existing cover photo for this item
    await run(
      `UPDATE photos SET isCover = 0, updatedAt = ? WHERE itemId = ?;`,
      [now, params.itemId],
    );
  } else {
    // If this is the only photo for the item, make it cover automatically
    const existing = await listPhotosForItem(params.itemId);
    if (existing.length === 0) {
      return addPhoto({ ...params, isCover: true });
    }
  }

  await run(
    `
    INSERT INTO photos (id, itemId, localUri, remoteUrl, isCover, sortOrder, createdAt, updatedAt, isDeleted)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0);
    `,
    [id, params.itemId, params.localUri, params.remoteUrl ?? null, isCoverVal, sortOrder, now, now],
  );

  const created = await getFirst<ItemPhoto>(
    `SELECT * FROM photos WHERE id = ?;`,
    [id],
  );
  if (!created) throw new Error("Failed to insert photo");
  return created;
}

/**
 * Set a photo as the cover photo for its item.
 */
export async function setCoverPhoto(itemId: string, photoId: string): Promise<void> {
  const now = new Date().toISOString();
  await run(
    `UPDATE photos SET isCover = 0, updatedAt = ? WHERE itemId = ?;`,
    [now, itemId],
  );
  await run(
    `UPDATE photos SET isCover = 1, updatedAt = ? WHERE id = ?;`,
    [now, photoId],
  );
}

/**
 * Soft delete a photo.
 */
export async function deletePhoto(photoId: string): Promise<void> {
  const now = new Date().toISOString();
  await run(
    `UPDATE photos SET isDeleted = 1, updatedAt = ? WHERE id = ?;`,
    [now, photoId],
  );
}

/**
 * List all active photos (for backups and sync).
 */
export async function listAllPhotos(): Promise<ItemPhoto[]> {
  return getAll<ItemPhoto>(
    `SELECT * FROM photos WHERE isDeleted = 0;`,
  );
}

// lib/photoService.ts
import * as FileSystem from "expo-file-system/legacy";
import { randomUUID } from "expo-crypto";
import { addPhoto, deletePhoto as softDeletePhoto, setCoverPhoto, type ItemPhoto } from "./photosRepo";

const PHOTOS_DIR = `${FileSystem.documentDirectory ?? ""}where_is_it_photos/`;

/**
 * Ensure persistent photos directory exists.
 */
export async function ensurePhotosDirectory(): Promise<string> {
  const dirInfo = await FileSystem.getInfoAsync(PHOTOS_DIR);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(PHOTOS_DIR, { intermediates: true });
  }
  return PHOTOS_DIR;
}

/**
 * Save an image from a temporary URI (camera or picker) to durable application storage.
 */
export async function savePhotoLocally(
  tempUri: string,
  itemId: string,
  isCover: boolean = false,
): Promise<ItemPhoto> {
  await ensurePhotosDirectory();

  const photoId = randomUUID();
  const fileExtension = tempUri.endsWith(".png") ? "png" : "jpg";
  const permanentFilename = `${photoId}.${fileExtension}`;
  const permanentUri = `${PHOTOS_DIR}${permanentFilename}`;

  // Copy from temporary path to app-managed durable location
  await FileSystem.copyAsync({
    from: tempUri,
    to: permanentUri,
  });

  // Record in SQLite database
  return addPhoto({
    itemId,
    localUri: permanentUri,
    isCover,
  });
}

/**
 * Delete a photo both from database and disk.
 */
export async function removePhoto(photo: ItemPhoto): Promise<void> {
  await softDeletePhoto(photo.id);

  try {
    const fileInfo = await FileSystem.getInfoAsync(photo.localUri);
    if (fileInfo.exists) {
      await FileSystem.deleteAsync(photo.localUri, { idempotent: true });
    }
  } catch (err) {
    console.warn("Could not delete photo file from storage:", err);
  }
}

/**
 * Duplicate photos from an existing item to a new item.
 * Copies the underlying photo files on disk so each item has independent files.
 */
export async function duplicatePhotosForItem(
  sourcePhotos: ItemPhoto[],
  targetItemId: string,
): Promise<ItemPhoto[]> {
  await ensurePhotosDirectory();
  const duplicated: ItemPhoto[] = [];

  for (const photo of sourcePhotos) {
    let newLocalUri = photo.localUri;
    try {
      const fileInfo = await FileSystem.getInfoAsync(photo.localUri);
      if (fileInfo.exists) {
        const photoId = randomUUID();
        const fileExtension = photo.localUri.endsWith(".png") ? "png" : "jpg";
        const newFilename = `${photoId}.${fileExtension}`;
        newLocalUri = `${PHOTOS_DIR}${newFilename}`;

        await FileSystem.copyAsync({
          from: photo.localUri,
          to: newLocalUri,
        });
      }
    } catch (err) {
      console.warn("Could not copy photo file for duplicated item:", err);
    }

    const createdPhoto = await addPhoto({
      itemId: targetItemId,
      localUri: newLocalUri,
      remoteUrl: photo.remoteUrl,
      isCover: Boolean(photo.isCover),
      sortOrder: photo.sortOrder,
    });
    duplicated.push(createdPhoto);
  }

  return duplicated;
}

/**
 * Read photo as Base64 string (used for backups and Gemini AI vision submission).
 */
export async function getPhotoBase64(uri: string): Promise<string> {
  return FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
}

/**
 * Write a base64 encoded photo to durable disk (used for backup restore and sync download).
 */
export async function writePhotoFromBase64(
  filename: string,
  base64Data: string,
): Promise<string> {
  await ensurePhotosDirectory();
  const fileUri = `${PHOTOS_DIR}${filename}`;
  await FileSystem.writeAsStringAsync(fileUri, base64Data, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return fileUri;
}

export { setCoverPhoto };

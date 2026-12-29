// lib/syncEngine.ts
import { collection, doc, getDocs, query, setDoc, where, Timestamp } from "firebase/firestore";
import { ref, uploadString, getDownloadURL } from "firebase/storage";
import { firestore, storage, isFirebaseConfigured } from "./firebase";
import { getAll, run } from "./db";
import { type Item } from "./itemsRepo";
import { type Location } from "./locationsRepo";
import { type ItemPhoto } from "./photosRepo";
import { getPhotoBase64, writePhotoFromBase64 } from "./photoService";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type SyncStatus = "synced" | "syncing" | "offline" | "pending" | "error";

const STORAGE_KEY_LAST_SYNC = "@whereisit_last_sync_timestamp";

export class SyncEngine {
  private static instance: SyncEngine;
  private currentStatus: SyncStatus = "synced";
  private listeners: Array<(status: SyncStatus) => void> = [];
  private lastError: string | null = null;

  private constructor() {}

  static getInstance(): SyncEngine {
    if (!SyncEngine.instance) {
      SyncEngine.instance = new SyncEngine();
    }
    return SyncEngine.instance;
  }

  getStatus(): SyncStatus {
    return this.currentStatus;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  subscribe(listener: (status: SyncStatus) => void): () => void {
    this.listeners.push(listener);
    listener(this.currentStatus);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private setStatus(status: SyncStatus, error: string | null = null) {
    this.currentStatus = status;
    this.lastError = error;
    for (const listener of this.listeners) {
      listener(status);
    }
  }

  /**
   * Execute full bi-directional synchronization.
   * Runs only for authenticated Pro users or household members.
   */
  async sync(params: {
    userId: string;
    scope: "personal" | "household";
    householdId?: string | null;
  }): Promise<{ pushed: number; pulled: number }> {
    if (!isFirebaseConfigured()) {
      this.setStatus("offline");
      return { pushed: 0, pulled: 0 };
    }

    try {
      this.setStatus("syncing");

      const targetPath =
        params.scope === "household" && params.householdId
          ? `households/${params.householdId}`
          : `users/${params.userId}`;

      let pushedCount = 0;
      let pulledCount = 0;

      const now = new Date().toISOString();
      const lastSync = (await AsyncStorage.getItem(`${STORAGE_KEY_LAST_SYNC}_${params.scope}`)) || "1970-01-01T00:00:00.000Z";

      // ==========================================
      // 1. PUSH PENDING LOCAL CHANGES TO FIRESTORE
      // ==========================================

      // 1a. Pending Locations
      const pendingLocations = await getAll<Location>(
        `
        SELECT * FROM locations
        WHERE scope = ? AND (syncedAt IS NULL OR datetime(updatedAt) > datetime(syncedAt));
        `,
        [params.scope],
      );

      for (const loc of pendingLocations) {
        const locRef = doc(firestore, `${targetPath}/locations`, loc.id);
        await setDoc(
          locRef,
          {
            id: loc.id,
            name: loc.name,
            parentId: loc.parentId,
            description: loc.description,
            icon: loc.icon,
            color: loc.color,
            sortOrder: loc.sortOrder,
            scope: loc.scope,
            householdId: loc.householdId,
            createdAt: loc.createdAt,
            updatedAt: loc.updatedAt,
            isDeleted: Boolean(loc.isDeleted),
            syncedAt: now,
          },
          { merge: true },
        );

        await run(`UPDATE locations SET syncedAt = ? WHERE id = ?;`, [now, loc.id]);
        pushedCount++;
      }

      // 1b. Pending Items
      const pendingItems = await getAll<Item>(
        `
        SELECT * FROM items
        WHERE scope = ? AND (syncedAt IS NULL OR datetime(updatedAt) > datetime(syncedAt));
        `,
        [params.scope],
      );

      for (const item of pendingItems) {
        const itemRef = doc(firestore, `${targetPath}/items`, item.id);
        await setDoc(
          itemRef,
          {
            id: item.id,
            name: item.name,
            description: item.description,
            category: item.category,
            tags: item.tags,
            isFavorite: Boolean(item.isFavorite),
            locationId: item.locationId,
            location: item.location,
            locationPath: item.locationPath,
            scope: item.scope,
            householdId: item.householdId,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
            isDeleted: Boolean(item.isDeleted),
            syncedAt: now,
          },
          { merge: true },
        );

        await run(`UPDATE items SET syncedAt = ? WHERE id = ?;`, [now, item.id]);
        pushedCount++;
      }

      // 1c. Pending Photos (Upload bytes to Firebase Storage)
      const pendingPhotos = await getAll<ItemPhoto>(
        `
        SELECT * FROM photos
        WHERE (syncedAt IS NULL OR datetime(updatedAt) > datetime(syncedAt)) AND isDeleted = 0;
        `,
      );

      for (const photo of pendingPhotos) {
        try {
          if (!photo.remoteUrl) {
            const base64 = await getPhotoBase64(photo.localUri);
            const storagePath = `${targetPath}/photos/${photo.id}.jpg`;
            const photoStorageRef = ref(storage, storagePath);

            await uploadString(photoStorageRef, base64, "base64", {
              contentType: "image/jpeg",
            });
            const downloadUrl = await getDownloadURL(photoStorageRef);

            await run(
              `UPDATE photos SET remoteUrl = ?, syncedAt = ? WHERE id = ?;`,
              [downloadUrl, now, photo.id],
            );
          } else {
            await run(`UPDATE photos SET syncedAt = ? WHERE id = ?;`, [now, photo.id]);
          }
          pushedCount++;
        } catch (photoErr) {
          console.warn("Could not upload photo to storage:", photo.id, photoErr);
        }
      }

      // ==========================================
      // 2. PULL REMOTE CHANGES FROM FIRESTORE
      // ==========================================

      // 2a. Pull remote locations
      const remoteLocQuery = query(
        collection(firestore, `${targetPath}/locations`),
        where("updatedAt", ">", lastSync),
      );
      const remoteLocSnap = await getDocs(remoteLocQuery);

      for (const docSnap of remoteLocSnap.docs) {
        const data = docSnap.data();
        await run(
          `
          INSERT OR REPLACE INTO locations (
            id, name, parentId, description, icon, color, sortOrder, scope, householdId, createdAt, updatedAt, isDeleted, syncedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
          `,
          [
            data.id,
            data.name,
            data.parentId ?? null,
            data.description || "",
            data.icon || "folder-outline",
            data.color || "#4F8A8B",
            data.sortOrder || 0,
            params.scope,
            params.householdId ?? null,
            data.createdAt,
            data.updatedAt,
            data.isDeleted ? 1 : 0,
            now,
          ],
        );
        pulledCount++;
      }

      // 2b. Pull remote items
      const remoteItemQuery = query(
        collection(firestore, `${targetPath}/items`),
        where("updatedAt", ">", lastSync),
      );
      const remoteItemSnap = await getDocs(remoteItemQuery);

      for (const docSnap of remoteItemSnap.docs) {
        const data = docSnap.data();
        await run(
          `
          INSERT OR REPLACE INTO items (
            id, name, description, category, tags, isFavorite, locationId, location, locationPath, scope, householdId, createdAt, updatedAt, isDeleted, syncedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
          `,
          [
            data.id,
            data.name,
            data.description || "",
            data.category || "Miscellaneous",
            JSON.stringify(data.tags || []),
            data.isFavorite ? 1 : 0,
            data.locationId ?? null,
            data.location || "",
            data.locationPath || "",
            params.scope,
            params.householdId ?? null,
            data.createdAt,
            data.updatedAt,
            data.isDeleted ? 1 : 0,
            now,
          ],
        );
        pulledCount++;
      }

      // Save last sync timestamp
      await AsyncStorage.setItem(`${STORAGE_KEY_LAST_SYNC}_${params.scope}`, now);
      this.setStatus("synced");

      return { pushed: pushedCount, pulled: pulledCount };
    } catch (err: any) {
      console.error("Sync error:", err);
      this.setStatus("error", err.message || "Cloud synchronization failed");
      throw err;
    }
  }
}

export const syncEngine = SyncEngine.getInstance();

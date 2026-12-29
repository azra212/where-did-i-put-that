// lib/db.ts
import { randomUUID } from "expo-crypto";
import { getInfoAsync } from "expo-file-system/legacy";
import * as SQLite from "expo-sqlite";
import { Platform } from "react-native";
import { DEFAULT_ROOMS } from "./defaultRooms";
import { createI18n, defaultLocale, type Locale } from "./i18n";

const CURRENT_DB_NAME = "whereisit.db";
const LEGACY_DB_NAME = "where-did-i-put-that.db";

type InventoryDatabase = {
  database: SQLite.SQLiteDatabase;
  hasSeparateLegacyDatabase: boolean;
};

let inventoryDatabase: Promise<InventoryDatabase> | undefined;

/**
 * Current schema version of Where Is It? database.
 * Increment this when you change tables/columns.
 */
export const SCHEMA_VERSION = 8;

async function openInventoryDatabase(locale: Locale): Promise<InventoryDatabase> {
  let databaseName = CURRENT_DB_NAME;
  let hasSeparateLegacyDatabase = false;

  if (Platform.OS !== "web") {
    const directory = SQLite.defaultDatabaseDirectory;
    const directoryUri = directory.startsWith("file://") ? directory : `file://${directory}`;
    const baseUri = directoryUri.replace(/\/$/, "");
    const [current, legacy] = await Promise.all([
      getInfoAsync(`${baseUri}/${CURRENT_DB_NAME}`),
      getInfoAsync(`${baseUri}/${LEGACY_DB_NAME}`),
    ]);

    if (current.isDirectory || legacy.isDirectory) {
      throw new Error("An inventory database path points to a directory.");
    }

    if (legacy.exists && !current.exists) {
      // Upgrade the original SQLite file in place so its WAL stays with it.
      databaseName = LEGACY_DB_NAME;
    }
    hasSeparateLegacyDatabase = current.exists && legacy.exists;
  }

  const database = await SQLite.openDatabaseAsync(databaseName);
  try {
    await migrateDatabase(database, locale);
    return { database, hasSeparateLegacyDatabase };
  } catch (error) {
    await database.closeAsync().catch(() => {});
    throw error;
  }
}

function getInventoryDatabase(locale = defaultLocale): Promise<InventoryDatabase> {
  if (!inventoryDatabase) {
    inventoryDatabase = openInventoryDatabase(locale).catch((error) => {
      inventoryDatabase = undefined;
      throw error;
    });
  }
  return inventoryDatabase;
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  return (await getInventoryDatabase()).database;
}

export async function initDb(locale = defaultLocale) {
  const { hasSeparateLegacyDatabase } = await getInventoryDatabase(locale);
  return { hasSeparateLegacyDatabase };
}

/**
 * Helper to check if a column exists on a table.
 */
async function columnExists(
  database: SQLite.SQLiteDatabase,
  table: string,
  column: string,
): Promise<boolean> {
  const cols = await database.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${table});`,
  );
  return cols.some((c) => c.name === column);
}

async function migrateDatabase(database: SQLite.SQLiteDatabase, locale = defaultLocale) {
  const { t } = createI18n(locale);
  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
  `);

  await database.execAsync("BEGIN IMMEDIATE;");
  try {
    const row = await database.getFirstAsync<{ user_version: number }>(
      `PRAGMA user_version;`,
    );
    const currentVersion = row?.user_version ?? 0;

    if (currentVersion > SCHEMA_VERSION) {
      throw new Error("This inventory requires a newer version of Where Is It?");
    }

    /**
     * v1 — initial items table
     */
    if (currentVersion < 1) {
      await database.execAsync(`
        CREATE TABLE IF NOT EXISTS items (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          location TEXT NOT NULL DEFAULT '',
          createdAt TEXT NOT NULL
        );
      `);
    }

    /**
     * v2 — ensure location column exists
     */
    if (currentVersion < 2) {
      if (!(await columnExists(database, "items", "location"))) {
        await database.execAsync(
          `ALTER TABLE items ADD COLUMN location TEXT NOT NULL DEFAULT '';`,
        );
      }
    }

    /**
     * v3 — rooms table
     */
    if (currentVersion < 3) {
      await database.execAsync(`
        CREATE TABLE IF NOT EXISTS rooms (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          places TEXT NOT NULL DEFAULT '',
          icon TEXT NOT NULL DEFAULT 'home',
          createdAt TEXT NOT NULL
        );
      `);

      for (const room of DEFAULT_ROOMS) {
        await database.runAsync(
          `
          INSERT INTO rooms (id, name, places, icon, createdAt)
          VALUES (?, ?, '', ?, ?);
          `,
          [randomUUID(), t(room.messageKey), room.icon, new Date().toISOString()],
        );
      }
    }

    /**
     * v4 — link items to rooms
     */
    if (currentVersion < 4) {
      if (!(await columnExists(database, "items", "roomId"))) {
        await database.execAsync(`
          ALTER TABLE items 
          ADD COLUMN roomId TEXT 
          REFERENCES rooms(id) 
          ON DELETE SET NULL;
        `);
      }
    }

    /**
     * v5 — category on items
     */
    if (currentVersion < 5) {
      if (!(await columnExists(database, "items", "category"))) {
        await database.execAsync(
          `ALTER TABLE items ADD COLUMN category TEXT NOT NULL DEFAULT 'Miscellaneous';`,
        );
      }
    }

    /**
     * v6 — icon on rooms
     */
    if (currentVersion < 6) {
      if (!(await columnExists(database, "rooms", "icon"))) {
        await database.execAsync(
          `ALTER TABLE rooms ADD COLUMN icon TEXT NOT NULL DEFAULT 'home';`,
        );
      }
    }

    /**
     * v7 — Where Is It? Commercial Architecture:
     * - Hierarchical Locations table (UUID, name, parentId, icon, color, description, sortOrder, scope, householdId, timestamps, tombstone)
     * - Migrate legacy rooms into locations
     * - Extend items table (description, tags, isFavorite, locationId, locationPath, scope, householdId, updatedAt, isDeleted, syncedAt)
     * - Photos table (itemId, localUri, remoteUrl, isCover, sortOrder, timestamps, tombstone)
     */
    if (currentVersion < 7) {
      // 1. Create locations table
      await database.execAsync(`
        CREATE TABLE IF NOT EXISTS locations (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          parentId TEXT REFERENCES locations(id) ON DELETE SET NULL,
          description TEXT NOT NULL DEFAULT '',
          icon TEXT NOT NULL DEFAULT 'folder-outline',
          color TEXT NOT NULL DEFAULT '#4F8A8B',
          sortOrder INTEGER NOT NULL DEFAULT 0,
          scope TEXT NOT NULL DEFAULT 'personal',
          householdId TEXT,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          isDeleted INTEGER NOT NULL DEFAULT 0,
          syncedAt TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_locations_parentId ON locations(parentId);
        CREATE INDEX IF NOT EXISTS idx_locations_scope ON locations(scope);
      `);

      // 2. Migrate existing rooms into locations if rooms table exists
      const roomsTableExists = await database.getFirstAsync<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type='table' AND name='rooms';`,
      );
      if (roomsTableExists) {
        await database.execAsync(`
          INSERT OR IGNORE INTO locations (id, name, parentId, description, icon, color, sortOrder, scope, createdAt, updatedAt, isDeleted)
          SELECT id, name, NULL, places, icon, '#4F8A8B', 0, 'personal', createdAt, createdAt, 0
          FROM rooms;
        `);
      }

      // If no locations exist (fresh database), seed default primary locations
      const locCount = await database.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) as count FROM locations WHERE isDeleted = 0;`,
      );
      if (!locCount || locCount.count === 0) {
        const now = new Date().toISOString();
        for (const defaultRoom of DEFAULT_ROOMS) {
          await database.runAsync(
            `INSERT INTO locations (id, name, parentId, description, icon, color, sortOrder, scope, createdAt, updatedAt, isDeleted)
             VALUES (?, ?, NULL, '', ?, '#4F8A8B', 0, 'personal', ?, ?, 0);`,
            [randomUUID(), t(defaultRoom.messageKey), defaultRoom.icon || "folder-outline", now, now],
          );
        }
      }

      // 3. Extend items table with new fields
      if (!(await columnExists(database, "items", "description"))) {
        await database.execAsync(`ALTER TABLE items ADD COLUMN description TEXT NOT NULL DEFAULT '';`);
      }
      if (!(await columnExists(database, "items", "tags"))) {
        await database.execAsync(`ALTER TABLE items ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';`);
      }
      if (!(await columnExists(database, "items", "isFavorite"))) {
        await database.execAsync(`ALTER TABLE items ADD COLUMN isFavorite INTEGER NOT NULL DEFAULT 0;`);
      }
      if (!(await columnExists(database, "items", "locationId"))) {
        await database.execAsync(`ALTER TABLE items ADD COLUMN locationId TEXT REFERENCES locations(id) ON DELETE SET NULL;`);
      }
      if (!(await columnExists(database, "items", "locationPath"))) {
        await database.execAsync(`ALTER TABLE items ADD COLUMN locationPath TEXT NOT NULL DEFAULT '';`);
      }
      if (!(await columnExists(database, "items", "scope"))) {
        await database.execAsync(`ALTER TABLE items ADD COLUMN scope TEXT NOT NULL DEFAULT 'personal';`);
      }
      if (!(await columnExists(database, "items", "householdId"))) {
        await database.execAsync(`ALTER TABLE items ADD COLUMN householdId TEXT;`);
      }
      if (!(await columnExists(database, "items", "updatedAt"))) {
        await database.execAsync(`ALTER TABLE items ADD COLUMN updatedAt TEXT NOT NULL DEFAULT '';`);
        await database.execAsync(`UPDATE items SET updatedAt = createdAt WHERE updatedAt = '';`);
      }
      if (!(await columnExists(database, "items", "isDeleted"))) {
        await database.execAsync(`ALTER TABLE items ADD COLUMN isDeleted INTEGER NOT NULL DEFAULT 0;`);
      }
      if (!(await columnExists(database, "items", "syncedAt"))) {
        await database.execAsync(`ALTER TABLE items ADD COLUMN syncedAt TEXT;`);
      }

      // Populate locationId from legacy roomId if present
      if (await columnExists(database, "items", "roomId")) {
        await database.execAsync(`
          UPDATE items
          SET locationId = roomId
          WHERE (locationId IS NULL OR locationId = '') AND roomId IS NOT NULL;
        `);
      }

      // 4. Create photos table
      await database.execAsync(`
        CREATE TABLE IF NOT EXISTS photos (
          id TEXT PRIMARY KEY NOT NULL,
          itemId TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
          localUri TEXT NOT NULL,
          remoteUrl TEXT,
          isCover INTEGER NOT NULL DEFAULT 0,
          sortOrder INTEGER NOT NULL DEFAULT 0,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          isDeleted INTEGER NOT NULL DEFAULT 0,
          syncedAt TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_photos_itemId ON photos(itemId);
        CREATE INDEX IF NOT EXISTS idx_items_locationId ON items(locationId);
        CREATE INDEX IF NOT EXISTS idx_items_category ON items(category);
        CREATE INDEX IF NOT EXISTS idx_items_isFavorite ON items(isFavorite);
        CREATE INDEX IF NOT EXISTS idx_items_scope ON items(scope);
      `);
    }

    if (currentVersion < 8) {
      await database.execAsync(`
        CREATE TABLE IF NOT EXISTS personal_categories (
          nameKey TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL
        );
      `);
    }

    if (currentVersion < SCHEMA_VERSION) {
      await database.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
    }
    await database.execAsync("COMMIT;");
  } catch (error) {
    await database.execAsync("ROLLBACK;").catch(() => {});
    throw error;
  }
}

/**
 * Helper: run a SQL statement (INSERT/UPDATE/DELETE)
 */
export async function run(sql: string, params: SQLite.SQLiteBindValue[] = []) {
  const database = await getDb();
  return database.runAsync(sql, params);
}

/**
 * Helper: get all rows from a SELECT
 */
export async function getAll<T>(
  sql: string,
  params: SQLite.SQLiteBindValue[] = [],
): Promise<T[]> {
  const database = await getDb();
  return database.getAllAsync<T>(sql, params);
}

/**
 * Helper: get the first row (or null)
 */
export async function getFirst<T>(
  sql: string,
  params: SQLite.SQLiteBindValue[] = [],
): Promise<T | null> {
  const database = await getDb();
  const row = await database.getFirstAsync<T>(sql, params);
  return row ?? null;
}

/**
 * Execute raw batch SQL statements
 */
export async function exec(sql: string) {
  const database = await getDb();
  return database.execAsync(sql);
}

/**
 * Development helper: drop and recreate DB schema.
 */
export async function resetDb() {
  const database = await getDb();

  await database.execAsync("BEGIN TRANSACTION;");
  try {
    await database.execAsync(`DROP TABLE IF EXISTS personal_categories;`);
    await database.execAsync(`DROP TABLE IF EXISTS photos;`);
    await database.execAsync(`DROP TABLE IF EXISTS items;`);
    await database.execAsync(`DROP TABLE IF EXISTS locations;`);
    await database.execAsync(`DROP TABLE IF EXISTS rooms;`);

    await database.execAsync(`PRAGMA user_version = 0;`);

    await database.execAsync("COMMIT;");
  } catch (e) {
    await database.execAsync("ROLLBACK;");
    throw e;
  }

  await migrateDatabase(database);
}

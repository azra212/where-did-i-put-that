import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { WhereIsItBackupPayload } from "../lib/backupService";
import { formatLocationLabelCode, formatLocationQrUri, parseLocationLabelCode, parseLocationQrUri } from "../lib/qrService";

const Sqlite = process.getBuiltinModule?.("node:sqlite")?.DatabaseSync;
const describeWithSqlite = Sqlite ? describe : describe.skip;
const now = "2026-01-01T00:00:00.000Z";
const householdPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
const personalPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNg+M8AAAICAQB7CYF4AAAAAElFTkSuQmCC";
const backupPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC";

describeWithSqlite("Personal restore with on-disk SQLite and photos", () => {
  let root: string;
  let media: string;
  let db: DatabaseSync;
  let restore: typeof import("../lib/backupService").restoreFromBackupPayload;
  let exportBackup: typeof import("../lib/backupService").exportLocalBackup;
  let listItemCategories: typeof import("../lib/categoriesRepo").listItemCategories;
  let labelRepo: typeof import("../lib/locationsRepo");
  let photoReads: string[];
  let householdBefore: unknown;
  let personalBefore: unknown;
  let failFileWrite: boolean;
  let writes: string[];

  const photoUri = (name: string) => pathToFileURL(join(media, name)).href;

  const rows = (scope: string) => ({
    locations: db.prepare("SELECT * FROM locations WHERE scope = ? ORDER BY id").all(scope),
    items: db.prepare("SELECT * FROM items WHERE scope = ? ORDER BY id").all(scope),
    photos: db.prepare(`
      SELECT photos.* FROM photos JOIN items ON items.id = photos.itemId
      WHERE items.scope = ? ORDER BY photos.id`
    ).all(scope),
  });

  const definitions = () => db.prepare("SELECT name FROM personal_categories ORDER BY nameKey").all();

  beforeEach(() => {
    if (!Sqlite) throw new Error("This regression suite requires Node SQLite.");
    const Database = Sqlite;
    root = mkdtempSync(join(tmpdir(), "where-is-it-restore-"));
    media = join(root, "where_is_it_photos");
    mkdirSync(media);
    const dbFile = join(root, "whereisit.db");
    db = new Database(dbFile);
    db.exec(`
      CREATE TABLE locations (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, parentId TEXT REFERENCES locations(id) ON DELETE SET NULL,
        description TEXT, icon TEXT, color TEXT, sortOrder INTEGER, scope TEXT NOT NULL,
        householdId TEXT, createdAt TEXT, updatedAt TEXT, isDeleted INTEGER DEFAULT 0, syncedAt TEXT
      );
      CREATE TABLE items (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, category TEXT, tags TEXT,
        isFavorite INTEGER, locationId TEXT REFERENCES locations(id) ON DELETE SET NULL, location TEXT,
        locationPath TEXT, scope TEXT NOT NULL, householdId TEXT, createdAt TEXT, updatedAt TEXT,
        isDeleted INTEGER DEFAULT 0, syncedAt TEXT
      );
      CREATE TABLE photos (
        id TEXT PRIMARY KEY, itemId TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE, localUri TEXT NOT NULL,
        remoteUrl TEXT, isCover INTEGER, sortOrder INTEGER, createdAt TEXT, updatedAt TEXT, isDeleted INTEGER DEFAULT 0, syncedAt TEXT
      );
      CREATE TABLE personal_categories (nameKey TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL);
      INSERT INTO personal_categories VALUES ('camping', 'Camping'), ('office supplies', 'Office supplies');
      INSERT INTO locations (id, name, scope, householdId) VALUES
        ('h-room', 'Household room', 'household', 'household-id'), ('p-room', 'Personal room', 'personal', NULL);
      INSERT INTO items (id, name, scope, householdId, locationId, category) VALUES
        ('h-item', 'Household item', 'household', 'household-id', 'h-room', 'Shared label'),
        ('p-item', 'Personal item', 'personal', NULL, 'p-room', 'Camping');
    `);
    const addPhoto = db.prepare("INSERT INTO photos (id, itemId, localUri) VALUES (?, ?, ?)");
    addPhoto.run("h-photo", "h-item", photoUri("shared.png"));
    addPhoto.run("p-photo", "p-item", photoUri("personal.png"));
    writeFileSync(join(media, "shared.png"), Buffer.from(householdPng, "base64"));
    writeFileSync(join(media, "personal.png"), Buffer.from(personalPng, "base64"));
    householdBefore = rows("household");
    personalBefore = rows("personal");
    failFileWrite = false;
    writes = [];
    photoReads = [];

    jest.isolateModules(() => {
      jest.doMock("expo-crypto", () => ({ randomUUID }));
      jest.doMock("../lib/db", () => ({
        getDb: async () => ({ databasePath: "/fixture/whereisit.db" }),
        getAll: async (sql: string, args: SQLInputValue[] = []) => db.prepare(sql).all(...args),
      }));
      jest.doMock("expo-sqlite", () => ({
        openDatabaseAsync: async () => {
          const connection = new Database(dbFile, { enableForeignKeyConstraints: false });
          return {
            execAsync: async (sql: string) => connection.exec(sql),
            getAllAsync: async (sql: string, args: SQLInputValue[] = []) => connection.prepare(sql).all(...args),
            getFirstAsync: async (sql: string, args: SQLInputValue[] = []) => connection.prepare(sql).get(...args) ?? null,
            runAsync: async (sql: string, args: SQLInputValue[] = []) => connection.prepare(sql).run(...args),
            closeAsync: async () => connection.close(),
          };
        },
      }));
      jest.doMock("expo-file-system/legacy", () => ({
        documentDirectory: pathToFileURL(root + "/").href,
        EncodingType: { Base64: "base64", UTF8: "utf8" },
        getInfoAsync: async (uri: string) => ({ exists: existsSync(fileURLToPath(uri)) }),
        readAsStringAsync: async (uri: string) => {
          photoReads.push(uri);
          return readFileSync(fileURLToPath(uri)).toString("base64");
        },
        writeAsStringAsync: async (uri: string, contents: string, options: { encoding: BufferEncoding }) => {
          writes.push(uri);
          const bytes = Buffer.from(contents, options.encoding);
          writeFileSync(fileURLToPath(uri), failFileWrite ? bytes.subarray(0, 9) : bytes);
          if (failFileWrite) throw new Error("Simulated disk failure");
        },
        deleteAsync: async (uri: string) => unlinkSync(fileURLToPath(uri)),
      }));
      const backup = jest.requireActual<typeof import("../lib/backupService")>("../lib/backupService");
      restore = backup.restoreFromBackupPayload;
      exportBackup = backup.exportLocalBackup;
      listItemCategories = jest.requireActual<typeof import("../lib/categoriesRepo")>("../lib/categoriesRepo").listItemCategories;
      labelRepo = jest.requireActual<typeof import("../lib/locationsRepo")>("../lib/locationsRepo");
    });
  });

  afterEach(() => {
    db.close();
    for (const file of readdirSync(media)) unlinkSync(join(media, file));
    rmdirSync(media);
    for (const file of readdirSync(root)) unlinkSync(join(root, file));
    rmdirSync(root);
  });

  function archive(itemId = "new-item", locationId = "new-room"): WhereIsItBackupPayload {
    return {
      formatVersion: 1,
      appName: "Where Is It?",
      appVersion: "1.0.0",
      exportedAt: now,
      locations: [{
        id: locationId, name: "Restored room", parentId: null, description: "", icon: "folder-outline",
        color: "#4F8A8B", sortOrder: 0, scope: "personal", householdId: null,
        createdAt: now, updatedAt: now, isDeleted: 0, syncedAt: null,
      }],
      items: [{
        id: itemId, name: "Restored item", description: "", category: "Tools", tags: [], isFavorite: false,
        locationId, location: "", locationPath: "Restored room", scope: "personal", householdId: null,
        createdAt: now, updatedAt: now, isDeleted: 0, syncedAt: null,
      }],
      photos: [{
        id: "new-photo", itemId, localUri: "file:///old-device/shared.png", remoteUrl: null,
        isCover: 1, sortOrder: 0, createdAt: now, updatedAt: now, isDeleted: 0, syncedAt: null,
      }],
      photoData: { "shared.png": backupPng },
    };
  }

  function expectHouseholdUnchanged() {
    expect(rows("household")).toEqual(householdBefore);
    expect(readFileSync(join(media, "shared.png")).toString("base64")).toBe(householdPng);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  }

  it("exports only Personal photo records and bytes through the export entry point", async () => {
    const uri = await exportBackup();
    const archive = JSON.parse(readFileSync(fileURLToPath(uri), "utf8")) as WhereIsItBackupPayload;

    expect(archive.formatVersion).toBe(2);
    expect(archive.personalCategories).toEqual(["Camping", "Office supplies"]);
    expect(archive.locations.map(({ id }) => id)).toEqual(["p-room"]);
    expect(archive.items.map(({ id }) => id)).toEqual(["p-item"]);
    expect(archive.photos.map(({ id }) => id)).toEqual(["p-photo"]);
    expect(archive.photoData).toEqual({ "personal.png": personalPng });
    expect(photoReads).toEqual([photoUri("personal.png")]);
    expectHouseholdUnchanged();
  });

  it("restores an export into an empty Personal inventory, including unused definitions and photo bytes", async () => {
    const uri = await exportBackup();
    const payload = JSON.parse(readFileSync(fileURLToPath(uri), "utf8")) as WhereIsItBackupPayload;
    db.exec(`
      DELETE FROM photos WHERE id = 'p-photo';
      DELETE FROM items WHERE scope = 'personal';
      DELETE FROM locations WHERE scope = 'personal';
      DELETE FROM personal_categories;
    `);
    unlinkSync(join(media, "personal.png"));

    await expect(restore(payload, "replace")).resolves.toEqual({ restoredItems: 1, restoredLocations: 1 });
    expect(definitions()).toEqual([{ name: "Camping" }, { name: "Office supplies" }]);
    expect((await listItemCategories()).map(({ label }) => label)).toContain("Office supplies");
    expect((await listItemCategories("household", "household-id")).map(({ label }) => label))
      .toContain("Shared label");
    expect((await listItemCategories("household", "household-id")).map(({ label }) => label))
      .not.toContain("Office supplies");
    expect(rows("personal").items[0]).toMatchObject({ category: "Camping", locationId: "p-room" });
    expect(rows("personal").locations[0]).toMatchObject({ id: "p-room" });
    const [photo] = rows("personal").photos;
    expect(photo).toMatchObject({ id: "p-photo", itemId: "p-item" });
    expect(readFileSync(fileURLToPath(String(photo.localUri))).toString("base64")).toBe(personalPng);
    expectHouseholdUnchanged();
  });

  it("preserves existing definitions when replacing from a legacy archive", async () => {
    const before = definitions();
    await restore(archive(), "replace");
    expect(definitions()).toEqual(before);
    expect(rows("personal").items[0]).toMatchObject({ id: "new-item", category: "Tools" });
    expectHouseholdUnchanged();
  });

  it("replaces definitions with a version 2 archive, including an explicitly empty choice list", async () => {
    await restore({ ...archive(), formatVersion: 2, personalCategories: ["Seasonal"] }, "replace");
    expect(definitions()).toEqual([{ name: "Seasonal" }]);
    await restore({ ...archive(), formatVersion: 2, personalCategories: [] }, "replace");
    expect(definitions()).toEqual([]);
    expectHouseholdUnchanged();
  });

  it("merges new definitions without renaming existing choices on normalized-name conflicts", async () => {
    await restore({ ...archive(), formatVersion: 2, personalCategories: [" camping ", "Seasonal"] }, "merge");
    expect(definitions()).toEqual([{ name: "Camping" }, { name: "Office supplies" }, { name: "Seasonal" }]);
    expectHouseholdUnchanged();
  });

  it("replaces Personal data while keeping Household rows and photo bytes", async () => {
    const payload = archive();
    payload.photos.push({ ...payload.photos[0], id: "h-photo", itemId: "h-item" });
    await expect(restore(payload, "replace")).resolves.toEqual({ restoredItems: 1, restoredLocations: 1 });

    expectHouseholdUnchanged();
    expect(rows("personal").items.map(({ id }) => id)).toEqual(["new-item"]);
    expect(rows("personal").locations.map(({ id }) => id)).toEqual(["new-room"]);
    const [photo] = rows("personal").photos;
    expect(photo.id).toBe("new-photo");
    expect(photo.localUri).not.toBe(photoUri("shared.png"));
    expect(readFileSync(fileURLToPath(String(photo.localUri))).toString("base64")).toBe(backupPng);
    expect(writes).toHaveLength(1);
  });

  it("opens the same location from an existing printed QR and code after backup and restore", async () => {
    const id = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
    const qr = parseLocationQrUri(formatLocationQrUri({ id }));
    const code = parseLocationLabelCode(formatLocationLabelCode({ id }));
    if (!qr.isValid || !code) throw new Error("Expected a valid label.");

    await restore(archive("new-item", id), "replace");
    const backupFile = await exportBackup();
    const payload = JSON.parse(readFileSync(fileURLToPath(backupFile), "utf8")) as WhereIsItBackupPayload;
    await restore(archive(), "replace");
    expect(await labelRepo.findPersonalLocationByQrId(qr.locationId)).toEqual({ status: "missing" });
    await restore(payload, "replace");
    expect(await labelRepo.findPersonalLocationByQrId(qr.locationId)).toEqual({ status: "found", id });
    expect(await labelRepo.findPersonalLocationByLabelCode(code)).toEqual({ status: "found", id });
    expect(rows("personal").items[0]).toMatchObject({ locationId: id });
  });

  it("merges Personal ID collisions in place and preserves unmentioned photographs", async () => {
    await restore(archive("p-item", "p-room"), "merge");

    expectHouseholdUnchanged();
    expect(rows("personal").items[0].name).toBe("Restored item");
    expect(rows("personal").locations[0].name).toBe("Restored room");
    expect(rows("personal").photos.map(({ id }) => id)).toEqual(["new-photo", "p-photo"]);
    expect(readFileSync(join(media, "personal.png")).toString("base64")).toBe(personalPng);
  });

  it.each(["replace", "merge"] as const)("rejects Household IDs during %s before writing photographs", async (mode) => {
    const photoCollision = archive();
    photoCollision.photos[0].id = "h-photo";
    for (const payload of [archive("h-item"), archive("new-item", "h-room"), photoCollision]) {
      await expect(restore(payload, mode)).rejects.toThrow(/Household|photo ID/);
      expectHouseholdUnchanged();
      expect(rows("personal")).toEqual(personalBefore);
    }
    expect(writes).toEqual([]);
  });

  it("refuses Replace if a removed location is referenced by a Household record", async () => {
    db.exec("UPDATE items SET locationId = 'p-room' WHERE id = 'h-item'");
    householdBefore = rows("household");

    await expect(restore(archive(), "replace")).rejects.toThrow("location used by Household");
    expectHouseholdUnchanged();
    expect(rows("personal")).toEqual(personalBefore);
    expect(writes).toEqual([]);
  });

  it.each(["SQLite", "disk"] as const)("rolls back a %s failure and removes only newly written photos", async (failure) => {
    if (failure === "SQLite") {
      db.exec("CREATE TRIGGER fail_photo BEFORE INSERT ON photos BEGIN SELECT RAISE(ABORT, 'Simulated SQLite failure'); END");
    } else {
      failFileWrite = true;
    }
    const before = definitions();
    const payload = { ...archive(), formatVersion: 2, personalCategories: ["Seasonal"] };
    await expect(restore(payload, "replace")).rejects.toThrow(`Simulated ${failure} failure`);

    expect(definitions()).toEqual(before);

    expectHouseholdUnchanged();
    expect(rows("personal")).toEqual(personalBefore);
    expect(readFileSync(join(media, "personal.png")).toString("base64")).toBe(personalPng);
    expect(writes).toHaveLength(1);
    expect(readdirSync(media).sort()).toEqual(["personal.png", "shared.png"]);
  });
});

import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";

const Sqlite = process.getBuiltinModule?.("node:sqlite")?.DatabaseSync;
const describeWithSqlite = Sqlite ? describe : describe.skip;
const legacy = "where-did-i-put-that.db";
const current = "whereisit.db";
const createdAt = "2026-01-01T09:00:00.000Z";
const legacyItems = [
  { id: "keys", name: "Spare keys", location: "Hall > Top drawer", createdAt },
  { id: "box", name: "Pièces de rechange", location: "Boîte bleue", createdAt },
  { id: "adapter", name: "Unplaced adapter", location: "", createdAt },
];

describeWithSqlite("inventory database startup", () => {
  let directory: string;
  let connections: Set<DatabaseSync>;
  let openedNames: string[];
  let interruptMigrationAt: string | undefined;
  let categoryRepo: typeof import("../lib/categoriesRepo");

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "where-is-it-sqlite-"));
    connections = new Set();
    openedNames = [];
    interruptMigrationAt = undefined;
  });

  afterEach(() => {
    for (const db of connections) db.close();
    for (const file of readdirSync(directory)) unlinkSync(join(directory, file));
    rmdirSync(directory);
  });

  function open(name: string) {
    if (!Sqlite) throw new Error("This regression suite requires Node SQLite.");
    const db = new Sqlite(join(directory, name));
    connections.add(db);
    return db;
  }

  function close(db: DatabaseSync) {
    db.close();
    connections.delete(db);
  }

  function createV1() {
    const db = open(legacy);
    db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE items (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        location TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
      PRAGMA user_version = 1;
    `);
    const insert = db.prepare("INSERT INTO items VALUES (?, ?, ?, ?)");
    for (const item of legacyItems) insert.run(item.id, item.name, item.location, item.createdAt);
    return db;
  }

  function launch() {
    let app!: typeof import("../lib/db");

    jest.isolateModules(() => {
      jest.doMock("expo-crypto", () => ({ randomUUID }));
      jest.doMock("expo-file-system/legacy", () => ({
        getInfoAsync: async (uri: string) => ({
          exists: existsSync(join(directory, uri.split("/").at(-1)!)),
          isDirectory: false,
        }),
      }));
      jest.doMock("expo-sqlite", () => ({
        defaultDatabaseDirectory: "/synthetic/SQLite",
        openDatabaseAsync: async (name: string) => {
          openedNames.push(name);
          const db = open(name);
          return {
            execAsync: async (sql: string) => {
              if (interruptMigrationAt && sql.includes(interruptMigrationAt)) {
                throw new Error("Interrupted migration");
              }
              db.exec(sql);
            },
            getAllAsync: async (sql: string, params: SQLInputValue[] = []) =>
              db.prepare(sql).all(...params),
            getFirstAsync: async (sql: string, params: SQLInputValue[] = []) =>
              db.prepare(sql).get(...params) ?? null,
            runAsync: async (sql: string, params: SQLInputValue[] = []) =>
              db.prepare(sql).run(...params),
            closeAsync: async () => close(db),
          };
        },
      }));
      app = jest.requireActual("../lib/db");
      jest.doMock("../lib/db", () => app);
      categoryRepo = jest.requireActual("../lib/categoriesRepo");
    });
    return app;
  }

  async function expectIntegrity(app: typeof import("../lib/db")) {
    expect(await app.getFirst("PRAGMA user_version")).toEqual({ user_version: 8 });
    expect(await app.getFirst("PRAGMA integrity_check")).toEqual({ integrity_check: "ok" });
    expect(await app.getAll("PRAGMA foreign_key_check")).toEqual([]);
  }

  it("upgrades the original v1 filename and preserves the free-text inventory", async () => {
    const fixture = createV1();
    expect(existsSync(join(directory, `${legacy}-wal`))).toBe(true);
    const app = launch();
    await Promise.all([app.initDb(), app.getDb()]);
    expect(openedNames).toEqual([legacy]);
    expect(existsSync(join(directory, current))).toBe(false);
    expect(await app.getAll("SELECT id, name, location, createdAt, updatedAt FROM items ORDER BY id"))
      .toEqual([legacyItems[2], legacyItems[1], legacyItems[0]].map((item) => ({
        ...item,
        updatedAt: item.createdAt,
      })));

    await app.run("UPDATE items SET name = ? WHERE id = ?", ["Spare keys edited", "keys"]);
    close(fixture);
    await (await app.getDb()).closeAsync();
    const reopened = launch();
    await reopened.initDb();
    expect(await reopened.getFirst("SELECT name FROM items WHERE id = 'keys'"))
      .toEqual({ name: "Spare keys edited" });
    expect(await reopened.getFirst("SELECT COUNT(*) AS count FROM items")).toEqual({ count: 3 });
    await expectIntegrity(reopened);
  });

  it("maps a v6 room and item into the v7 hierarchy", async () => {
    const db = open(legacy);
    db.exec(`
      CREATE TABLE rooms (
        id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, places TEXT NOT NULL DEFAULT '',
        icon TEXT NOT NULL DEFAULT 'home', createdAt TEXT NOT NULL
      );
      CREATE TABLE items (
        id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, location TEXT NOT NULL,
        createdAt TEXT NOT NULL, roomId TEXT REFERENCES rooms(id) ON DELETE SET NULL,
        category TEXT NOT NULL DEFAULT 'Miscellaneous'
      );
      PRAGMA user_version = 6;
    `);
    db.prepare("INSERT INTO rooms VALUES (?, ?, ?, ?, ?)")
      .run("room-a", "Hall", "Upper shelves", "home", createdAt);
    db.prepare("INSERT INTO items VALUES (?, ?, ?, ?, ?, ?)")
      .run("item-a", "Gloves", "Top shelf", createdAt, "room-a", "Clothing");
    close(db);

    const app = launch();
    await app.initDb();
    expect(await app.getFirst("SELECT locationId, location, category FROM items")).toEqual({
      locationId: "room-a", location: "Top shelf", category: "Clothing",
    });
    expect(await app.getFirst("SELECT id, name, description FROM locations")).toEqual({
      id: "room-a", name: "Hall", description: "Upper shelves",
    });
    await expectIntegrity(app);
  });

  it("upgrades an existing v7 inventory and leaves a separate legacy file intact", async () => {
    const first = launch();
    expect(await first.initDb()).toEqual({ hasSeparateLegacyDatabase: false });
    await first.run("INSERT INTO items (id, name, createdAt) VALUES (?, ?, ?)", ["current", "Lamp", createdAt]);
    await first.run(
      "INSERT INTO photos (id, itemId, localUri, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)",
      ["photo", "current", "file:///synthetic/photo.png", createdAt, createdAt],
    );
    await first.run("DROP TABLE personal_categories");
    await first.run("PRAGMA user_version = 7");
    await (await first.getDb()).closeAsync();
    close(createV1());
    const original = readFileSync(join(directory, legacy));

    const app = launch();
    expect(await app.initDb()).toEqual({ hasSeparateLegacyDatabase: true });
    expect(openedNames).toEqual([current, current]);
    expect(await app.getAll("SELECT id FROM items")).toEqual([{ id: "current" }]);
    expect(await app.getAll("SELECT itemId FROM photos")).toEqual([{ itemId: "current" }]);
    expect(readFileSync(join(directory, legacy))).toEqual(original);
    await expectIntegrity(app);
  });

  it("rolls back schema 8 when version recording fails and preserves v7 inventory", async () => {
    const first = launch();
    await first.initDb("bs");
    const locations = await first.getAll("SELECT id, name FROM locations ORDER BY id");
    await first.run("INSERT INTO items (id, name, createdAt) VALUES (?, ?, ?)", ["old-item", "Stara kutija", createdAt]);
    await first.run("DROP TABLE personal_categories");
    await first.run("PRAGMA user_version = 7");
    await (await first.getDb()).closeAsync();

    const app = launch();
    interruptMigrationAt = "PRAGMA user_version = 8";
    await expect(app.initDb("de")).rejects.toThrow("Interrupted migration");

    const db = open(current);
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: 7 });
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'personal_categories'").get()).toBeUndefined();
    expect(db.prepare("SELECT name FROM items").get()).toEqual({ name: "Stara kutija" });
    close(db);

    interruptMigrationAt = undefined;
    await app.initDb("de");
    expect(await app.getAll("SELECT id, name FROM locations ORDER BY id")).toEqual(locations);
    await expectIntegrity(app);
  });

  it("persists unused categories across restarts and prevents duplicate names", async () => {
    const app = launch();
    await app.initDb();

    await expect(categoryRepo.createPersonalCategory("   ")).rejects.toThrow("Invalid category name");
    await expect(categoryRepo.createPersonalCategory("a".repeat(81))).rejects.toThrow("Invalid category name");
    await expect(categoryRepo.createPersonalCategory("  tools ")).resolves.toBeNull();
    await expect(categoryRepo.createPersonalCategory("  all ")).resolves.toBeNull();

    const results = await Promise.all([
      categoryRepo.createPersonalCategory("  Café supplies "),
      categoryRepo.createPersonalCategory("CAFE\u0301 SUPPLIES"),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    await (await app.getDb()).closeAsync();

    const reopened = launch();
    await reopened.initDb();
    const names = (await categoryRepo.listItemCategories()).map((entry) => entry.label);
    expect(names).toContain(results.find(Boolean)?.label);
    expect(await categoryRepo.createPersonalCategory("café supplies")).toBeNull();
    expect(await categoryRepo.listItemCategories("household", "shared")).toHaveLength(13);
  });

  it("keeps category choices found in older or imported items within the item scope", async () => {
    const app = launch();
    await app.initDb();
    await app.run(
      "INSERT INTO items (id, name, createdAt, category, scope, householdId) VALUES (?, ?, ?, ?, ?, ?)",
      ["custom", "Old item", createdAt, "Imported label", "personal", null],
    );
    await app.run(
      "INSERT INTO items (id, name, createdAt, category, scope, householdId) VALUES (?, ?, ?, ?, ?, ?)",
      ["shared", "Shared item", createdAt, "Shared label", "household", "home"],
    );
    expect((await categoryRepo.listItemCategories()).map((entry) => entry.label)).toContain("Imported label");
    expect(await categoryRepo.createPersonalCategory("Imported Label")).toBeNull();
    expect((await categoryRepo.listItemCategories("household", "home")).map((entry) => entry.label)).toContain("Shared label");
    expect((await categoryRepo.listItemCategories("household", "elsewhere")).map((entry) => entry.label)).not.toContain("Shared label");
    expect((await categoryRepo.listItemCategories()).map((entry) => entry.label)).not.toContain("Shared label");
  });

  it("rolls back a failed migration and retries with the same legacy inventory", async () => {
    close(createV1());
    const app = launch();
    interruptMigrationAt = "CREATE TABLE IF NOT EXISTS photos";
    await expect(app.initDb()).rejects.toThrow("Interrupted migration");

    const db = open(legacy);
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: 1 });
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all())
      .toEqual([{ name: "items" }]);
    expect(db.prepare("SELECT COUNT(*) AS count FROM items").get()).toEqual({ count: 3 });
    close(db);
    expect(existsSync(join(directory, current))).toBe(false);

    interruptMigrationAt = undefined;
    await app.initDb();
    expect(openedNames).toEqual([legacy, legacy]);
    await expectIntegrity(app);
  });
});

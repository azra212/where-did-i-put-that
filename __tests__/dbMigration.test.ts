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
  let interruptMigration: boolean;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "where-is-it-sqlite-"));
    connections = new Set();
    openedNames = [];
    interruptMigration = false;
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
              if (interruptMigration && sql.includes("CREATE TABLE IF NOT EXISTS photos")) {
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
    });
    return app;
  }

  async function expectIntegrity(app: typeof import("../lib/db")) {
    expect(await app.getFirst("PRAGMA user_version")).toEqual({ user_version: 7 });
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

  it("keeps an existing v7 inventory active and leaves a separate legacy file intact", async () => {
    const first = launch();
    expect(await first.initDb()).toEqual({ hasSeparateLegacyDatabase: false });
    await first.run("INSERT INTO items (id, name, createdAt) VALUES (?, ?, ?)", ["current", "Lamp", createdAt]);
    await first.run(
      "INSERT INTO photos (id, itemId, localUri, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)",
      ["photo", "current", "file:///synthetic/photo.png", createdAt, createdAt],
    );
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

  it("rolls back a failed migration and retries with the same legacy inventory", async () => {
    close(createV1());
    const app = launch();
    interruptMigration = true;
    await expect(app.initDb()).rejects.toThrow("Interrupted migration");

    const db = open(legacy);
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: 1 });
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all())
      .toEqual([{ name: "items" }]);
    expect(db.prepare("SELECT COUNT(*) AS count FROM items").get()).toEqual({ count: 3 });
    close(db);
    expect(existsSync(join(directory, current))).toBe(false);

    interruptMigration = false;
    await app.initDb();
    expect(openedNames).toEqual([legacy, legacy]);
    await expectIntegrity(app);
  });
});

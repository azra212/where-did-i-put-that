import type { DatabaseSync } from "node:sqlite";
import { getAll, getFirst } from "../lib/db";
import {
  buildBreadcrumb, detectCycle, findPersonalLocationByLabelCode, findPersonalLocationByQrId, getPersonalLocationById,
} from "../lib/locationsRepo";

describe("Locations Hierarchy & Cycle Prevention", () => {
  const sampleLocations = [
    { id: "loc-home", name: "Home", parentId: null },
    { id: "loc-attic", name: "Attic", parentId: "loc-home" },
    { id: "loc-cabinet", name: "Cabinet", parentId: "loc-attic" },
    { id: "loc-box", name: "Blue Box", parentId: "loc-cabinet" },
    { id: "loc-garage", name: "Garage", parentId: "loc-home" },
  ];

  test("detectCycle returns false for root locations (null parent)", () => {
    expect(detectCycle("loc-new", null, sampleLocations)).toBe(false);
  });

  test("detectCycle prevents a location from being its own parent", () => {
    expect(detectCycle("loc-attic", "loc-attic", sampleLocations)).toBe(true);
  });

  test("detectCycle detects direct cycle (A -> B -> A)", () => {
    // If loc-home's parent is set to loc-attic (which already has parent loc-home)
    expect(detectCycle("loc-home", "loc-attic", sampleLocations)).toBe(true);
  });

  test("detectCycle detects indirect deep cycle (Home -> Attic -> Cabinet -> Blue Box -> Home)", () => {
    // If loc-home's parent is set to loc-box
    expect(detectCycle("loc-home", "loc-box", sampleLocations)).toBe(true);
    // If loc-attic's parent is set to loc-box
    expect(detectCycle("loc-attic", "loc-box", sampleLocations)).toBe(true);
  });

  test("detectCycle allows moving location to an independent valid branch", () => {
    // Moving Blue Box from Cabinet to Garage
    expect(detectCycle("loc-box", "loc-garage", sampleLocations)).toBe(false);
  });

  test("buildBreadcrumb computes full ancestry path correctly", () => {
    const breadcrumb = buildBreadcrumb("loc-box", sampleLocations);
    expect(breadcrumb).toBe("Home > Attic > Cabinet > Blue Box");
  });

  test("buildBreadcrumb handles top-level root locations", () => {
    const breadcrumb = buildBreadcrumb("loc-home", sampleLocations);
    expect(breadcrumb).toBe("Home");
  });

  test("buildBreadcrumb handles non-existent or orphan locations gracefully", () => {
    const breadcrumb = buildBreadcrumb("loc-unknown", sampleLocations);
    expect(breadcrumb).toBe("");
  });
});

const Sqlite = process.getBuiltinModule?.("node:sqlite")?.DatabaseSync;
const describeWithSqlite = Sqlite ? describe : describe.skip;

describeWithSqlite("Personal label lookups", () => {
  let db: DatabaseSync;
  const id = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
  const collision = "3FA85F64-5717-4940-841F-67BA5BE13900";
  const prefix = "3FA85F645717";

  beforeEach(() => {
    if (!Sqlite) throw new Error("This suite requires Node SQLite.");
    db = new Sqlite(":memory:");
    db.exec("CREATE TABLE locations (id TEXT PRIMARY KEY, scope TEXT, isDeleted INTEGER)");
    jest.mocked(getAll).mockImplementation(async (sql, args = []) =>
      db.prepare(sql).all(...args.map((arg) => typeof arg === "boolean" ? Number(arg) : arg)),
    );
    jest.mocked(getFirst).mockImplementation(async (sql, args = []) =>
      db.prepare(sql).get(...args.map((arg) => typeof arg === "boolean" ? Number(arg) : arg)) ?? null,
    );
  });

  afterEach(() => {
    db.close();
    jest.resetAllMocks();
  });

  function add(id: string, scope = "personal", deleted = 0) {
    db.prepare("INSERT INTO locations VALUES (?, ?, ?)").run(id, scope, deleted);
  }

  it("resolves case-insensitively and excludes Household lookalikes", async () => {
    add(id);
    add(collision, "household");
    expect(await findPersonalLocationByLabelCode(prefix.toLowerCase())).toEqual({ status: "found", id });
    expect(await findPersonalLocationByQrId(id.toUpperCase())).toEqual({ status: "found", id });
    expect(await findPersonalLocationByQrId(collision)).toEqual({ status: "missing" });
    expect(await getPersonalLocationById(collision)).toBeNull();
  });

  it.each([0, 1])("rejects short-code collisions with an active or retained-deleted record (%s)", async (deleted) => {
    add(id);
    add(collision, "personal", deleted);
    expect(await findPersonalLocationByLabelCode(prefix)).toEqual({ status: "ambiguous" });
    expect(await findPersonalLocationByQrId(id)).toEqual({ status: "found", id });
  });

  it("gives a generic miss when there is no active Personal match", async () => {
    add(id, "personal", 1);
    add(collision, "personal", 1);
    expect(await findPersonalLocationByLabelCode(prefix)).toEqual({ status: "missing" });
    expect(await findPersonalLocationByQrId(id)).toEqual({ status: "missing" });
    expect(await getPersonalLocationById(id)).toBeNull();
  });

  it("supports old non-UUID detail records without deriving short codes for them", async () => {
    const oldId = "3fa85f64-5717-archive";
    add(oldId);
    add(id);
    expect(await findPersonalLocationByLabelCode(prefix)).toEqual({ status: "found", id });
    expect(await getPersonalLocationById(oldId)).toMatchObject({ id: oldId });
  });
});

// lib/locationsRepo.ts
import { LocalizedError } from "./i18n";
import { randomUUID } from "expo-crypto";
import { getAll, getFirst, run } from "./db";
import { isLocationUuid } from "./locationLabelId";

export type Location = {
  id: string;
  name: string;
  parentId: string | null;
  description: string;
  icon: string;
  color: string;
  sortOrder: number;
  scope: "personal" | "household";
  householdId: string | null;
  createdAt: string;
  updatedAt: string;
  isDeleted: number;
  syncedAt: string | null;
};

export type LocationTreeNode = Location & {
  children: LocationTreeNode[];
  itemCount: number;
  breadcrumb: string;
};

export type LocationWithMeta = Location & {
  itemCount: number;
  breadcrumb: string;
};

/**
 * Check if setting proposedParentId as the parent of targetLocationId would create a circular dependency.
 * Pure function so it can also be used in unit tests.
 */
export function detectCycle(
  targetLocationId: string,
  proposedParentId: string | null,
  allLocations: Array<{ id: string; parentId: string | null }>,
): boolean {
  if (!proposedParentId) return false;
  if (proposedParentId === targetLocationId) return true;

  const parentMap = new Map<string, string | null>();
  for (const loc of allLocations) {
    parentMap.set(loc.id, loc.parentId);
  }

  let curr: string | null = proposedParentId;
  const visited = new Set<string>();

  while (curr) {
    if (curr === targetLocationId) {
      return true;
    }
    if (visited.has(curr)) {
      return true; // Already had a cycle in graph
    }
    visited.add(curr);
    curr = parentMap.get(curr) ?? null;
  }

  return false;
}

/**
 * Compute breadcrumb string (e.g. "Home > Attic > Box 1") given a location and all locations.
 */
export function buildBreadcrumb(
  targetId: string,
  allLocations: Array<{ id: string; name: string; parentId: string | null }>,
): string {
  const map = new Map<string, { name: string; parentId: string | null }>();
  for (const loc of allLocations) {
    map.set(loc.id, { name: loc.name, parentId: loc.parentId });
  }

  const names: string[] = [];
  let curr: string | null = targetId;
  const visited = new Set<string>();

  while (curr && !visited.has(curr)) {
    visited.add(curr);
    const node = map.get(curr);
    if (!node) break;
    names.unshift(node.name);
    curr = node.parentId;
  }

  return names.join(" > ");
}

/**
 * List all active (non-deleted) locations for a scope.
 */
export async function listLocations(
  scope: "personal" | "household" = "personal",
  householdId: string | null = null,
): Promise<Location[]> {
  if (scope === "household" && householdId) {
    return getAll<Location>(
      `
      SELECT * FROM locations
      WHERE isDeleted = 0 AND scope = 'household' AND householdId = ?
      ORDER BY sortOrder ASC, name ASC;
      `,
      [householdId],
    );
  }

  return getAll<Location>(
    `
    SELECT * FROM locations
    WHERE isDeleted = 0 AND scope = 'personal'
    ORDER BY sortOrder ASC, name ASC;
    `,
  );
}

/**
 * Get a location by its ID.
 */
export async function getLocationById(id: string): Promise<Location | null> {
  return getFirst<Location>(
    `SELECT * FROM locations WHERE id = ? AND isDeleted = 0 LIMIT 1;`,
    [id],
  );
}

/** Resolve only active Personal details by their stored ID, including older non-UUID records. */
export async function getPersonalLocationById(id: string): Promise<Location | null> {
  return getFirst<Location>(
    `SELECT * FROM locations WHERE id = ? AND scope = 'personal' AND isDeleted = 0 LIMIT 1;`,
    [id],
  );
}

type LabelMatch = { status: "found"; id: string } | { status: "missing" | "ambiguous" };

export async function findPersonalLocationByQrId(id: string): Promise<LabelMatch> {
  if (!isLocationUuid(id)) return { status: "missing" };
  const rows = await getAll<Pick<Location, "id" | "isDeleted">>(
    `SELECT id, isDeleted FROM locations
      WHERE id = ? COLLATE NOCASE AND scope = 'personal' LIMIT 2;`,
    [id],
  );
  return rows.length === 1 && rows[0].isDeleted === 0
    ? { status: "found", id: rows[0].id }
    : { status: "missing" };
}

export async function findPersonalLocationByLabelCode(prefix: string): Promise<LabelMatch> {
  if (!/^[0-9a-f]{12}$/i.test(prefix)) return { status: "missing" };
  const storedPrefix = `${prefix.slice(0, 8)}-${prefix.slice(8)}`;
  const rows = await getAll<Pick<Location, "id" | "isDeleted">>(
    `SELECT id, isDeleted FROM locations WHERE scope = 'personal' AND id LIKE ?;`,
    [`${storedPrefix}%`],
  );
  const matches = rows.filter(({ id }) => isLocationUuid(id));
  const active = matches.find(({ isDeleted }) => isDeleted === 0);
  if (!active) return { status: "missing" };
  // A retained Personal tombstone reserves its prefix. Never redirect its label.
  return matches.length > 1 ? { status: "ambiguous" } : { status: "found", id: active.id };
}

/**
 * Create a new location with circular hierarchy prevention.
 */
export async function createLocation(params: {
  name: string;
  parentId?: string | null;
  description?: string;
  icon?: string;
  color?: string;
  sortOrder?: number;
  scope?: "personal" | "household";
  householdId?: string | null;
}): Promise<Location> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const parentId = params.parentId ?? null;
  const description = params.description ?? "";
  const icon = params.icon ?? "folder-outline";
  const color = params.color ?? "#4F8A8B";
  const sortOrder = params.sortOrder ?? 0;
  const scope = params.scope ?? "personal";
  const householdId = params.householdId ?? null;

  if (parentId) {
    const all = await listLocations(scope, householdId);
    if (detectCycle(id, parentId, all)) {
      throw new LocalizedError("locationCycle");
    }
  }

  await run(
    `
    INSERT INTO locations (id, name, parentId, description, icon, color, sortOrder, scope, householdId, createdAt, updatedAt, isDeleted)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0);
    `,
    [id, params.name.trim(), parentId, description, icon, color, sortOrder, scope, householdId, now, now],
  );

  const created = await getLocationById(id);
  if (!created) throw new Error("Failed to create location");
  return created;
}

/**
 * Update an existing location with cycle detection.
 */
export async function updateLocation(
  id: string,
  updates: Partial<Pick<Location, "name" | "parentId" | "description" | "icon" | "color" | "sortOrder">>,
): Promise<void> {
  const existing = await getLocationById(id);
  if (!existing) throw new Error("Location not found");

  const now = new Date().toISOString();
  const newParentId = updates.parentId !== undefined ? updates.parentId : existing.parentId;

  if (newParentId !== existing.parentId) {
    const all = await listLocations(existing.scope, existing.householdId);
    if (detectCycle(id, newParentId, all)) {
      throw new LocalizedError("locationCycle");
    }
  }

  await run(
    `
    UPDATE locations
    SET name = ?,
        parentId = ?,
        description = ?,
        icon = ?,
        color = ?,
        sortOrder = ?,
        updatedAt = ?
    WHERE id = ?;
    `,
    [
      updates.name !== undefined ? updates.name.trim() : existing.name,
      newParentId,
      updates.description !== undefined ? updates.description : existing.description,
      updates.icon !== undefined ? updates.icon : existing.icon,
      updates.color !== undefined ? updates.color : existing.color,
      updates.sortOrder !== undefined ? updates.sortOrder : existing.sortOrder,
      now,
      id,
    ],
  );
}

/**
 * Safely delete a location:
 * - Reparents or nullifies child locations
 * - Reparents or nullifies contained items so NO ITEM DATA IS LOST
 * - Sets isDeleted = 1 tombstone for sync
 */
export async function deleteLocation(
  id: string,
  reparentToParent: boolean = true,
): Promise<void> {
  const existing = await getLocationById(id);
  if (!existing) return;

  const now = new Date().toISOString();
  const newParentId = reparentToParent ? existing.parentId : null;

  // 1. Reparent child locations
  await run(
    `
    UPDATE locations
    SET parentId = ?,
        updatedAt = ?
    WHERE parentId = ? AND isDeleted = 0;
    `,
    [newParentId, now, id],
  );

  // 2. Reparent items to the parent location (or null), never delete items!
  await run(
    `
    UPDATE items
    SET locationId = ?,
        updatedAt = ?
    WHERE locationId = ? AND isDeleted = 0;
    `,
    [newParentId, now, id],
  );

  // 3. Set tombstone on the location
  await run(
    `
    UPDATE locations
    SET isDeleted = 1,
        updatedAt = ?
    WHERE id = ?;
    `,
    [now, id],
  );
}

/**
 * List locations with computed breadcrumbs and item counts.
 */
export async function listLocationsWithMeta(
  scope: "personal" | "household" = "personal",
  householdId: string | null = null,
): Promise<LocationWithMeta[]> {
  const locations = await listLocations(scope, householdId);

  // Get item counts per location
  const counts = await getAll<{ locationId: string; count: number }>(
    `
    SELECT locationId, COUNT(id) as count
    FROM items
    WHERE isDeleted = 0 AND locationId IS NOT NULL
    GROUP BY locationId;
    `,
  );
  const countMap = new Map<string, number>();
  for (const c of counts) {
    if (c.locationId) countMap.set(c.locationId, c.count);
  }

  return locations.map((loc) => ({
    ...loc,
    itemCount: countMap.get(loc.id) ?? 0,
    breadcrumb: buildBreadcrumb(loc.id, locations),
  }));
}

/**
 * Build hierarchical tree of locations.
 */
export async function getLocationTree(
  scope: "personal" | "household" = "personal",
  householdId: string | null = null,
): Promise<LocationTreeNode[]> {
  const metaLocations = await listLocationsWithMeta(scope, householdId);
  const nodeMap = new Map<string, LocationTreeNode>();

  for (const loc of metaLocations) {
    nodeMap.set(loc.id, {
      ...loc,
      children: [],
    });
  }

  const roots: LocationTreeNode[] = [];

  for (const loc of metaLocations) {
    const node = nodeMap.get(loc.id)!;
    if (loc.parentId && nodeMap.has(loc.parentId)) {
      nodeMap.get(loc.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

/**
 * Get direct child locations of a given location ID.
 */
export async function getChildLocations(
  parentId: string | null,
  scope: "personal" | "household" = "personal",
  householdId: string | null = null,
): Promise<LocationWithMeta[]> {
  const all = await listLocationsWithMeta(scope, householdId);
  return all.filter((l) => (parentId === null ? l.parentId === null : l.parentId === parentId));
}

export const LOCATION_UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const fullId = new RegExp(`^${LOCATION_UUID_PATTERN}$`, "i");

export function isLocationUuid(id: string): boolean {
  return fullId.test(id);
}

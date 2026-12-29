import { formatLocationQrUri, parseLocationQrUri } from "../lib/qrService";
import { type Location } from "../lib/locationsRepo";

describe("QR Storage Label Format & Scanning", () => {
  const mockLocation: Location = {
    id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    name: "Holiday Decorations Box",
    parentId: null,
    description: "Ornaments and tree lights",
    icon: "gift-outline",
    color: "#4F8A8B",
    sortOrder: 0,
    scope: "personal",
    householdId: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    isDeleted: 0,
    syncedAt: null,
  };

  test("formatLocationQrUri produces versioned app-specific URI", () => {
    const uri = formatLocationQrUri(mockLocation);
    expect(uri).toContain("whereisit://location/v1/3fa85f64-5717-4562-b3fc-2c963f66afa6");
    expect(uri).toContain("name=Holiday%20Decorations%20Box");
    expect(uri).toContain("scope=personal");
  });

  test("parseLocationQrUri successfully parses valid Where Is It? URI", () => {
    const uri = "whereisit://location/v1/3fa85f64-5717-4562-b3fc-2c963f66afa6?name=Attic%20Box&scope=personal";
    const parsed = parseLocationQrUri(uri);

    expect(parsed.isValid).toBe(true);
    expect(parsed.locationId).toBe("3fa85f64-5717-4562-b3fc-2c963f66afa6");
    expect(parsed.name).toBe("Attic Box");
    expect(parsed.scope).toBe("personal");
  });

  test("parseLocationQrUri also supports legacy Wherezit URI for backward compatibility", () => {
    const legacyUri = "wherezit://location/v1/3fa85f64-5717-4562-b3fc-2c963f66afa6?name=Attic%20Box&scope=personal";
    const parsed = parseLocationQrUri(legacyUri);

    expect(parsed.isValid).toBe(true);
    expect(parsed.locationId).toBe("3fa85f64-5717-4562-b3fc-2c963f66afa6");
  });

  test("parseLocationQrUri rejects third-party URLs", () => {
    const thirdPartyUrl = "https://example.com/qr/12345";
    const parsed = parseLocationQrUri(thirdPartyUrl);

    expect(parsed.isValid).toBe(false);
    expect(parsed.error).toContain("Not a valid Where Is It? QR code");
  });

  test("parseLocationQrUri rejects unsupported future versions", () => {
    const futureUri = "whereisit://location/v99/3fa85f64-5717-4562-b3fc-2c963f66afa6";
    const parsed = parseLocationQrUri(futureUri);

    expect(parsed.isValid).toBe(false);
    expect(parsed.error).toContain("Unsupported QR version");
  });

  test("parseLocationQrUri safely handles raw UUIDs", () => {
    const rawUuid = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
    const parsed = parseLocationQrUri(rawUuid);

    expect(parsed.isValid).toBe(true);
    expect(parsed.locationId).toBe(rawUuid);
  });

  test("parseLocationQrUri handles empty or malformed strings without throwing", () => {
    expect(parseLocationQrUri("").isValid).toBe(false);
    expect(parseLocationQrUri(null as any).isValid).toBe(false);
    expect(parseLocationQrUri("whereisit://").isValid).toBe(false);
  });
});

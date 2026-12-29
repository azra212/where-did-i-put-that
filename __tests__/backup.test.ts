import { validateBackup, BACKUP_FORMAT_VERSION, type WhereIsItBackupPayload } from "../lib/backupService";

jest.mock("expo-sqlite", () => ({ openDatabaseAsync: jest.fn() }));

describe("Local Backup & Restore Validation", () => {
  const validBackup: WhereIsItBackupPayload = {
    formatVersion: BACKUP_FORMAT_VERSION,
    appName: "Where Is It?",
    appVersion: "1.0.0",
    exportedAt: "2026-01-01T12:00:00.000Z",
    locations: [
      {
        id: "loc-1",
        name: "Attic",
        parentId: null,
        description: "",
        icon: "folder",
        color: "#4F8A8B",
        sortOrder: 0,
        scope: "personal",
        householdId: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        isDeleted: 0,
        syncedAt: null,
      },
    ],
    items: [
      {
        id: "item-1",
        name: "Winter Boots",
        description: "Size 10 waterproof",
        category: "Clothing",
        tags: ["winter", "boots"],
        isFavorite: true,
        locationId: "loc-1",
        location: "Plastic tote",
        locationPath: "Attic",
        scope: "personal",
        householdId: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        isDeleted: 0,
        syncedAt: null,
      },
    ],
    photos: [],
    photoData: {
      "photo-1.jpg": "base64dataexample==",
    },
  };

  test("validateBackup approves valid archive payload", () => {
    const result = validateBackup(validBackup);
    expect(result.isValid).toBe(true);
    expect(result.itemCount).toBe(1);
    expect(result.locationCount).toBe(1);
  });

  test("validateBackup rejects unsupported future version", () => {
    const futureBackup = { ...validBackup, formatVersion: 999 };
    const result = validateBackup(futureBackup);
    expect(result.isValid).toBe(false);
    expect(result.error).toContain("Unsupported backup version");
  });

  test("validateBackup rejects non-object or null input", () => {
    expect(validateBackup(null).isValid).toBe(false);
    expect(validateBackup("not json").isValid).toBe(false);
  });

  test("validateBackup catches malicious directory traversal filename", () => {
    const maliciousBackup = {
      ...validBackup,
      photoData: {
        "../../system/secret.jpg": "base64data",
      },
    };
    const result = validateBackup(maliciousBackup);
    expect(result.isValid).toBe(false);
    expect(result.error).toContain("Dangerous file path detected");
  });

  test("validateBackup catches Windows backslash path traversal", () => {
    const maliciousBackup = {
      ...validBackup,
      photoData: {
        "..\\..\\windows\\win.ini": "base64data",
      },
    };
    const result = validateBackup(maliciousBackup);
    expect(result.isValid).toBe(false);
    expect(result.error).toContain("Dangerous file path detected");
  });
});

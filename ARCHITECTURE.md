# Where Is It? Architecture Specification

Where Is It? is designed as a **local-first, commercial-ready mobile product**. The application provides complete, unrestricted offline functionality for local household inventory management, while augmenting paid subscribers with cloud synchronization, shared household workspaces, AI visual recognition, and QR storage box scanning.

```
┌────────────────────────────────────────────────────────────────────────┐
│                      WHERE IS IT? APPLICATION                          │
├─────────────────────────┬─────────────────────────┬────────────────────┤
│     PRESENTATION        │      DOMAIN / REPO      │   INFRASTRUCTURE   │
├─────────────────────────┼─────────────────────────┼────────────────────┤
│ • Expo Router Tabs/Stack│ • Locations Hierarchy   │ • Expo SQLite (WAL)│
│ • Home Search & Filters │ • Items & Tags Index    │ • FileSystem (Img) │
│ • Hierarchical Browser  │ • Entitlement Engine    │ • Firebase Auth    │
│ • Camera QR Scanner     │ • Sync Engine (LWW)     │ • Cloud Firestore  │
│ • Gemini Vision AI Flow │ • Photo Management      │ • Cloud Storage    │
│ • Paywall / Pricing     │ • Household Sharing     │ • RevenueCat SDK   │
│ • AdMob Bottom Banner   │ • Portable Backups      │ • Google AdMob     │
└─────────────────────────┴─────────────────────────┴────────────────────┘
```

---

## 1. Local-First Data Layer (SQLite Schema v7)

The local SQLite database (`whereisit.db`) is the primary, authoritative storage on the device. The app never treats local data as a disposable cache.

### Schema Definitions
- **`locations`**:
  - `id TEXT PRIMARY KEY` (UUID v4)
  - `name TEXT NOT NULL`
  - `parentId TEXT REFERENCES locations(id) ON DELETE SET NULL`
  - `description TEXT DEFAULT ''`
  - `icon TEXT DEFAULT 'folder-outline'`
  - `color TEXT DEFAULT '#4F8A8B'`
  - `sortOrder INTEGER DEFAULT 0`
  - `scope TEXT DEFAULT 'personal'` ('personal' | 'household')
  - `householdId TEXT`
  - `createdAt TEXT NOT NULL`, `updatedAt TEXT NOT NULL`
  - `isDeleted INTEGER DEFAULT 0` (sync tombstone)
  - `syncedAt TEXT`
- **`items`**:
  - `id TEXT PRIMARY KEY` (UUID v4)
  - `name TEXT NOT NULL`
  - `description TEXT DEFAULT ''`
  - `category TEXT DEFAULT 'Miscellaneous'`
  - `tags TEXT DEFAULT '[]'` (JSON array)
  - `isFavorite INTEGER DEFAULT 0`
  - `locationId TEXT REFERENCES locations(id) ON DELETE SET NULL`
  - `location TEXT DEFAULT ''` (specific spot detail, e.g. "top shelf")
  - `locationPath TEXT DEFAULT ''` (denormalized breadcrumb e.g. "Attic > Box 1")
  - `scope TEXT DEFAULT 'personal'`
  - `householdId TEXT`
  - `createdAt TEXT NOT NULL`, `updatedAt TEXT NOT NULL`
  - `isDeleted INTEGER DEFAULT 0`
  - `syncedAt TEXT`
- **`photos`**:
  - `id TEXT PRIMARY KEY` (UUID v4)
  - `itemId TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE`
  - `localUri TEXT NOT NULL` (durable document path)
  - `remoteUrl TEXT` (Firebase Storage public/signed URL)
  - `isCover INTEGER DEFAULT 0`
  - `sortOrder INTEGER DEFAULT 0`
  - `createdAt TEXT NOT NULL`, `updatedAt TEXT NOT NULL`
  - `isDeleted INTEGER DEFAULT 0`
  - `syncedAt TEXT`

### Migration Strategy
The migration runner in `lib/db.ts` tracks `PRAGMA user_version`. In upgrading from legacy schemas (v1–v6), v7 seamlessly migrates old `rooms` into `locations` and re-points item `roomId` columns to `locationId`, guaranteeing zero data loss.

---

## 2. Hierarchical Locations & Cycle Detection

Locations can be nested arbitrarily deep (e.g. *House → Attic → North Storage → Plastic Tote #3*).

### Cycle Detection Algorithm
To prevent circular references (*A → B → C → A*), `detectCycle` in `lib/locationsRepo.ts` runs prior to creating or reparenting any location:
1. Receives `targetLocationId` and `proposedParentId`.
2. Traverses parent pointers starting from `proposedParentId` towards the root.
3. If `curr === targetLocationId` is encountered, the mutation is rejected with an informative error.
4. If a loop is visited, mutation is blocked.

### Safe Location Deletion
Deleting a location never destroys its contained items:
1. Child locations are reparented to the deleted location's parent.
2. Contained items have their `locationId` updated to the deleted location's parent (or set to `NULL`/unassigned).
3. The location record is marked with an `isDeleted = 1` tombstone.

---

## 3. Durable Photo Management

Temporary camera capture and picker paths are ephemeral and can be cleared by the OS.
`lib/photoService.ts`:
1. Creates a persistent sandbox directory: `${FileSystem.documentDirectory}where_is_it_photos/`.
2. Copies picked/captured files to a deterministic durable path: `${photoId}.jpg`.
3. Maintains separate cover photo indicators.
4. Downscales photos upon capture to ensure rapid UI rendering and low bandwidth.

---

## 4. QR Storage Box Labels Architecture

### URI Specification
```
whereisit://location/v1/{locationId}?name={encodedName}&scope={scope}
```
- **Scheme**: `whereisit` (with backward-compatible support for `wherezit`)
- **Resource**: `location`
- **Version**: `v1`
- **Identifier**: `locationId` (UUID)
- **Parameters**: `name`, `scope`

### Printing & Sharing
`lib/qrService.ts` constructs standard 3.5" x 2.2" printable label HTML containing Where Is It? brand headers, high-contrast QR code, location name, breadcrumb hierarchy, and instructions. The HTML is converted to PDF or routed to system printers via `expo-print` and shared via `expo-sharing`.

### Scanner Authorization
`app/(tabs)/scan.tsx` utilizes `expo-camera`:
1. Captures and parses QR code.
2. Enforces active Pro entitlement (prompts upgrade if free user).
3. Looks up location in the user's authorized local inventory.
4. Navigates directly to `location/[id]` to display contained items.

---

## 5. Firebase Cloud Synchronization Engine

`lib/syncEngine.ts` implements bi-directional synchronization between SQLite and Firestore:

```
[Local SQLite]  <--- Push Pending (updatedAt > syncedAt) --->  [Cloud Firestore]
                <--- Pull Remote (updatedAt > lastSync)  ---
                <--- Photos Upload / Download URL       --->  [Cloud Storage]
```

### Conflict Resolution & Tombstones
- **Last-Write-Wins (LWW)**: Conflicts on scalar fields are resolved by comparing ISO UTC `updatedAt` timestamps.
- **Deletions & Tombstones**: Deleted entities retain a tombstone record (`isDeleted: true`, `updatedAt: <timestamp>`). When pulling remote updates, tombstones supersede edits with older timestamps, preventing offline devices from resurrecting deleted records.
- **Scope Isolation**: Personal items are written to `/users/{uid}/items` and never exposed to other accounts. Shared household items are written to `/households/{householdId}/items`.

---

## 6. Shared Household Architecture

A Household allows up to 5 members (including owner) to collaborate on a single synchronized inventory.

### Roles
- **Owner**: Creates household, generates invite tokens, manages household settings, controls the Pro subscription.
- **Member**: Has read/write access to shared items, locations, and photos; covered by the owner's Pro subscription.

### Secure Expiring Invitations
1. Owner generates an invite code via `createInvitation` in `lib/householdService.ts`.
2. Code is stored in `/household_invitations/{code}` with a 48-hour expiration (`expiresAt`) and `used: false`.
3. Invitee enters code; server-side validation checks expiration and verifies current member count `< 5` before atomically adding the user.

---

## 7. Google Gemini AI Vision Pipeline

Where Is It? integrates Gemini 1.5 Flash Vision for automatic item recognition:
1. User photographs an object.
2. Image is compressed and submitted with a strict prompt requiring a rigid JSON schema:
   ```json
   {
     "suggestedName": "string",
     "suggestedDescription": "string",
     "suggestedCategory": "string",
     "suggestedTags": ["string"],
     "multipleObjectsDetected": false,
     "needsUserReview": true
   }
   ```
3. `validateGeminiResponse` in `lib/geminiService.ts` strips any accidental markdown code fences, validates types, and caps string lengths.
4. Quota management: Each household is entitled to 100 AI recognition requests per monthly billing cycle. Quota usage is tracked atomically.
5. Graceful fallback: If offline or quota exhausted, user is informed and manual entry proceeds with zero friction.

---

## 8. Commercial Model & Entitlement Engine

Where Is It? enforces three clear tiers via `lib/entitlements.tsx`:

| Feature | Free ($0) | Ad-Free Lifetime ($1.99) | Where Is It? Pro ($3.99/mo) |
|---|:---:|:---:|:---:|
| Unlimited Local Inventory | ✅ | ✅ | ✅ |
| Hierarchical Locations | ✅ | ✅ | ✅ |
| Fast Offline Search | ✅ | ✅ | ✅ |
| Local Backup & Restore | ✅ | ✅ | ✅ |
| AdMob Banner Suppression | ❌ | ✅ | ✅ |
| Storage Box QR Labels & Scan | ❌ | ❌ | ✅ |
| Bi-directional Cloud Sync | ❌ | ❌ | ✅ |
| Shared Household (5 members)| ❌ | ❌ | ✅ |
| Gemini AI Item Recognition | ❌ | ❌ | ✅ (100 req/mo) |

### Entitlement Guarantees
- **Ad Suppression**: Pro subscription automatically suppresses ads.
- **Independence**: Canceling Pro does not revoke an existing Ad-Free Lifetime purchase.
- **Offline Durability**: Purchases are cached in device storage (`AsyncStorage`) so users retain entitlements even while traveling offline.

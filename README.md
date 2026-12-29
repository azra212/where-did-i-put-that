# Where Is It? 📦
> **Put it away. Find it again.**

Where Is It? is a commercial-grade, consumer-friendly mobile application built with React Native and Expo that helps users keep track of their physical belongings. From seasonal holiday ornaments in the attic to spare cables in desk drawers and labeled storage boxes in the garage, Where Is It? makes finding belongings effortless through structured photography, hierarchical locations, fast offline search, and printable QR code box labels.

---

## 📱 Features

- **Unlimited Local Inventory**: Full offline-first CRUD operations for items, descriptions, categories, tags, and favorites.
- **Hierarchical Storage Locations**: Unlimited nesting (e.g. *Home → Garage → Cabinet B → Blue Box 3*) with cycle-detection and safe deletion (contained items are never lost).
- **Item Photographs**: Durable app-managed storage, cover photo designation, full-screen previews, and compression.
- **Instant Search**: Fast search across item names, descriptions, categories, tags, and full location breadcrumb paths.
- **Location labels**: Print or share a QR label offline. Scan it or enter its readable code to see current contents. See [Location labels](docs/LOCATION_LABELS.md).
- **Bi-Directional Cloud Synchronization (Pro)**: Robust sync between SQLite, Cloud Firestore, and Firebase Storage with conflict resolution and deletion tombstones.
- **Shared Household Inventories (Pro)**: Invite up to 5 family members or roommates under a single Pro subscription with secure 48-hour expiring codes.
- **Google Gemini AI Item Recognition (Pro)**: Automatic visual identification of item names, categories, descriptions, and tags using Gemini 1.5 Flash Vision, with monthly quota tracking (100 requests/mo).
- **Commercial Monetization**:
  - **Free**: Standard tier with anchored adaptive Google AdMob bottom banner.
  - **Ad-Free Lifetime ($1.99)**: One-time non-consumable purchase permanently removing ads. Restorable across reinstalls.
  - **Where Is It? Pro ($3.99/mo)**: Auto-renewing monthly subscription unlocking cloud sync, household sharing, Gemini AI, and ad removal.
- **Local Backup & Restore**: Export complete inventories to versioned portable JSON archives with embedded photographs and path traversal protection.

---

## 🛠️ Tech Stack

- **Framework**: React Native 0.81.5, Expo SDK 54, Expo Router v6
- **Language**: TypeScript (strict mode)
- **Local Database**: Expo SQLite (WAL mode, foreign keys, schema versioning migrations)
- **Filesystem & Photos**: `expo-file-system/legacy`, `expo-image-picker`
- **QR & Printing**: `react-native-qrcode-svg`, `qrcode`, `expo-print`, `expo-sharing`, `expo-camera`
- **Cloud & Backend**: Firebase Authentication, Cloud Firestore, Firebase Storage, Firebase Cloud Functions
- **AI Vision**: Google Gemini 1.5 Flash Vision
- **In-App Purchases**: RevenueCat (`react-native-purchases`)
- **Advertising**: Google AdMob (`react-native-google-mobile-ads`)
- **Testing**: Jest, `ts-jest`

---

## 🚀 Quick Start & Local Execution

### 1. Prerequisites
- Node.js 20+ (LTS recommended)
- npm 10+
- Android Studio / Android Emulator or physical device with Expo Go / Dev Client

### 2. Installation
```bash
git clone <repo-url>
cd Wherezit
npm install
```

### 3. Running the App
```bash
# Start Expo development server
npx expo start

# Run directly on connected Android device/emulator
npx expo run:android

# Run on iOS simulator (macOS required)
npx expo run:ios
```

### 4. Running Automated Tests
```bash
npm test
```
All unit and integration tests across hierarchy validation, cycle prevention, QR formatting/parsing, backup integrity, Gemini parsing, and entitlements will execute.

### 5. Checking TypeScript Compilation
```bash
npx tsc --noEmit
```

---

## 📁 Repository Structure

```
Wherezit/
├── app/                        # Expo Router application screens
│   ├── (tabs)/
│   │   ├── _layout.tsx         # Bottom tab navigation & AdMob banner
│   │   ├── index.tsx           # Home inventory screen with search & filters
│   │   ├── locations.tsx       # Hierarchical storage locations tree
│   │   ├── scan.tsx            # Location label scanner and manual entry
│   │   └── settings.tsx        # Account, cloud sync, households, backups
│   ├── _layout.tsx             # Root layout with Auth & Entitlements providers
│   ├── add-item.tsx            # Add item with photo capture & Gemini AI
│   ├── edit-item/[id].tsx      # Edit item, manage photos, and delete
│   ├── location/[id].tsx       # Location details, sub-locations, QR label print
│   ├── paywall.tsx             # Commercial pricing & feature comparison
│   └── backup-restore.tsx      # Local export & JSON restore
├── components/                 # Reusable UI widgets
│   ├── AdBanner.tsx            # Google AdMob adaptive bottom banner
│   ├── ItemCard.tsx            # Item list card with photo thumbnail & star
│   └── ScreenHeader.tsx        # Navigation header
├── constants/
│   └── theme.ts                # Where Is It? brand colors & design tokens
├── functions/                  # Firebase Cloud Functions (Node.js/TypeScript)
│   └── src/index.ts            # RevenueCat webhook, invite validator, AI proxy
├── lib/                        # Business logic, services & repositories
│   ├── authService.tsx         # Firebase Auth & profile context
│   ├── backupService.ts        # Portable archive generator & validator
│   ├── categories.ts           # Standard category definitions
│   ├── db.ts                   # SQLite init & schema migrations (v7)
│   ├── entitlements.tsx        # Free / Ad-Free / Pro entitlement engine
│   ├── firebase.ts             # Firebase client SDK initialization
│   ├── geminiService.ts        # Google Gemini Vision API & quota tracker
│   ├── householdService.ts     # Household management & 48h expiring invites
│   ├── itemsRepo.ts            # SQLite items repository & search engine
│   ├── locationsRepo.ts        # SQLite hierarchical locations & cycle detection
│   ├── photoService.ts         # App-managed durable photo storage
│   ├── photosRepo.ts           # SQLite photo records repository
│   ├── qrService.ts            # QR URI encoding/parsing & printable labels
│   └── syncEngine.ts           # SQLite <-> Firestore bidirectional sync
├── __tests__/                  # Automated test suite (36 passing tests)
├── firestore.rules             # Cloud Firestore security rules
├── storage.rules               # Firebase Cloud Storage security rules
├── jest.config.js              # Jest configuration
├── jest.setup.js               # Jest native mocks
└── app.json                    # Expo application manifest
```

---

## 📖 Further Documentation

For complete technical and commercial setup guides, see:
- [ARCHITECTURE.md](ARCHITECTURE.md) — Comprehensive technical architecture
- [FIREBASE_SETUP.md](FIREBASE_SETUP.md) — Firebase, Firestore, Storage & Cloud Functions setup
- [GOOGLE_PLAY_SETUP.md](GOOGLE_PLAY_SETUP.md) — Play Console, products, and release steps
- [ADMOB_SETUP.md](ADMOB_SETUP.md) — AdMob banner configuration & test IDs
- [GEMINI_SETUP.md](GEMINI_SETUP.md) — Google Gemini API configuration & quota enforcement
- [OPERATING_COSTS.md](OPERATING_COSTS.md) — Operating expense projections for 100, 1k, 10k users
- [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) — Production release checklist
- [TEST_RESULTS.md](TEST_RESULTS.md) — Executed tests, status, and verification log

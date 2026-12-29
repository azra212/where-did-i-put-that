# Firebase Setup & Deployment Guide

This document outlines the exact steps required to configure, deploy, and verify the Firebase backend services for Where Is It?.

---

## 1. Firebase Project Creation

1. Navigate to the [Firebase Console](https://console.firebase.google.com/).
2. Click **Add project** and name it `where-is-it-prod` (or your preferred project name).
3. Disable Google Analytics initially unless required for marketing attribution.
4. Upgrade project to the **Blaze (Pay-as-you-go)** plan to allow Cloud Functions deployment (the free tier includes generous monthly allowances: 2M Cloud Function invocations, 1GB Firestore storage, and 5GB Storage per month).

---

## 2. Register Android & iOS Applications

### Android Application
1. In Project Settings, click **Add App** and select **Android**.
2. **Android package name**: `com.whereisit.app`
3. **App nickname**: `Where Is It? Android`
4. Register your debug and release SHA-1 certificate fingerprints (obtained via `./gradlew signingReport` or EAS credentials).
5. Download `google-services.json` and place it in the project root directory.

### iOS Application
1. In Project Settings, click **Add App** and select **iOS**.
2. **Apple bundle ID**: `com.whereisit.app`
3. Download `GoogleService-Info.plist` and place it in the project root directory.

---

## 3. Firebase Authentication

1. In the Firebase Console, go to **Build → Authentication**.
2. Click **Get Started**.
3. Under the **Sign-in method** tab:
   - **Email/Password**: Enable both "Email/Password" and optionally "Email link (passwordless sign-in)".
   - **Google**: Enable Google sign-in provider, select the project support email, and save.
4. Set User Account Deletion policies under Settings to comply with GDPR/Play Store account deletion guidelines.

---

## 4. Cloud Firestore Configuration

1. In the console, go to **Build → Firestore Database**.
2. Click **Create database**.
3. Choose a multi-region or regional location close to your users (e.g. `nam5` for US Central or `eur3` for Europe).
4. Select **Start in production mode**.
5. Deploy the provided security rules:
   ```bash
   firebase deploy --only firestore:rules
   ```
6. The rules are defined in `firestore.rules` and enforce:
   - Only owners can access `/users/{uid}/*`.
   - Only authorized members can read or write to `/households/{householdId}/*`.
   - Max 5 members limit per household.
   - Secure validation on `/household_invitations/{code}`.

---

## 5. Firebase Cloud Storage Configuration

1. In the console, go to **Build → Storage**.
2. Click **Get Started**.
3. Select your storage bucket location.
4. Deploy the provided storage security rules:
   ```bash
   firebase deploy --only storage
   ```
5. The rules in `storage.rules` enforce:
   - Max file size of 10 MB per photograph.
   - Content-type restriction matching `image/*`.
   - Isolation between personal photos and household photos.

---

## 6. Firebase Cloud Functions Deployment

The `functions/` directory contains server-side handlers for RevenueCat webhooks, household invite validation, and Gemini AI proxying.

### Configuration Variables
Set secret keys in Firebase Secret Manager:
```bash
firebase functions:secrets:set REVENUECAT_WEBHOOK_AUTH
# When prompted, enter a secure random secret token

firebase functions:secrets:set GEMINI_API_KEY
# When prompted, enter your Google AI Studio API key
```

### Deployment
```bash
cd functions
npm install
npm run build
firebase deploy --only functions
```

Functions deployed:
- `revenueCatWebhook`: HTTPS endpoint receiving purchase webhooks.
- `acceptHouseholdInvite`: Callable function validating codes and capping members at 5.
- `recognizeItemVision`: Callable function checking quota before invoking Gemini Vision.

---

## 7. Firebase App Check (Production Abuse Mitigation)

1. In the console, go to **Build → App Check**.
2. Register providers:
   - **Android**: Play Integrity API.
   - **iOS**: DeviceCheck / App Attest.
3. Enforce App Check on Cloud Firestore, Storage, and Cloud Functions to reject traffic originating from unauthorized non-app callers.

---

## 8. Client Environment Variables

Create a `.env` file in the project root for local development builds:
```env
EXPO_PUBLIC_FIREBASE_API_KEY=your_firebase_web_api_key
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=where-is-it-prod.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=where-is-it-prod
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=where-is-it-prod.appspot.com
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
EXPO_PUBLIC_FIREBASE_APP_ID=your_app_id
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_api_key
```

When building with EAS Build, configure these under **EAS Secrets**:
```bash
eas secret:create --name EXPO_PUBLIC_FIREBASE_API_KEY --value "..."
```

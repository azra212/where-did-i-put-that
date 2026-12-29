# Production Release Checklist

Before submitting Where Is It? to Google Play Store or Apple App Store, complete and verify every item on this checklist.

---

## 1. App Configuration & Branding Assets
- [ ] Application name in `app.json` set to `Where Is It?`.
- [ ] Android package name set to `com.whereisit.app`.
- [ ] High-resolution app icon (512×512 PNG, no alpha) placed at `assets/images/logo.png`.
- [ ] Adaptive launcher icon assets configured in `app.json`.
- [ ] Splash screen configured with brand colors (`#F7F7F5` light, `#121415` dark).
- [ ] Deep linking scheme `whereisit://` verified in `app.json`.

---

## 2. Firebase & Cloud Infrastructure
- [ ] Production Firebase project created on Blaze pay-as-you-go plan.
- [ ] `google-services.json` downloaded from Firebase Console and placed in project root.
- [ ] SHA-1 fingerprints from Google Play App Signing registered in Firebase Console.
- [ ] Firebase Authentication enabled (Email/Password and Google Sign-In).
- [ ] Firestore Security Rules deployed (`firestore.rules`).
- [ ] Cloud Storage Security Rules deployed (`storage.rules`).
- [ ] Cloud Functions deployed (`functions/src/index.ts`).
- [ ] Firebase App Check registered with Play Integrity provider.
- [ ] Budget alerts configured in Google Cloud Console ($25/mo threshold).

---

## 3. Monetization & In-App Purchases
- [ ] Google Play Merchant payments account active and verified.
- [ ] In-App Product `whereisit_remove_ads_lifetime` created ($1.99) and active.
- [ ] Subscription `whereisit_pro_monthly` created ($3.99/mo) with 7-day grace period.
- [ ] RevenueCat project configured with Google Play Service Account.
- [ ] Entitlements `ad_free` and `pro` mapped to respective products in RevenueCat.
- [ ] RevenueCat webhook configured to point to `revenueCatWebhook` Cloud Function with Bearer auth token.
- [ ] License testers added in Google Play Console for sandbox testing.
- [ ] Tested purchasing Pro, canceling Pro, restoring purchases, and verified lifetime Ad-Free is never revoked.

---

## 4. Google AdMob Advertising
- [ ] AdMob application registered and linked to package `com.whereisit.app`.
- [ ] Anchored adaptive banner ad unit created.
- [ ] Production AdMob App ID and Ad Unit IDs configured in EAS secrets / environment.
- [ ] GDPR and regional privacy consent messages published in AdMob UMP.
- [ ] Verified banner ad does not overlap navigation buttons, keyboard, or camera views.
- [ ] Verified banner is completely suppressed for Ad-Free and Pro users.

---

## 5. Google Gemini AI Vision
- [ ] Google AI Studio / Vertex AI credentials generated.
- [ ] Server secret `GEMINI_API_KEY` set in Cloud Functions Secret Manager.
- [ ] Tested image downscaling and visual recognition flow.
- [ ] Verified monthly quota reservation (100 requests/household/mo).
- [ ] Verified friendly fallback to manual entry when offline or quota reached.

---

## 6. Security & Privacy Audit
- [ ] Verified no sensitive secret API keys or private service account JSONs are committed to git.
- [ ] Hosted public Privacy Policy URL prepared (addressing photos, inventory, and AI processing).
- [ ] Hosted Account Deletion instructions URL prepared (Google Play requirement).
- [ ] Verified backup archive validator blocks directory traversal attempts (`..` in file paths).
- [ ] Verified cross-household data isolation via Firestore Security Rules.

---

## 7. Quality Assurance & Pre-Flight Testing
- [ ] All 36 automated tests passing (`npm test`).
- [ ] TypeScript strict compilation clean (`npx tsc --noEmit`).
- [ ] Tested offline mode: app launches and operates with zero network connection.
- [ ] Tested QR box label printing and camera scanning.
- [ ] Tested full local inventory export and restore from backup.
- [ ] Tested location reparenting and cycle prevention.
- [ ] Production Android App Bundle (.aab) built successfully using EAS Build.

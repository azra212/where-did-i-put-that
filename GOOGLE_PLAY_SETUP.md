# Google Play Console & In-App Purchases Setup

This guide details configuring Google Play Console, in-app billing products, subscriptions, license testing, and RevenueCat synchronization for Where Is It?.

---

## 1. Google Play Console Account & App Registration

1. Log in to [Google Play Console](https://play.google.com/console).
2. Ensure you have an active Google Play Developer account and completed the identity verification process.
3. In **Merchant Settings**, set up a payments profile to enable monetization.
4. Click **Create app**:
   - **App name**: `Where Is It?`
   - **Default language**: English (United States)
   - **App or game**: App
   - **Free or paid**: Free (contains in-app purchases and ads)
   - **Declaration**: Accept Developer Program Policies and US export laws.

---

## 2. Package Name & Signing Key

- **Package Name**: `com.whereisit.app` (configured in `app.json`)
- **Google Play App Signing**: Enable Play App Signing so Google manages and protects your release signing keys.
- Obtain the SHA-1 fingerprint from Play App Signing to register in Firebase Console for Google Sign-In and Play Integrity.

---

## 3. In-App Products (Non-Consumable)

1. In Play Console, navigate to **Monetize → Products → In-app products**.
2. Click **Create product**:
   - **Product ID**: `whereisit_remove_ads_lifetime`
   - **Name**: `Ad-Free Lifetime`
   - **Description**: `Permanent removal of banner advertising throughout Where Is It?.`
   - **Price**: `$1.99 USD` (adjust exchange rates automatically)
3. Save and click **Activate**.

---

## 4. Subscriptions (Auto-Renewing)

1. In Play Console, navigate to **Monetize → Products → Subscriptions**.
2. Click **Create subscription**:
   - **Subscription ID**: `whereisit_pro_monthly`
   - **Name**: `Where Is It? Pro Monthly`
   - **Description**: `Full cloud synchronization, QR storage labels, Google Gemini AI recognition, and shared household access.`
3. Add a **Base Plan**:
   - **Type**: Auto-renewing
   - **Billing period**: 1 month
   - **Grace period**: 7 days (recommended to retain subscribers during card updates)
   - **Price**: `$3.99 USD / month`
4. Save and activate the base plan and subscription.

---

## 5. RevenueCat Configuration

Where Is It? uses RevenueCat (`react-native-purchases`) to manage store purchases cross-platform.

1. Sign in to [RevenueCat Dashboard](https://app.revenuecat.com/).
2. Create a Project named `Where Is It?`.
3. In Project Settings → **API Keys**, copy the Public SDK Key (`goog_...` for Android).
4. In **Apps**, add Google Play app:
   - Provide the Google Play package name: `com.whereisit.app`.
   - Connect a Google Cloud Service Account with Play Developer API access.
5. In **Entitlements**:
   - Create Entitlement ID: `ad_free` → Attach product `whereisit_remove_ads_lifetime`.
   - Create Entitlement ID: `pro` → Attach product `whereisit_pro_monthly`.
6. In **Offerings**:
   - Set up default offering with packages:
     - Lifetime: `whereisit_remove_ads_lifetime`
     - Monthly: `whereisit_pro_monthly`
7. In **Integrations → Webhooks**:
   - Point webhook URL to your deployed Firebase Function:
     `https://<region>-<project-id>.cloudfunctions.net/revenueCatWebhook`
   - Set Authorization Header: `Bearer <YOUR_REVENUECAT_WEBHOOK_AUTH>`

---

## 6. License Testers & Sandbox Testing

1. In Play Console, navigate to **Settings → License testing**.
2. Add your testing Google accounts.
3. Set **License response** to `RESPOND_NORMALLY`.
4. License testers can purchase subscriptions in test mode without incurring real charges. Subscriptions renew on an accelerated schedule (e.g. 5 minutes per month) for rapid testing.

---

## 7. Creating an Internal Testing Release

1. Build Android App Bundle (.aab) with EAS:
   ```bash
   eas build --platform android --profile production
   ```
2. In Play Console, go to **Testing → Internal testing**.
3. Create a new release, upload the `.aab` file, and set release notes.
4. Add internal testers via email list and share the opt-in testing URL.

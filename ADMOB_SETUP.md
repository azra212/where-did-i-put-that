# Google AdMob Advertising Setup

Where Is It? displays bottom anchored adaptive banner advertising to Free tier users. Advertising is completely suppressed for Ad-Free Lifetime users, active Pro subscribers, and eligible Pro household members.

---

## 1. Google AdMob Account & App Registration

1. Sign in to [Google AdMob](https://admob.google.com/).
2. Click **Apps → Add App**:
   - **Platform**: Android
   - **Is the app listed on a supported app store?**: Select "No" during initial development; link to Google Play once published.
   - **App name**: `Where Is It?`
3. Note your **AdMob App ID**: `ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX`.
4. Configure in `app.json` under `react-native-google-mobile-ads`:
   ```json
   [
     "react-native-google-mobile-ads",
     {
       "androidAppId": "ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX",
       "iosAppId": "ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX"
     }
   ]
   ```

---

## 2. Banner Ad Unit Creation

1. In AdMob, select your Where Is It? app.
2. Click **Ad units → Add ad unit**.
3. Select **Banner**:
   - **Ad unit name**: `Where Is It? Main Bottom Banner`
   - **Ad type**: Text, image, and rich media
   - **Automatic refresh**: Google optimized (30–120s)
4. Note your **Ad Unit ID**: `ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX`.

---

## 3. Test Ad Units for Development

> [!IMPORTANT]
> Never use production AdMob Ad Unit IDs during development or manual QA testing. Google will flag test impressions on production units as invalid traffic and may suspend your AdMob account.

Where Is It? is pre-configured in `components/AdBanner.tsx` to automatically use Google's official test ad units in development builds:
- **Android Test App ID**: `ca-app-pub-3940256099942544~3347511713`
- **Android Test Banner ID**: `ca-app-pub-3940256099942544/6300978111`
- **iOS Test Banner ID**: `ca-app-pub-3940256099942544/2934735716`

---

## 4. Privacy, Consent & User Messaging Platform (UMP)

Where Is It? respects regional privacy regulations (GDPR in Europe, CCPA/CPRA in California, LGPD in Brazil):
1. In AdMob, go to **Privacy & messaging**.
2. Create and publish a **GDPR message**:
   - Enable user consent choices (Consent / Do not consent / Manage options).
   - Link to your official privacy policy URL.
3. In `components/AdBanner.tsx`, banner requests are configured with `requestNonPersonalizedAdsOnly: true` if consent is not granted, or standard personalized banners when accepted.

---

## 5. UI Placement & Rules Adherence

Where Is It?'s banner implementation follows Google's AdMob placement policies:
- Anchored at the screen bottom, clear of navigation elements and buttons.
- Safe-area aware on devices with gesture navigation bars or home indicators.
- Automatically hidden whenever the on-screen software keyboard appears.
- Zero interstitial ads, zero rewarded video ads, zero unexpected popups.
- Completely suppressed on paywall and sensitive checkout screens.

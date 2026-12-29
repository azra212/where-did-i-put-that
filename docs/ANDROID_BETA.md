# Where Is It? Android beta

This work builds on integration/where-is-it-checkpoint at 20008e33cac163c9083e27b2eb10861983989409. Use the beta source snapshot supplied with the test build. The original Windows checkout and installation can stay in place.

## Test the side-by-side APK

Open the verified APK on an Android phone or run:

```sh
adb install -r where-is-it-beta.apk
adb shell am start -n com.azrail2122.wheredidiputthat.preview/.MainActivity
```

The app appears as **Where Is It? Beta** and has its own inventory sandbox. Select that icon and keep the original app installed. An update must match the previous preview certificate (SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`). Export a Personal backup before updating. After schema 8 opens the preview database, keep the updated APK in place. The prior schema 7 build cannot safely roll back that database. A required install permission can be granted to the app opening this file.

Use synthetic inventory for this smoke test:

1. Launch in airplane mode. Create a room, a nested box, and two items. Edit a name, note, category, and location, then find the result with search.
2. Add an image using the system photo picker and another using the camera. Try denying the camera permission once, then grant it. Open the images, close the app, and verify they remain readable after a cold launch.
3. Open the box and choose **Label this location**. Follow the [location label smoke test](LOCATION_LABELS.md) to scan, enter its readable code, print, and save a PDF.
4. Export a Personal JSON backup, then test Merge and Replace with a disposable inventory. Verify the expected photos appear, and verify that an invalid archive reports an error.
5. Confirm the Settings screen identifies the build as local-only. Cloud sync, accounts, Household sharing, and AI are disabled. There should be no ads or purchase prompts.

## Build and verify

Use Node 24, JDK 17, Android SDK API 36, Build Tools 36.0.0, NDK 27.1.12297006, and Gradle 8.14.3. Build in a disposable checkout. Set JAVA_HOME and ANDROID_HOME on the build computer.

```sh
npm ci --ignore-scripts
export EXPO_NO_DOTENV=1 EXPO_NO_TELEMETRY=1
export WHERE_IS_IT_ANDROID_BETA=preview
npx expo prebuild --clean --platform android --no-install
# Restore the exact authorized prior preview signing config before building.
(cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64)
```

APK output is android/app/build/outputs/apk/release/app-release.apk. Use Android SDK aapt dump badging and apksigner verify --print-certs to check the package, permissions, version, and signer before sharing.

For a Play AAB, use a separate build or preserve the APK before regenerating the Android project:

```sh
export WHERE_IS_IT_ANDROID_BETA=play
npx expo prebuild --clean --platform android --no-install
(cd android && ./gradlew :app:bundleRelease -PreactNativeArchitectures=arm64-v8a,x86_64)
```

The unsigned bundle output is android/app/build/outputs/bundle/release/app-release.aab. Verify the base manifest with bundletool dump manifest. The package must be com.azrail2122.wheredidiputthat and the display name **Where Is It?**. Version code 3 is above the earlier preview (2) and public APK (1). Before upload, check the highest version code in Play Console across all tracks and increment if needed.

## Play Console and signing gates

1. Open the existing app record. Verify its package and App Integrity certificates. Sign the bundle locally with the existing Play upload key. Compare the resulting certificate fingerprint to Play Console's **upload certificate**. An upload key password or keystore should stay on the authorized signing machine.
2. For a Play-delivered upgrade, compare the installed app's signer to the **app signing certificate** expected on the delivered APK. The public v1.0.0 side-load uses SHA-256 4b2ee4c6b5e246c9ee1fe5d0bb026988d86f9b43bcd871757803b4f1474d6253. If signers differ and no supported lineage exists, keep the old app installed. Use side-by-side testing until there is a safe inventory transfer or verified upgrade path.
3. On a disposable device with an eligible signed old installation, seed inventory, update in place without clearing storage, and verify the v1 or v6 data and photos through a cold launch. Also test an existing v7 inventory. Synthetic migration checks do not establish package-signing compatibility.
4. When separately authorized, create an **Internal testing** release in the existing app, add the Google accounts of testers, upload the signed AAB, and provide the opt-in URL. Internal testing supports up to 100 testers. Complete the Console declarations that apply to the build, including privacy and Data safety, ads, app access, and content rating.
5. Move to a **Closed testing** track when broader testing is needed. If Play applies its newer personal-account production gate, meet the separate closed-test requirement of at least 12 testers continuously opted in for at least 14 days before applying for production access.

References: [Play testing tracks](https://support.google.com/googleplay/android-developer/answer/9845334) · [Personal account closed testing](https://support.google.com/googleplay/android-developer/answer/14151465) · [Play App Signing](https://developer.android.com/studio/publish/app-signing)

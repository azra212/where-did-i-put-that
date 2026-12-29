// components/AdBanner.tsx
import React, { useState, useEffect } from "react";
import { View, Platform, StyleSheet, Keyboard } from "react-native";
import { BannerAd, BannerAdSize, TestIds } from "react-native-google-mobile-ads";
import { useEntitlements } from "@/lib/entitlements";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Official Google AdMob Test Ad Unit IDs
const ADMOB_BANNER_ID = Platform.select({
  android: __DEV__ ? TestIds.ADAPTIVE_BANNER : "ca-app-pub-3940256099942544/6300978111",
  ios: __DEV__ ? TestIds.ADAPTIVE_BANNER : "ca-app-pub-3940256099942544/2934735716",
  default: TestIds.ADAPTIVE_BANNER,
});

export default function AdBanner() {
  const { isAdFree, isPro } = useEntitlements();
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [adLoaded, setAdLoaded] = useState(false);
  const [adError, setAdError] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Suppress ads completely if user has ad-free lifetime, pro, or if keyboard is showing
  if (isAdFree || isPro || keyboardVisible || adError) {
    return null;
  }

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, 4) }]}>
      <BannerAd
        unitId={ADMOB_BANNER_ID}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        requestOptions={{
          requestNonPersonalizedAdsOnly: true,
        }}
        onAdLoaded={() => {
          setAdLoaded(true);
        }}
        onAdFailedToLoad={(error) => {
          console.warn("AdMob banner failed to load:", error);
          setAdError(true);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    zIndex: 10,
  },
});

import { useI18n } from "@/lib/i18n/provider";
// app/(tabs)/scan.tsx
import { isLocalBeta } from "@/lib/localBeta";
import React, { useState, useEffect } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { parseLocationQrUri } from "@/lib/qrService";
import { getLocationById } from "@/lib/locationsRepo";
import { useEntitlements } from "@/lib/entitlements";
import { haptics } from "@/lib/haptics";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";

export default function ScanScreen() {
  const { t, alert } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isPro } = useEntitlements();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [torch, setTorch] = useState(false);

  useEffect(() => {
    if (!permission?.granted) {
      requestPermission();
    }
  }, [permission, requestPermission]);

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);

    if (!isLocalBeta && !isPro) {
      alert(
        t("proFeature"),
        t("scanProMessage"),
        [
          { text: t("viewPlans"), onPress: () => router.push("/paywall") },
          { text: t("cancel"), style: "cancel", onPress: () => setScanned(false) },
        ],
      );
      return;
    }

    const parsed = parseLocationQrUri(data);
    if (!parsed.isValid || !parsed.locationId) {
      alert(
        t("invalidQr"),
        parsed.error || t("unrecognizedQr"),
        [{ text: t("scanAgain"), onPress: () => setScanned(false) }],
      );
      return;
    }

    // Verify location exists in SQLite
    const loc = await getLocationById(parsed.locationId);
    if (!loc || (isLocalBeta && loc.scope !== "personal")) {
      haptics.errorNotification();
      alert(
        t("locationNotFound"),
        t("missingQrLocation"),
        [{ text: t("ok"), onPress: () => setScanned(false) }],
      );
      return;
    }

    haptics.successNotification();
    // Navigate to location details
    router.push(`/location/${loc.id}`);
    setTimeout(() => setScanned(false), 1500);
  };

  if (!permission) {
    return (
      <View style={styles.center}>
        <Text style={styles.infoText}>{t("requestingCamera")}</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.center, { padding: 24 }]}>
        <Icon name="camera-outline" size={56} color="#4F8A8B" />
        <Text style={styles.permTitle}>{t("cameraPermissionTitle")}</Text>
        <Text style={styles.permSubtitle}>
          {t("scanCameraPermission")}
        </Text>
        <Pressable onPress={requestPermission} style={styles.permButton}>
          <Text style={styles.permButtonText}>{t("grantPermission")}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFillObject}
        enableTorch={torch}
        barcodeScannerSettings={{
          barcodeTypes: ["qr"],
        }}
        onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
      >
        {/* Overlay with scanning guide */}
        <View style={[styles.overlay, { paddingTop: insets.top + 20 }]}>
          <View style={styles.headerRow}>
            <Text style={styles.overlayTitle}>{t("scanBox")}</Text>
            <Pressable
              onPress={() => setTorch((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={t(torch ? "torchOff" : "torchOn")}
              style={styles.torchButton}
            >
              <Icon
                name={torch ? "flash" : "flash-off"}
                size={22}
                color="#FFFFFF"
              />
            </Pressable>
          </View>

          <Text style={styles.overlaySubtitle}>
            {t("alignQr")}
          </Text>

          {/* Target Box */}
          <View style={styles.targetFrame}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
          </View>

          {scanned && (
            <View style={styles.scannedBadge}>
              <Text style={styles.scannedBadgeText}>{t("processing")}</Text>
            </View>
          )}

          {!isLocalBeta && !isPro && (
            <Pressable
              onPress={() => router.push("/paywall")}
              style={styles.proPrompt}
            >
              <Icon name="sparkles" size={16} color="#F59E0B" />
              <Text style={styles.proPromptText}>
                {t("qrProNote")}
              </Text>
            </Pressable>
          )}
        </View>
      </CameraView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F7F7F5",
  },
  infoText: {
    fontSize: 14,
    color: "#64748B",
  },
  permTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
    marginTop: 16,
  },
  permSubtitle: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 18,
  },
  permButton: {
    backgroundColor: "#4F8A8B",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 20,
  },
  permButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 40,
    paddingHorizontal: 20,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
  },
  overlayTitle: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  torchButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  overlaySubtitle: {
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
    marginTop: 8,
    textAlign: "center",
  },
  targetFrame: {
    width: 240,
    height: 240,
    position: "relative",
    marginVertical: "auto",
  },
  corner: {
    position: "absolute",
    width: 28,
    height: 28,
    borderColor: "#4F8A8B",
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 10,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 10,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 10,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 10,
  },
  scannedBadge: {
    backgroundColor: "#4F8A8B",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    marginBottom: 16,
  },
  scannedBadgeText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  proPrompt: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(15, 23, 42, 0.85)",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 6,
  },
  proPromptText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
});

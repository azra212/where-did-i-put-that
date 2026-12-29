import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Keyboard, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useI18n } from "@/lib/i18n/provider";
import { haptics } from "@/lib/haptics";
import { createLabelScanAttempt } from "@/lib/labelScanAttempt";
import { findPersonalLocationByLabelCode, findPersonalLocationByQrId } from "@/lib/locationsRepo";
import { parseLocationLabelCode, parseLocationQrUri } from "@/lib/qrService";

const messages = {
  denied: "scanDenied",
  blocked: "scanBlocked",
  unavailable: "scanUnavailable",
  unknown: "scanUnknown",
  unsupported: "scanUnsupported",
  invalid: "scanInvalid",
  missing: "scanMissing",
  ambiguous: "scanAmbiguous",
  lookup: "scanLookupFailed",
  settings: "scanSettingsFailed",
} as const;

export default function ScanScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const theme = useColorScheme() === "dark" ? Colors.dark : Colors.light;
  const [, requestPermission, getPermission] = useCameraPermissions();
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [cameraAttempt, setCameraAttempt] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<keyof typeof messages | null>(null);
  const [codeText, setCodeText] = useState("");
  const attempts = useRef(createLabelScanAttempt()).current;
  const permissionAttempt = useRef<number | null>(null);

  const reset = useCallback(() => {
    attempts.reset();
    permissionAttempt.current = null;
    setCameraAttempt(null);
    setStarting(false);
    setBusy(false);
  }, [attempts]);

  useFocusEffect(useCallback(() => {
    setMessage(null);
    return reset;
  }, [reset]));

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setForeground(state === "active");
      // A system permission prompt can temporarily inactivate the app.
      if (state !== "active" && permissionAttempt.current === null) reset();
    });
    return () => subscription.remove();
  }, [reset]);

  async function startCamera() {
    if (permissionAttempt.current !== null || !focused || !foreground) return;
    Keyboard.dismiss();
    const token = attempts.start();
    permissionAttempt.current = token;
    setMessage(null);
    setStarting(true);

    try {
      if (Platform.OS === "web" && !(await CameraView.isAvailableAsync())) {
        if (attempts.isCurrent(token)) setMessage("unavailable");
        return;
      }
      if (!attempts.isCurrent(token)) return;
      let permission = await getPermission();
      if (!attempts.isCurrent(token)) return;
      if (!permission.granted && permission.canAskAgain) permission = await requestPermission();
      if (!attempts.isCurrent(token)) return;
      if (permission.granted) setCameraAttempt(token);
      else setMessage(permission.canAskAgain ? "denied" : "blocked");
    } catch {
      if (attempts.isCurrent(token)) setMessage("unavailable");
    } finally {
      if (permissionAttempt.current === token) {
        permissionAttempt.current = null;
        setStarting(false);
      }
    }
  }

  async function openLabel(text: string, cameraToken?: number) {
    if (!focused || !foreground) return;
    const token = cameraToken ?? attempts.start();
    if (!attempts.claim(token)) return;

    setCameraAttempt(null);
    setMessage(null);
    setStarting(false);
    permissionAttempt.current = null;
    Keyboard.dismiss();

    const code = cameraToken === undefined ? parseLocationLabelCode(text) : null;
    const qr = parseLocationQrUri(text);
    if (!code && !qr.isValid) {
      setMessage(qr.error === "unsupported" ? "unsupported" : cameraToken === undefined ? "invalid" : "unknown");
      return;
    }

    setBusy(true);
    try {
      const result = code
        ? await findPersonalLocationByLabelCode(code)
        : qr.isValid ? await findPersonalLocationByQrId(qr.locationId) : null;
      if (!attempts.isCurrent(token)) return;
      if (result?.status === "found") {
        reset();
        setCodeText("");
        haptics.successNotification();
        router.push({ pathname: "/location/[id]", params: { id: result.id } });
      } else {
        setMessage(result?.status === "ambiguous" ? "ambiguous" : "missing");
      }
    } catch {
      if (attempts.isCurrent(token)) setMessage("lookup");
    } finally {
      if (attempts.isCurrent(token)) setBusy(false);
    }
  }

  const showCamera = focused && foreground && cameraAttempt !== null;
  const canOpenCode = !!codeText.trim() && !busy;
  const secondary = [styles.secondaryButton, { borderColor: theme.border }];
  const action = [styles.actionText, { color: theme.textPrimary }];
  const help = [styles.help, { color: theme.textSecondary }];

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.content, { paddingTop: Math.max(insets.top, 16) + 16 }]}
      keyboardShouldPersistTaps="handled"
    >
      <Text accessibilityRole="header" style={[styles.title, { color: theme.textPrimary }]}>
        {t("scanLabelTitle")}
      </Text>

      {showCamera ? (
        <>
          <View style={styles.camera}>
            <CameraView
              key={cameraAttempt}
              style={StyleSheet.absoluteFillObject}
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={({ data }) => void openLabel(data, cameraAttempt)}
              onMountError={() => {
                if (!attempts.claim(cameraAttempt)) return;
                reset();
                setMessage("unavailable");
              }}
            />
            <View pointerEvents="none" style={styles.guide} />
            <Pressable accessibilityRole="button" onPress={reset} style={styles.closeCamera}>
              <Text style={styles.primaryText}>{t("scanCloseCamera")}</Text>
            </Pressable>
          </View>
          <Text style={help}>{t("scanCameraHint")}</Text>
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: starting || busy, busy: starting }}
          disabled={starting || busy}
          onPress={() => void startCamera()}
          style={[styles.primaryButton, (starting || busy) && styles.disabled]}
        >
          <Text style={styles.primaryText}>{starting ? t("scanOpeningCamera") : t("scanQrAction")}</Text>
        </Pressable>
      )}

      {busy && <Text accessibilityLiveRegion="polite" style={help}>{t("scanLookingUp")}</Text>}
      {message && (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={help}>{t(messages[message])}</Text>
      )}
      {message === "blocked" && Platform.OS !== "web" && (
        <Pressable accessibilityRole="button" style={secondary}
          onPress={() => void Linking.openSettings().catch(() => setMessage("settings"))}
        >
          <Text style={action}>{t("scanOpenSettings")}</Text>
        </Pressable>
      )}

      <Text style={action}>{t("scanEnterCode")}</Text>
      <TextInput
        accessibilityLabel={t("scanLabelCode")}
        autoCapitalize="characters"
        autoCorrect={false}
        value={codeText}
        onChangeText={setCodeText}
        onFocus={reset}
        onSubmitEditing={() => canOpenCode && void openLabel(codeText)}
        returnKeyType="go"
        placeholder="AB12-CD34-EF56"
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.card, borderColor: theme.border }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canOpenCode }}
        disabled={!canOpenCode}
        onPress={() => void openLabel(codeText)}
        style={[styles.primaryButton, !canOpenCode && styles.disabled]}
      >
        <Text style={styles.primaryText}>{t("scanOpenLocation")}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={secondary} onPress={() => {
        reset();
        router.navigate("/(tabs)/locations");
      }}>
        <Text style={action}>{t("scanBrowseLocations")}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: "800", marginBottom: 4 },
  primaryButton: {
    minHeight: 48, alignItems: "center", justifyContent: "center",
    borderRadius: 12, padding: 12, backgroundColor: "#3B696A",
  },
  primaryText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700", textAlign: "center" },
  secondaryButton: {
    minHeight: 48, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderRadius: 12, padding: 12,
  },
  actionText: { fontSize: 16, fontWeight: "700" },
  disabled: { opacity: 0.55 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 17 },
  help: { fontSize: 15 },
  camera: {
    height: 228, borderRadius: 14, overflow: "hidden", alignItems: "center",
    justifyContent: "center", backgroundColor: "#121415",
  },
  guide: { width: 126, height: 126, borderColor: "#FFFFFF", borderWidth: 2, borderRadius: 8 },
  closeCamera: {
    position: "absolute", bottom: 4, minHeight: 44, justifyContent: "center",
    paddingHorizontal: 12, backgroundColor: "#121415", borderRadius: 10, maxWidth: "100%",
  },
});

import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useI18n } from "@/lib/i18n/provider";
import { formatLocationLabelCode, formatLocationQrUri, printStorageLabel, shareStorageLabelPdf } from "@/lib/qrService";

export default function LocationLabelModal({ location, onClose }: {
  location: { id: string; name: string };
  onClose: () => void;
}) {
  const { t, alert } = useI18n();
  const theme = useColorScheme() === "dark" ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);

  async function outputLabel(action: "print" | "pdf") {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      if (action === "print") {
        if (await printStorageLabel(location) === "unavailable") {
          alert(t("labelPrintUnavailable"), t("labelStillUsable"));
        }
      } else if (await shareStorageLabelPdf(location, t("locationLabelTitle")) === "unavailable") {
        alert(t("labelShareUnavailable"), t("labelPrintSuggestion"));
      }
    } catch {
      alert(action === "print" ? t("labelPrintFailed") : t("labelShareFailed"), t("labelTryAgain"));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: theme.card }]}>
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(20, insets.bottom) }]}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={[styles.title, { color: theme.textPrimary }]}>{t("locationLabelTitle")}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t("labelClose")} onPress={onClose} style={styles.close}>
                <Ionicons name="close" size={24} color={theme.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.preview}>
              <Text style={styles.locationName}>{location.name}</Text>
              <View accessible accessibilityRole="image" accessibilityLabel={t("labelQrCode")}>
                <QRCode value={formatLocationQrUri(location)} size={144} quietZone={24} />
              </View>
              <Text selectable style={styles.code}>{formatLocationLabelCode(location)}</Text>
            </View>
            <Text style={[styles.help, { color: theme.textSecondary }]}>
              {t("labelInstructions")}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy }}
              disabled={busy}
              onPress={() => void outputLabel("print")}
              style={[styles.button, styles.primary, busy && styles.disabled]}
            >
              <Text style={[styles.actionText, { color: "#FFFFFF" }]}>{t("labelPrint")}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy }}
              disabled={busy}
              onPress={() => void outputLabel("pdf")}
              style={[styles.button, { borderColor: theme.border }, busy && styles.disabled]}
            >
              <Text style={[styles.actionText, { color: theme.textPrimary }]}>{t("labelSharePdf")}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "90%" },
  content: { padding: 20, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { flex: 1, fontSize: 20, fontWeight: "800" },
  close: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  preview: {
    backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1,
    borderColor: "#E2E6E4", padding: 12, alignItems: "center",
  },
  locationName: { color: "#0F172A", fontSize: 19, fontWeight: "800", textAlign: "center" },
  code: { color: "#0F172A", fontSize: 18, fontWeight: "700", textAlign: "center" },
  help: { fontSize: 15 },
  button: {
    minHeight: 48, alignItems: "center", justifyContent: "center",
    borderRadius: 12, borderWidth: 1, padding: 12,
  },
  primary: { backgroundColor: "#3B696A", borderColor: "#3B696A" },
  actionText: { fontSize: 16, fontWeight: "700", textAlign: "center" },
  disabled: { opacity: 0.55 },
});

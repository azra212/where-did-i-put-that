import { errorMessage } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
// app/backup-restore.tsx
import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import ScreenHeader from "@/components/ScreenHeader";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { haptics } from "@/lib/haptics";
import {
  exportLocalBackup,
  restoreFromBackupPayload,
  validateBackup,
  type WhereIsItBackupPayload,
} from "@/lib/backupService";

export default function BackupRestoreScreen() {
  const { t, count, alert } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const [jsonInput, setJsonInput] = useState("");
  const [processing, setProcessing] = useState(false);
  const [restoreMode, setRestoreMode] = useState<"replace" | "merge">("replace");

  const handleExport = async () => {
    try {
      setProcessing(true);
      await exportLocalBackup(t);
      alert(t("backupExported"), t("backupExportedMessage"));
    } catch (err) {
      alert(t("exportError"), errorMessage(t, err, "backupGenerationFailed"));
    } finally {
      setProcessing(false);
    }
  };

  const handleRestore = async () => {
    if (!jsonInput.trim()) {
      alert(t("backupInputNeeded"), t("backupInputNeededMessage"));
      return;
    }

    let parsed: any;
    try {
      parsed = JSON.parse(jsonInput.trim());
    } catch {
      alert(t("invalidFormat"), t("invalidJson"));
      return;
    }

    const validation = validateBackup(parsed, t);
    if (!validation.isValid) {
      alert(t("validationFailed"), validation.error || t("backupInvalid"));
      return;
    }

    const modeText =
      restoreMode === "replace"
        ? t("replaceBackupMessage")
        : t("mergeBackupMessage");

    alert(
      t("confirmRestore"),
      t("verifiedBackup", {
        items: count("items", validation.itemCount),
        locations: count("locations", validation.locationCount),
        photos: count("photos", validation.photoCount),
      }) + "\n\n" + modeText,
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("proceedRestore"),
          style: "destructive",
          onPress: async () => {
            try {
              setProcessing(true);
              const result = await restoreFromBackupPayload(
                parsed as WhereIsItBackupPayload,
                restoreMode,
              );
              alert(
                t("restoreComplete"),
                t("restoreSummary", {
                  items: count("items", result.restoredItems),
                  locations: count("locations", result.restoredLocations),
                }),
                [{ text: t("ok"), onPress: () => router.replace("/(tabs)") }],
              );
            } catch (err) {
              alert(t("restoreError"), errorMessage(t, err, "restoreFailed"));
            } finally {
              setProcessing(false);
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenHeader screenName={t("backupRestore")} backButton />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 60 + insets.bottom },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Export Section */}
          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={[styles.iconCircle, { backgroundColor: theme.brandPrimaryMuted }]}>
              <Icon name="download-outline" size={24} color={theme.brandPrimary} />
            </View>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>{t("exportPersonalBackup")}</Text>
            <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
              {t("exportPersonalBackupHint")}
            </Text>

            <TouchableOpacity
              onPress={() => {
                haptics.selection();
                handleExport();
              }}
              disabled={processing}
              style={[styles.actionBtn, { backgroundColor: theme.brandPrimary }]}
            >
              {processing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Icon name="share-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.actionBtnText}>{t("exportShareBackup")}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Restore Section */}
          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={[styles.iconCircle, { backgroundColor: theme.brandPrimaryMuted }]}>
              <Icon name="refresh-outline" size={24} color={theme.brandPrimary} />
            </View>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>{t("restoreArchive")}</Text>
            <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
              {t("restoreArchiveHint")}
            </Text>

            {/* Mode selection: Replace vs Merge */}
            <Text style={[styles.modeLabel, { color: theme.textPrimary }]}>{t("restoreStrategy")}</Text>
            <View style={styles.modeRow}>
              <TouchableOpacity
                onPress={() => {
                  haptics.selection();
                  setRestoreMode("replace");
                }}
                style={[
                  styles.modeButton,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                  restoreMode === "replace" && [styles.modeButtonActive, { backgroundColor: theme.brandPrimary, borderColor: theme.brandPrimary }],
                ]}
              >
                <Text
                  style={[
                    styles.modeButtonText,
                    { color: theme.textSecondary },
                    restoreMode === "replace" && styles.modeButtonTextActive,
                  ]}
                >
                  {t("replaceData")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  haptics.selection();
                  setRestoreMode("merge");
                }}
                style={[
                  styles.modeButton,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                  restoreMode === "merge" && [styles.modeButtonActive, { backgroundColor: theme.brandPrimary, borderColor: theme.brandPrimary }],
                ]}
              >
                <Text
                  style={[
                    styles.modeButtonText,
                    { color: theme.textSecondary },
                    restoreMode === "merge" && styles.modeButtonTextActive,
                  ]}
                >
                  {t("mergeData")}
                </Text>
              </TouchableOpacity>
            </View>

            <TextInput
              accessibilityLabel={t("pasteBackup")}
              value={jsonInput}
              onChangeText={setJsonInput}
              multiline
              placeholder={t("pasteBackup")}
              placeholderTextColor={theme.textMuted}
              style={[
                styles.jsonInput,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                },
              ]}
            />

            <TouchableOpacity
              onPress={() => {
                haptics.mediumImpact();
                handleRestore();
              }}
              disabled={processing || !jsonInput.trim()}
              style={[
                styles.restoreBtn,
                { backgroundColor: theme.brandPrimary },
                (!jsonInput.trim() || processing) && styles.restoreBtnDisabled,
              ]}
            >
              {processing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Icon name="cloud-download-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.restoreBtnText}>{t("verifyRestore")}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F7F5",
  },
  content: {
    padding: 16,
  },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E6E4",
    padding: 18,
    marginBottom: 16,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#EBF3F3",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  cardSubtitle: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 16,
  },
  actionBtn: {
    backgroundColor: "#4F8A8B",
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  actionBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  modeLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 6,
  },
  modeRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  modeButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E6E4",
    backgroundColor: "#F7F7F5",
    alignItems: "center",
  },
  modeButtonActive: {
    backgroundColor: "#4F8A8B",
    borderColor: "#4F8A8B",
  },
  modeButtonText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
  },
  modeButtonTextActive: {
    color: "#FFFFFF",
  },
  jsonInput: {
    backgroundColor: "#F7F7F5",
    borderWidth: 1,
    borderColor: "#E2E6E4",
    borderRadius: 12,
    padding: 12,
    fontSize: 12,
    color: "#0F172A",
    minHeight: 120,
    textAlignVertical: "top",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    marginBottom: 14,
  },
  restoreBtn: {
    backgroundColor: "#0F172A",
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  restoreBtnDisabled: {
    opacity: 0.5,
  },
  restoreBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});

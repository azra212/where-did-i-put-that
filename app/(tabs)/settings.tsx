import LanguageOptions from "@/components/LanguageOptions";
import { errorMessage, languageNames, type MessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
// app/(tabs)/settings.tsx
import { isLocalBeta } from "@/lib/localBeta";
import React, { useState } from "react";
import {
  Modal,
  Pressable,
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

import { useAuth } from "@/lib/authService";
import { useEntitlements } from "@/lib/entitlements";
import { syncEngine } from "@/lib/syncEngine";
import { exportLocalBackup } from "@/lib/backupService";
import {
  createHousehold,
  createInvitation,
  acceptInvitation,
} from "@/lib/householdService";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

export default function SettingsScreen() {
  const { t, locale, alert } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const { user, profile, signInEmail, signUpEmail, signOut, deleteAccount } = useAuth();
  const { tier, isPro, isAdFree, aiQuotaRemaining, aiQuotaLimit, restorePurchases } = useEntitlements();

  // Modals state
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  const [householdModalVisible, setHouseholdModalVisible] = useState(false);
  const [householdName, setHouseholdName] = useState("");
  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [generatedInviteCode, setGeneratedInviteCode] = useState<string | null>(null);
  const [joinModalVisible, setJoinModalVisible] = useState(false);
  const [joinCode, setJoinCode] = useState("");

  const [syncing, setSyncing] = useState(false);
  const [languageModalVisible, setLanguageModalVisible] = useState(false);

  // Authentication submission
  const handleAuthSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      alert(t("required"), t("emailPasswordRequired"));
      return;
    }
    try {
      if (isSignUp) {
        await signUpEmail(email.trim(), password.trim(), displayName.trim());
      } else {
        await signInEmail(email.trim(), password.trim());
      }
      setAuthModalVisible(false);
      setEmail("");
      setPassword("");
      setDisplayName("");
    } catch (err) {
      alert(t("authError"), t(authMessageKey(err, "authFailed")));
    }
  };

  // Cloud sync trigger
  const handleSyncNow = async () => {
    if (!user) {
      alert(t("signInRequired"), t("signInForSync"), [
        { text: t("signIn"), onPress: () => setAuthModalVisible(true) },
        { text: t("cancel"), style: "cancel" },
      ]);
      return;
    }
    try {
      setSyncing(true);
      const res = await syncEngine.sync({
        userId: user.uid,
        scope: "personal",
        householdId: profile?.householdId,
      });
      alert(t("syncFinished"), t("syncSummary", { pushed: res.pushed, pulled: res.pulled }));
    } catch (e) {
      alert(t("syncNotice"), errorMessage(t, e, "syncFailed"));
    } finally {
      setSyncing(false);
    }
  };

  // Local backup export
  const handleExportBackup = async () => {
    try {
      await exportLocalBackup(t);
    } catch (err) {
      alert(t("exportFailedTitle"), errorMessage(t, err, "exportFailed"));
    }
  };

  // Create household
  const handleCreateHousehold = async () => {
    if (!user) {
      alert(t("signInRequired"), t("signInCreateHousehold"));
      return;
    }
    if (!householdName.trim()) return;

    try {
      await createHousehold(householdName.trim(), user.uid, user.email, profile?.displayName || null);
      setHouseholdModalVisible(false);
      setHouseholdName("");
      alert(t("householdCreated"), t("householdCreatedMessage", { name: householdName.trim() }));
    } catch (err) {
      alert(t("error"), errorMessage(t, err, "createHouseholdFailed"));
    }
  };

  // Generate invitation code
  const handleGenerateInvite = async () => {
    if (!user || !profile?.householdId) {
      alert(t("error"), t("noHouseholdMembership"));
      return;
    }

    try {
      const invite = await createInvitation(
        {
          id: profile.householdId,
          name: "Shared Household",
          ownerId: user.uid,
          members: [],
          subscriptionOwnerId: user.uid,
          isProActive: true,
          createdAt: "",
          updatedAt: "",
        },
        user.uid,
      );
      setGeneratedInviteCode(invite.code);
      setInviteModalVisible(true);
    } catch (err) {
      alert(t("inviteNotice"), errorMessage(t, err, "inviteFailed"));
    }
  };

  // Join household
  const handleJoinHousehold = async () => {
    if (!user) {
      alert(t("signInRequired"), t("signInJoinHousehold"));
      return;
    }
    if (!joinCode.trim()) return;

    try {
      await acceptInvitation(joinCode.trim(), user.uid, user.email, profile?.displayName || null);
      setJoinModalVisible(false);
      setJoinCode("");
      alert(t("welcome"), t("joinedHousehold"));
    } catch (err) {
      alert(t("joinFailed"), errorMessage(t, err, "invalidInvite"));
    }
  };

  // Delete account confirmation
  const confirmDeleteAccount = () => {
    alert(
      t("deleteAccountQuestion"),
      t("deleteAccountMessage"),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("deleteAccount"),
          style: "destructive",
          onPress: async () => {
            try {
              await deleteAccount();
              alert(t("accountDeleted"), t("accountDeletedMessage"));
            } catch (e) {
              alert(t("notice"), t(authMessageKey(e, "deleteAccountFailed")));
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.card,
            borderBottomColor: theme.border,
            paddingTop: Math.max(insets.top, 16),
          },
        ]}
      >
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>{t("settings")}</Text>
        <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>
          {isLocalBeta ? t("localInventory") : t("settingsSummary")}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 110 + insets.bottom },
        ]}
      >
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${t("language")}, ${languageNames[locale]}`}
            onPress={() => setLanguageModalVisible(true)}
            style={styles.rowActionable}
          >
            <View style={styles.rowIcon}>
              <Icon name="language-outline" size={20} color={theme.brandPrimary} />
            </View>
            <View style={styles.rowContent}>
              <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>{t("language")}</Text>
              <Text accessibilityLanguage={locale} style={[styles.rowSubtitle, { color: theme.textSecondary }]}>
                {languageNames[locale]}
              </Text>
            </View>
            <Icon name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

        {isLocalBeta ? (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.cardBodyText, { color: theme.textSecondary }]}>
              {t("localBetaNotice")}
            </Text>
          </View>
        ) : (
          <>
          {/* Entitlement / Membership Card */}
          <View style={[styles.membershipCard, { backgroundColor: theme.card, borderColor: theme.brandPrimary }]}>
            <View style={styles.tierHeader}>
              <View>
                <Text style={[styles.tierLabel, { color: theme.textMuted }]}>{t("currentPlan")}</Text>
                <Text style={[styles.tierTitle, { color: theme.textPrimary }]}>
                  {tier === "pro"
                    ? "Where Is It? Pro"
                    : tier === "ad_free_lifetime"
                    ? t("adFreeLifetime")
                    : t("freeBrand")}
                </Text>
              </View>
              <View
                style={[
                  styles.tierBadge,
                  tier === "pro" && [styles.tierBadgePro, { backgroundColor: theme.brandPrimaryMuted }],
                  tier === "ad_free_lifetime" && styles.tierBadgeAdFree,
                ]}
              >
                <Text style={[styles.tierBadgeText, { color: theme.brandPrimary }]}>
                  {tier === "pro" ? t("planActive") : tier === "ad_free_lifetime" ? t("planPurchased") : t("planStandard")}
                </Text>
              </View>
            </View>

            <Text style={[styles.tierDesc, { color: theme.textSecondary }]}>
              {tier === "pro"
                ? t("proPlanSummary")
                : tier === "ad_free_lifetime"
                ? t("adFreePlanSummary")
                : t("freePlanSummary")}
            </Text>

            {isPro && (
              <View style={styles.quotaRow}>
                <Icon name="sparkles" size={16} color="#4F8A8B" />
                <Text style={styles.quotaText}>
                  {t("aiQuota", { remaining: aiQuotaRemaining, limit: aiQuotaLimit })}
                </Text>
              </View>
            )}

            <View style={styles.planButtonsRow}>
              {tier !== "pro" && (
                <TouchableOpacity
                  onPress={() => router.push("/paywall")}
                  style={styles.upgradeButton}
                >
                  <Icon name="star" size={16} color="#FFFFFF" />
                  <Text style={styles.upgradeButtonText}>
                    {tier === "free" ? t("upgradeToPro") : t("getPro")}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={async () => {
                  await restorePurchases();
                  alert(t("purchasesRestored"), t("purchasesRestoredMessage"));
                }}
                style={styles.restoreButton}
              >
                <Text style={styles.restoreButtonText}>{t("restorePurchases")}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Cloud Synchronization Section */}
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>{t("cloudSyncHeading")}</Text>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.row}>
              <View style={styles.rowIcon}>
                <Icon name="cloud-upload-outline" size={20} color={theme.brandPrimary} />
              </View>
              <View style={styles.rowContent}>
                <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>{t("cloudBackup")}</Text>
                <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]}>
                  {isPro
                    ? user
                      ? t("automaticSync")
                      : t("signInForDeviceSync")
                    : t("proSubscriptionNeeded")}
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleSyncNow}
                disabled={syncing}
                style={[
                  styles.smallButton,
                  { backgroundColor: theme.brandPrimary },
                  !isPro && styles.smallButtonDisabled,
                ]}
              >
                <Text style={styles.smallButtonText}>
                  {syncing ? t("syncing") : t("syncNow")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Shared Household Section */}
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>{t("sharedHouseholdHeading")}</Text>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {profile?.householdId ? (
              <View>
                <View style={styles.row}>
                  <View style={styles.rowIcon}>
                    <Icon name="people-outline" size={20} color={theme.brandPrimary} />
                  </View>
                  <View style={styles.rowContent}>
                    <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>{t("householdInventory")}</Text>
                    <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]}>
                      {t("householdRole", { role: t(profile.householdRole === "owner" ? "householdOwner" : "householdMember") })}
                    </Text>
                  </View>
                  {profile.householdRole === "owner" && (
                    <TouchableOpacity
                      onPress={handleGenerateInvite}
                      style={[styles.smallButton, { backgroundColor: theme.brandPrimary }]}
                    >
                      <Text style={styles.smallButtonText}>{t("invite")}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ) : (
              <View>
                <Text style={[styles.cardBodyText, { color: theme.textSecondary }]}>
                  {t("householdSummary")}
                </Text>
                <View style={styles.actionButtonGroup}>
                  <TouchableOpacity
                    onPress={() => {
                      if (!isPro) {
                        alert(t("proRequired"), t("householdProRequired"), [
                          { text: t("viewPlans"), onPress: () => router.push("/paywall") },
                          { text: t("cancel"), style: "cancel" },
                        ]);
                        return;
                      }
                      setHouseholdModalVisible(true);
                    }}
                    style={[styles.actionButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <Icon name="home-outline" size={16} color={theme.brandPrimary} />
                    <Text style={[styles.actionButtonText, { color: theme.brandPrimary }]}>{t("createHousehold")}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setJoinModalVisible(true)}
                    style={[styles.actionButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <Icon name="enter-outline" size={16} color={theme.brandPrimary} />
                    <Text style={[styles.actionButtonText, { color: theme.brandPrimary }]}>{t("joinWithCode")}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          </>
        )}

        {/* Local Backup & Restore */}
        <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>{t("backupsHeading")}</Text>
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TouchableOpacity onPress={handleExportBackup} style={styles.rowActionable}>
            <View style={styles.rowIcon}>
              <Icon name="download-outline" size={20} color={theme.brandPrimary} />
            </View>
            <View style={styles.rowContent}>
              <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>{t("exportPortableBackup")}</Text>
              <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]}>
                {t("exportPortableBackupHint")}
              </Text>
            </View>
            <Icon name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          <TouchableOpacity
            onPress={() => router.push("/backup-restore")}
            style={styles.rowActionable}
          >
            <View style={styles.rowIcon}>
              <Icon name="refresh-outline" size={20} color={theme.brandPrimary} />
            </View>
            <View style={styles.rowContent}>
              <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>{t("restoreBackup")}</Text>
              <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]}>
                {t("restoreBackupHint")}
              </Text>
            </View>
            <Icon name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

        {!isLocalBeta && (
          <>
          {/* Account Profile & Security */}
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>{t("accountHeading")}</Text>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {user ? (
              <View>
                <View style={styles.row}>
                  <View style={styles.rowIcon}>
                    <Icon name="person-circle-outline" size={24} color={theme.brandPrimary} />
                  </View>
                  <View style={styles.rowContent}>
                    <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>{user.email || t("authenticatedUser")}</Text>
                    <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]}>UID: {user.uid.slice(0, 12)}…</Text>
                  </View>
                  <TouchableOpacity onPress={signOut} style={[styles.smallButtonOutline, { borderColor: theme.border }]}>
                    <Text style={[styles.smallButtonOutlineText, { color: theme.textSecondary }]}>{t("signOut")}</Text>
                  </TouchableOpacity>
                </View>

                <View style={[styles.divider, { backgroundColor: theme.border }]} />

                <TouchableOpacity
                  onPress={confirmDeleteAccount}
                  style={styles.dangerRow}
                >
                  <Icon name="trash-outline" size={18} color={theme.danger} />
                  <Text style={[styles.dangerText, { color: theme.danger }]}>{t("deleteCloudAccount")}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <Text style={[styles.cardBodyText, { color: theme.textSecondary }]}>
                  {t("signedOutHint")}
                </Text>
                <TouchableOpacity
                  onPress={() => setAuthModalVisible(true)}
                  style={[styles.signInButton, { backgroundColor: theme.brandPrimary }]}
                >
                  <Icon name="log-in-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.signInButtonText}>{t("signInOrCreate")}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          </>
        )}

        {/* App Info & Legal */}
        <View style={styles.footer}>
          <Text style={styles.footerBrand}>Where Is It? v1.0.0</Text>
          <Text style={styles.footerTagline}>{t("tagline")}</Text>
          <Text style={styles.footerDisclaimers}>
            {t("privacyNote")}
          </Text>
        </View>
      </ScrollView>

      <Modal
        visible={languageModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLanguageModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <Text accessibilityRole="header" style={[styles.modalTitle, { color: theme.textPrimary }]}>
                {t("language")}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("close")}
                onPress={() => setLanguageModalVisible(false)}
              >
                <Icon name="close" size={24} color={theme.textMuted} />
              </Pressable>
            </View>
            <LanguageOptions selected={locale} theme={theme} onSelected={() => setLanguageModalVisible(false)} />
          </View>
        </View>
      </Modal>

      {/* Auth Modal */}
      <Modal
        visible={authModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAuthModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isSignUp ? t("createAccount") : t("signIn")}
              </Text>
              <Pressable onPress={() => setAuthModalVisible(false)} accessibilityRole="button" accessibilityLabel={t("close")}>
                <Icon name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            {isSignUp && (
              <>
                <Text style={styles.inputLabel}>{t("optionalName")}</Text>
                <TextInput
                  accessibilityLabel={t("optionalName")}
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder={t("yourName")}
                  placeholderTextColor="#94A3B8"
                  style={styles.modalInput}
                />
              </>
            )}

            <Text style={styles.inputLabel}>{t("emailAddress")}</Text>
            <TextInput
              accessibilityLabel={t("emailAddress")}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="you@example.com"
              placeholderTextColor="#94A3B8"
              style={styles.modalInput}
            />

            <Text style={styles.inputLabel}>{t("password")}</Text>
            <TextInput
              accessibilityLabel={t("password")}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor="#94A3B8"
              style={styles.modalInput}
            />

            <TouchableOpacity onPress={handleAuthSubmit} style={styles.submitModalButton}>
              <Text style={styles.submitModalButtonText}>
                {isSignUp ? t("signUp") : t("signIn")}
              </Text>
            </TouchableOpacity>

            <Pressable
              onPress={() => setIsSignUp((prev) => !prev)}
              style={styles.switchAuthType}
            >
              <Text style={styles.switchAuthText}>
                {isSignUp
                  ? t("alreadyHaveAccount")
                  : t("needAccount")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Household Creation Modal */}
      <Modal
        visible={householdModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setHouseholdModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("createSharedHousehold")}</Text>
              <Pressable onPress={() => setHouseholdModalVisible(false)} accessibilityRole="button" accessibilityLabel={t("close")}>
                <Icon name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>{t("householdName")}</Text>
            <TextInput
              accessibilityLabel={t("householdName")}
              value={householdName}
              onChangeText={setHouseholdName}
              placeholder={t("householdExample")}
              placeholderTextColor="#94A3B8"
              style={styles.modalInput}
            />

            <TouchableOpacity
              onPress={handleCreateHousehold}
              disabled={!householdName.trim()}
              style={[
                styles.submitModalButton,
                !householdName.trim() && styles.smallButtonDisabled,
              ]}
            >
              <Text style={styles.submitModalButtonText}>{t("createHousehold")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Generated Invite Code Modal */}
      <Modal
        visible={inviteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setInviteModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { alignItems: "center" }]}>
            <Icon name="mail-outline" size={44} color="#4F8A8B" />
            <Text style={styles.modalTitle}>{t("householdInviteCode")}</Text>
            <Text style={styles.inviteExplain}>
              {t("householdInviteHint")}
            </Text>

            <View style={styles.codeContainer}>
              <Text style={styles.codeText}>{generatedInviteCode}</Text>
            </View>

            <TouchableOpacity
              onPress={() => setInviteModalVisible(false)}
              style={[styles.submitModalButton, { width: "100%", marginTop: 16 }]}
            >
              <Text style={styles.submitModalButtonText}>{t("done")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Join Household Modal */}
      <Modal
        visible={joinModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setJoinModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t("joinSharedHousehold")}</Text>
              <Pressable onPress={() => setJoinModalVisible(false)} accessibilityRole="button" accessibilityLabel={t("close")}>
                <Icon name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>{t("inviteCodeLabel")}</Text>
            <TextInput
              accessibilityLabel={t("inviteCodeLabel")}
              value={joinCode}
              onChangeText={setJoinCode}
              autoCapitalize="characters"
              maxLength={6}
              placeholder="ABC123"
              placeholderTextColor="#94A3B8"
              style={[styles.modalInput, { fontSize: 20, textAlign: "center", letterSpacing: 4 }]}
            />

            <TouchableOpacity
              onPress={handleJoinHousehold}
              disabled={!joinCode.trim()}
              style={[
                styles.submitModalButton,
                !joinCode.trim() && styles.smallButtonDisabled,
              ]}
            >
              <Text style={styles.submitModalButtonText}>{t("joinHousehold")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const authMessages: Partial<Record<string, MessageKey>> = {
  "auth/invalid-email": "authInvalidEmail",
  "auth/invalid-credential": "authInvalidCredentials",
  "auth/wrong-password": "authInvalidCredentials",
  "auth/user-not-found": "authInvalidCredentials",
  "auth/email-already-in-use": "authEmailInUse",
  "auth/weak-password": "authWeakPassword",
  "auth/network-request-failed": "authNetwork",
  "auth/too-many-requests": "authTooManyRequests",
  "auth/requires-recent-login": "authRecentLogin",
};

function authMessageKey(error: unknown, fallback: MessageKey): MessageKey {
  if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "string") {
    return authMessages[error.code] ?? fallback;
  }
  return fallback;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F7F5",
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E6E4",
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.4,
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  content: {
    padding: 16,
  },
  membershipCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#4F8A8B",
    padding: 16,
    marginBottom: 20,
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  tierHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tierLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 1,
  },
  tierTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
    marginTop: 2,
  },
  tierBadge: {
    backgroundColor: "#F1F3F2",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  tierBadgePro: {
    backgroundColor: "#EBF3F3",
  },
  tierBadgeAdFree: {
    backgroundColor: "#E0E7FF",
  },
  tierBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#4F8A8B",
  },
  tierDesc: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 18,
    marginTop: 8,
  },
  quotaRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EBF3F3",
    padding: 8,
    borderRadius: 8,
    marginTop: 10,
    gap: 6,
  },
  quotaText: {
    fontSize: 12,
    color: "#4F8A8B",
    fontWeight: "600",
    flex: 1,
  },
  planButtonsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  upgradeButton: {
    backgroundColor: "#4F8A8B",
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  upgradeButtonText: {
    flexShrink: 1,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  restoreButton: {
    borderWidth: 1,
    borderColor: "#E2E6E4",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  restoreButtonText: {
    color: "#64748B",
    fontSize: 12,
    fontWeight: "600",
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 6,
    marginLeft: 4,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E6E4",
    padding: 14,
    marginBottom: 16,
  },
  cardBodyText: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 18,
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  rowActionable: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#EBF3F3",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  rowContent: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  rowSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 1,
  },
  smallButton: {
    backgroundColor: "#4F8A8B",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  smallButtonDisabled: {
    opacity: 0.5,
  },
  smallButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  smallButtonOutline: {
    borderWidth: 1,
    borderColor: "#E2E6E4",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  smallButtonOutlineText: {
    color: "#64748B",
    fontSize: 11,
    fontWeight: "600",
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F3F2",
    marginVertical: 10,
  },
  dangerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  dangerText: {
    fontSize: 13,
    color: "#EF4444",
    fontWeight: "600",
  },
  actionButtonGroup: {
    flexDirection: "row",
    gap: 10,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EBF3F3",
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  actionButtonText: {
    flexShrink: 1,
    color: "#4F8A8B",
    fontSize: 13,
    fontWeight: "700",
  },
  signInButton: {
    backgroundColor: "#4F8A8B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6,
  },
  signInButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  footer: {
    alignItems: "center",
    marginTop: 16,
    paddingBottom: 20,
  },
  footerBrand: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  footerTagline: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  footerDisclaimers: {
    fontSize: 11,
    color: "#94A3B8",
    textAlign: "center",
    marginTop: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    width: "100%",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 10,
    marginBottom: 4,
  },
  modalInput: {
    backgroundColor: "#F7F7F5",
    borderWidth: 1,
    borderColor: "#E2E6E4",
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: "#0F172A",
  },
  submitModalButton: {
    backgroundColor: "#4F8A8B",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  submitModalButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  switchAuthType: {
    alignItems: "center",
    paddingVertical: 12,
  },
  switchAuthText: {
    fontSize: 13,
    color: "#4F8A8B",
    fontWeight: "600",
  },
  inviteExplain: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },
  codeContainer: {
    backgroundColor: "#F1F3F2",
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 14,
    marginVertical: 16,
  },
  codeText: {
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: 6,
    color: "#4F8A8B",
  },
});

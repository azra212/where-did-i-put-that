// app/(tabs)/settings.tsx
import { isLocalBeta } from "@/lib/localBeta";
import React, { useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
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

  // Authentication submission
  const handleAuthSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert("Required", "Please enter both email and password.");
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
    } catch (err: any) {
      Alert.alert("Authentication Error", err.message || "Failed to authenticate.");
    }
  };

  // Cloud sync trigger
  const handleSyncNow = async () => {
    if (!user) {
      Alert.alert("Sign In Required", "Sign in with an account to sync your inventory to the cloud.", [
        { text: "Sign In", onPress: () => setAuthModalVisible(true) },
        { text: "Cancel", style: "cancel" },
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
      Alert.alert("Sync Finished", `Uploaded ${res.pushed} records, downloaded ${res.pulled} records.`);
    } catch (e: any) {
      Alert.alert("Sync Notice", e.message || "Sync encountered an issue.");
    } finally {
      setSyncing(false);
    }
  };

  // Local backup export
  const handleExportBackup = async () => {
    try {
      await exportLocalBackup();
    } catch (err: any) {
      Alert.alert("Export Failed", err.message || "Could not export backup.");
    }
  };

  // Create household
  const handleCreateHousehold = async () => {
    if (!user) {
      Alert.alert("Sign In Required", "Please sign in before creating a shared household.");
      return;
    }
    if (!householdName.trim()) return;

    try {
      await createHousehold(householdName.trim(), user.uid, user.email, profile?.displayName || null);
      setHouseholdModalVisible(false);
      setHouseholdName("");
      Alert.alert("Household Created", `Created "${householdName.trim()}". You can now invite up to 4 other members.`);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Could not create household.");
    }
  };

  // Generate invitation code
  const handleGenerateInvite = async () => {
    if (!user || !profile?.householdId) {
      Alert.alert("Error", "You are not an active member of any household.");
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
    } catch (err: any) {
      Alert.alert("Invitation Notice", err.message || "Could not generate invitation.");
    }
  };

  // Join household
  const handleJoinHousehold = async () => {
    if (!user) {
      Alert.alert("Sign In Required", "Please sign in before joining a shared household.");
      return;
    }
    if (!joinCode.trim()) return;

    try {
      await acceptInvitation(joinCode.trim(), user.uid, user.email, profile?.displayName || null);
      setJoinModalVisible(false);
      setJoinCode("");
      Alert.alert("Welcome!", "You have joined the shared household inventory.");
    } catch (err: any) {
      Alert.alert("Join Failed", err.message || "Invalid or expired invitation code.");
    }
  };

  // Delete account confirmation
  const confirmDeleteAccount = () => {
    Alert.alert(
      "Delete Account?",
      "This will permanently delete your user account and personal cloud data. Local SQLite items on this device will be kept.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Account",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteAccount();
              Alert.alert("Account Deleted", "Your account has been deleted.");
            } catch (e: any) {
              Alert.alert("Notice", e.message || "Failed to delete account.");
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
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Settings</Text>
        <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>
          {isLocalBeta ? "Local inventory and backups" : "Monetization, cloud sync, households & backups"}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 110 + insets.bottom },
        ]}
      >
        {isLocalBeta ? (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.cardBodyText, { color: theme.textSecondary }]}>
              Local beta. Inventory stays on this device. Accounts, cloud sync, Household sharing, and AI are unavailable in this build.
            </Text>
          </View>
        ) : (
          <>
          {/* Entitlement / Membership Card */}
          <View style={[styles.membershipCard, { backgroundColor: theme.card, borderColor: theme.brandPrimary }]}>
            <View style={styles.tierHeader}>
              <View>
                <Text style={[styles.tierLabel, { color: theme.textMuted }]}>CURRENT PLAN</Text>
                <Text style={[styles.tierTitle, { color: theme.textPrimary }]}>
                  {tier === "pro"
                    ? "Where Is It? Pro"
                    : tier === "ad_free_lifetime"
                    ? "Ad-Free Lifetime"
                    : "Where Is It? Free"}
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
                  {tier === "pro" ? "ACTIVE" : tier === "ad_free_lifetime" ? "PURCHASED" : "STANDARD"}
                </Text>
              </View>
            </View>

            <Text style={[styles.tierDesc, { color: theme.textSecondary }]}>
              {tier === "pro"
                ? "All features unlocked: no ads, cloud sync, box QR codes, AI item recognition, shared household (up to 5 members)."
                : tier === "ad_free_lifetime"
                ? "Permanent ad removal active. Upgrade to Pro for cloud sync and QR labels."
                : "Standard local inventory with bottom banner ads. Upgrade to remove ads or unlock Pro."}
            </Text>

            {isPro && (
              <View style={styles.quotaRow}>
                <Icon name="sparkles" size={16} color="#4F8A8B" />
                <Text style={styles.quotaText}>
                  AI Recognition Quota: {aiQuotaRemaining} / {aiQuotaLimit} requests remaining this billing period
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
                    {tier === "free" ? "Upgrade to Pro ($3.99/mo)" : "Get Pro ($3.99/mo)"}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={async () => {
                  await restorePurchases();
                  Alert.alert("Purchases Restored", "Checked store status and restored any existing purchases.");
                }}
                style={styles.restoreButton}
              >
                <Text style={styles.restoreButtonText}>Restore Purchases</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Cloud Synchronization Section */}
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>CLOUD SYNCHRONIZATION</Text>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.row}>
              <View style={styles.rowIcon}>
                <Icon name="cloud-upload-outline" size={20} color={theme.brandPrimary} />
              </View>
              <View style={styles.rowContent}>
                <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>Cloud Inventory Backup</Text>
                <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]}>
                  {isPro
                    ? user
                      ? "Automatic synchronization active"
                      : "Sign in to enable cross-device sync"
                    : "Requires Where Is It? Pro subscription"}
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
                  {syncing ? "Syncing…" : "Sync Now"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Shared Household Section */}
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>SHARED HOUSEHOLD</Text>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {profile?.householdId ? (
              <View>
                <View style={styles.row}>
                  <View style={styles.rowIcon}>
                    <Icon name="people-outline" size={20} color={theme.brandPrimary} />
                  </View>
                  <View style={styles.rowContent}>
                    <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>Household Inventory</Text>
                    <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]}>
                      Role: {profile.householdRole === "owner" ? "Owner (Admin)" : "Member"}
                    </Text>
                  </View>
                  {profile.householdRole === "owner" && (
                    <TouchableOpacity
                      onPress={handleGenerateInvite}
                      style={[styles.smallButton, { backgroundColor: theme.brandPrimary }]}
                    >
                      <Text style={styles.smallButtonText}>Invite</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ) : (
              <View>
                <Text style={[styles.cardBodyText, { color: theme.textSecondary }]}>
                  Share your inventory with up to 5 family members or roommates under one Where Is It? Pro subscription.
                </Text>
                <View style={styles.actionButtonGroup}>
                  <TouchableOpacity
                    onPress={() => {
                      if (!isPro) {
                        Alert.alert("Pro Required", "Household sharing requires an active Where Is It? Pro subscription.", [
                          { text: "View Plans", onPress: () => router.push("/paywall") },
                          { text: "Cancel", style: "cancel" },
                        ]);
                        return;
                      }
                      setHouseholdModalVisible(true);
                    }}
                    style={[styles.actionButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <Icon name="home-outline" size={16} color={theme.brandPrimary} />
                    <Text style={[styles.actionButtonText, { color: theme.brandPrimary }]}>Create Household</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setJoinModalVisible(true)}
                    style={[styles.actionButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <Icon name="enter-outline" size={16} color={theme.brandPrimary} />
                    <Text style={[styles.actionButtonText, { color: theme.brandPrimary }]}>Join with Code</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          </>
        )}

        {/* Local Backup & Restore */}
        <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>BACKUP, EXPORT & RESTORE</Text>
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TouchableOpacity onPress={handleExportBackup} style={styles.rowActionable}>
            <View style={styles.rowIcon}>
              <Icon name="download-outline" size={20} color={theme.brandPrimary} />
            </View>
            <View style={styles.rowContent}>
              <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>Export Portable Backup</Text>
              <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]}>
                Save Personal inventory & photos to a JSON file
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
              <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>Restore from Backup</Text>
              <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]}>
                Import and recover an existing inventory archive
              </Text>
            </View>
            <Icon name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

        {!isLocalBeta && (
          <>
          {/* Account Profile & Security */}
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>ACCOUNT & IDENTITY</Text>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {user ? (
              <View>
                <View style={styles.row}>
                  <View style={styles.rowIcon}>
                    <Icon name="person-circle-outline" size={24} color={theme.brandPrimary} />
                  </View>
                  <View style={styles.rowContent}>
                    <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>{user.email || "Authenticated User"}</Text>
                    <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]}>UID: {user.uid.slice(0, 12)}…</Text>
                  </View>
                  <TouchableOpacity onPress={signOut} style={[styles.smallButtonOutline, { borderColor: theme.border }]}>
                    <Text style={[styles.smallButtonOutlineText, { color: theme.textSecondary }]}>Sign Out</Text>
                  </TouchableOpacity>
                </View>

                <View style={[styles.divider, { backgroundColor: theme.border }]} />

                <TouchableOpacity
                  onPress={confirmDeleteAccount}
                  style={styles.dangerRow}
                >
                  <Icon name="trash-outline" size={18} color={theme.danger} />
                  <Text style={[styles.dangerText, { color: theme.danger }]}>Delete Cloud Account</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <Text style={[styles.cardBodyText, { color: theme.textSecondary }]}>
                  You are currently using Where Is It? offline without an account. Sign in to link cloud sync and shared households.
                </Text>
                <TouchableOpacity
                  onPress={() => setAuthModalVisible(true)}
                  style={[styles.signInButton, { backgroundColor: theme.brandPrimary }]}
                >
                  <Icon name="log-in-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.signInButtonText}>Sign In / Create Account</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          </>
        )}

        {/* App Info & Legal */}
        <View style={styles.footer}>
          <Text style={styles.footerBrand}>Where Is It? v1.0.0</Text>
          <Text style={styles.footerTagline}>Put it away. Find it again.</Text>
          <Text style={styles.footerDisclaimers}>
            Privacy by Design • Photographs and inventory data remain personal.
          </Text>
        </View>
      </ScrollView>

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
                {isSignUp ? "Create Where Is It? Account" : "Sign In"}
              </Text>
              <Pressable onPress={() => setAuthModalVisible(false)}>
                <Icon name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            {isSignUp && (
              <>
                <Text style={styles.inputLabel}>Name (optional)</Text>
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Your Name"
                  placeholderTextColor="#94A3B8"
                  style={styles.modalInput}
                />
              </>
            )}

            <Text style={styles.inputLabel}>Email Address</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="you@example.com"
              placeholderTextColor="#94A3B8"
              style={styles.modalInput}
            />

            <Text style={styles.inputLabel}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor="#94A3B8"
              style={styles.modalInput}
            />

            <TouchableOpacity onPress={handleAuthSubmit} style={styles.submitModalButton}>
              <Text style={styles.submitModalButtonText}>
                {isSignUp ? "Sign Up" : "Sign In"}
              </Text>
            </TouchableOpacity>

            <Pressable
              onPress={() => setIsSignUp((prev) => !prev)}
              style={styles.switchAuthType}
            >
              <Text style={styles.switchAuthText}>
                {isSignUp
                  ? "Already have an account? Sign In"
                  : "Don't have an account? Sign Up"}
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
              <Text style={styles.modalTitle}>Create Shared Household</Text>
              <Pressable onPress={() => setHouseholdModalVisible(false)}>
                <Icon name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Household Name</Text>
            <TextInput
              value={householdName}
              onChangeText={setHouseholdName}
              placeholder="e.g. Miller Family, 42 Elm St"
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
              <Text style={styles.submitModalButtonText}>Create Household</Text>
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
            <Text style={styles.modalTitle}>Household Invite Code</Text>
            <Text style={styles.inviteExplain}>
              Give this code to a household member. Valid for 48 hours.
            </Text>

            <View style={styles.codeContainer}>
              <Text style={styles.codeText}>{generatedInviteCode}</Text>
            </View>

            <TouchableOpacity
              onPress={() => setInviteModalVisible(false)}
              style={[styles.submitModalButton, { width: "100%", marginTop: 16 }]}
            >
              <Text style={styles.submitModalButtonText}>Done</Text>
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
              <Text style={styles.modalTitle}>Join Shared Household</Text>
              <Pressable onPress={() => setJoinModalVisible(false)}>
                <Icon name="close" size={24} color="#64748B" />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>6-Character Invite Code</Text>
            <TextInput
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
              <Text style={styles.submitModalButtonText}>Join Household</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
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

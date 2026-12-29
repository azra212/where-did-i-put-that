// app/paywall.tsx
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons as Icon } from "@expo/vector-icons";
import { Redirect, useRouter } from "expo-router";
import { isLocalBeta } from "@/lib/localBeta";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { haptics } from "@/lib/haptics";

import { useEntitlements } from "@/lib/entitlements";

export default function PaywallScreen() {
  return isLocalBeta ? <Redirect href="/(tabs)" /> : <Paywall />;
}

function Paywall() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const theme = isDark ? Colors.dark : Colors.light;

  const {
    tier,
    isPro,
    isAdFree,
    purchaseAdFreeLifetime,
    purchaseProMonthly,
    restorePurchases,
  } = useEntitlements();

  const [purchasing, setPurchasing] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<"pro" | "ad_free">("pro");

  const handlePurchase = async () => {
    try {
      setPurchasing(true);
      if (selectedPlan === "pro") {
        const success = await purchaseProMonthly();
        if (success) {
          Alert.alert("Welcome to Where Is It? Pro!", "All premium features have been unlocked for your household.", [
            { text: "Continue", onPress: () => router.back() },
          ]);
        }
      } else {
        const success = await purchaseAdFreeLifetime();
        if (success) {
          Alert.alert("Ads Permanently Removed", "Thank you for supporting Where Is It?! All banner ads are now disabled.", [
            { text: "Continue", onPress: () => router.back() },
          ]);
        }
      }
    } catch (err: any) {
      Alert.alert("Purchase Notice", err.message || "Purchase could not be completed.");
    } finally {
      setPurchasing(false);
    }
  };

  const handleRestore = async () => {
    try {
      setPurchasing(true);
      const success = await restorePurchases();
      if (success) {
        Alert.alert("Restored", "Your purchases and subscription status have been verified.", [
          { text: "OK", onPress: () => router.back() },
        ]);
      } else {
        Alert.alert("Notice", "No existing active purchases found for this account.");
      }
    } catch (e: any) {
      Alert.alert("Notice", e.message || "Failed to restore purchases.");
    } finally {
      setPurchasing(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Top Header */}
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
        <Pressable
          onPress={() => {
            haptics.selection();
            router.back();
          }}
          hitSlop={12}
          style={styles.closeBtn}
        >
          <Icon name="close" size={24} color={theme.textPrimary} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Upgrade Where Is It?</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 120 + insets.bottom },
        ]}
      >
        {/* Banner */}
        <View style={styles.heroBanner}>
          <View style={[styles.heroIconBadge, { backgroundColor: theme.brandPrimaryMuted }]}>
            <Icon name="sparkles" size={28} color={theme.brandPrimary} />
          </View>
          <Text style={[styles.heroTitle, { color: theme.textPrimary }]}>Unlock the Full Power of Where Is It?</Text>
          <Text style={[styles.heroSubtitle, { color: theme.textSecondary }]}>
            Never lose track of your physical belongings again.
          </Text>
        </View>

        {/* Plan Cards */}
        <Pressable
          onPress={() => {
            haptics.selection();
            setSelectedPlan("pro");
          }}
          style={[
            styles.planCard,
            { backgroundColor: theme.card, borderColor: theme.border },
            selectedPlan === "pro" && [
              styles.planCardActive,
              {
                borderColor: theme.brandPrimary,
                backgroundColor: isDark ? "#172E30" : "#FAFDFD",
              },
            ],
          ]}
        >
          <View style={styles.planCardTop}>
            <View>
              <View style={[styles.bestValueBadge, { backgroundColor: theme.brandPrimary }]}>
                <Text style={styles.bestValueText}>RECOMMENDED</Text>
              </View>
              <Text style={[styles.planName, { color: theme.textPrimary }]}>Where Is It? Pro</Text>
              <Text style={[styles.planSubname, { color: theme.textSecondary }]}>Auto-renewing subscription</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={[styles.planPrice, { color: theme.textPrimary }]}>$3.99</Text>
              <Text style={[styles.planPeriod, { color: theme.textMuted }]}>per month</Text>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          <View style={styles.featureList}>
            <FeatureItem text="Everything in Free & Ad-Free" bold isDark={isDark} />
            <FeatureItem text="Zero banner advertising" isDark={isDark} />
            <FeatureItem text="QR-coded storage box labels & camera scanning" isDark={isDark} />
            <FeatureItem text="Cloud sync & cross-device inventory access" isDark={isDark} />
            <FeatureItem text="Google Gemini AI item & photo recognition" isDark={isDark} />
            <FeatureItem text="Shared household inventory (up to 5 members)" isDark={isDark} />
            <FeatureItem text="100 AI recognition requests per household / mo" isDark={isDark} />
          </View>
        </Pressable>

        <Pressable
          onPress={() => {
            haptics.selection();
            setSelectedPlan("ad_free");
          }}
          style={[
            styles.planCard,
            { backgroundColor: theme.card, borderColor: theme.border },
            selectedPlan === "ad_free" && [
              styles.planCardActive,
              {
                borderColor: theme.brandPrimary,
                backgroundColor: isDark ? "#172E30" : "#FAFDFD",
              },
            ],
          ]}
        >
          <View style={styles.planCardTop}>
            <View>
              <Text style={[styles.planName, { color: theme.textPrimary }]}>Ad-Free Lifetime</Text>
              <Text style={[styles.planSubname, { color: theme.textSecondary }]}>One-time permanent purchase</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={[styles.planPrice, { color: theme.textPrimary }]}>$1.99</Text>
              <Text style={[styles.planPeriod, { color: theme.textMuted }]}>one-time</Text>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          <View style={styles.featureList}>
            <FeatureItem text="All local inventory features" isDark={isDark} />
            <FeatureItem text="Permanent bottom banner ad removal" bold isDark={isDark} />
            <FeatureItem text="Restorable across device reinstalls" isDark={isDark} />
          </View>
        </Pressable>

        {/* Feature Comparison Matrix */}
        <Text style={[styles.comparisonHeader, { color: theme.textSecondary }]}>FEATURE COMPARISON</Text>
        <View style={[styles.matrixTable, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={[styles.matrixRowHeader, { borderBottomColor: theme.border }]}>
            <Text style={[styles.matrixCol, { flex: 2, color: theme.textPrimary }]}>Feature</Text>
            <Text style={[styles.matrixCol, styles.matrixColCenter, { color: theme.textSecondary }]}>Free</Text>
            <Text style={[styles.matrixCol, styles.matrixColCenter, { color: theme.textSecondary }]}>Ad-Free</Text>
            <Text style={[styles.matrixCol, styles.matrixColCenter, { color: theme.brandPrimary }]}>Pro</Text>
          </View>

          <MatrixRow title="Unlimited Local Items" free adFree pro isDark={isDark} />
          <MatrixRow title="Hierarchical Locations" free adFree pro isDark={isDark} />
          <MatrixRow title="Local Backup & Restore" free adFree pro isDark={isDark} />
          <MatrixRow title="No Advertising" free={false} adFree pro isDark={isDark} />
          <MatrixRow title="Printable QR Labels & Scan" free={false} adFree={false} pro isDark={isDark} />
          <MatrixRow title="Cloud Sync & Multi-device" free={false} adFree={false} pro isDark={isDark} />
          <MatrixRow title="Gemini AI Recognition" free={false} adFree={false} pro isDark={isDark} />
          <MatrixRow title="Shared Household (5 members)" free={false} adFree={false} pro isDark={isDark} />
        </View>

        {/* Disclosures & Terms */}
        <Text style={[styles.disclaimerText, { color: theme.textMuted }]}>
          Subscription automatically renews at $3.99/month unless canceled at least 24 hours prior to the end of the current billing cycle. Manage or cancel anytime in Google Play Store / App Store account settings. One Pro subscription covers one shared household with up to 5 members total.
        </Text>

        <TouchableOpacity onPress={handleRestore} style={styles.restoreLink}>
          <Text style={[styles.restoreLinkText, { color: theme.brandPrimary }]}>Restore Purchases</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Sticky Bottom CTA */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => {
            haptics.mediumImpact();
            handlePurchase();
          }}
          disabled={purchasing}
          style={[styles.ctaButton, { backgroundColor: theme.brandPrimary }]}
        >
          {purchasing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaButtonText}>
              {selectedPlan === "pro"
                ? "Start Pro Subscription — $3.99/mo"
                : "Remove Ads Permanently — $1.99"}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

function FeatureItem({ text, bold, isDark }: { text: string; bold?: boolean; isDark?: boolean }) {
  return (
    <View style={styles.featureItemRow}>
      <Icon name="checkmark-circle" size={16} color={isDark ? "#5FA1A2" : "#4F8A8B"} />
      <Text
        style={[
          styles.featureItemText,
          { color: isDark ? "#CBD5E1" : "#475569" },
          bold && { fontWeight: "700", color: isDark ? "#F8FAFC" : "#0F172A" },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

function MatrixRow({
  title,
  free,
  adFree,
  pro,
  isDark,
}: {
  title: string;
  free: boolean;
  adFree: boolean;
  pro: boolean;
  isDark?: boolean;
}) {
  return (
    <View style={[styles.matrixRow, { borderBottomColor: isDark ? "#24282B" : "#F1F3F2" }]}>
      <Text style={[styles.matrixCol, { flex: 2, color: isDark ? "#F8FAFC" : "#0F172A" }]}>{title}</Text>
      <View style={[styles.matrixColCell, styles.matrixColCenter]}>
        <Icon
          name={free ? "checkmark" : "close"}
          size={16}
          color={free ? (isDark ? "#34D399" : "#10B981") : isDark ? "#4B5563" : "#CBD5E1"}
        />
      </View>
      <View style={[styles.matrixColCell, styles.matrixColCenter]}>
        <Icon
          name={adFree ? "checkmark" : "close"}
          size={16}
          color={adFree ? (isDark ? "#34D399" : "#10B981") : isDark ? "#4B5563" : "#CBD5E1"}
        />
      </View>
      <View style={[styles.matrixColCell, styles.matrixColCenter]}>
        <Icon
          name={pro ? "checkmark" : "close"}
          size={16}
          color={pro ? (isDark ? "#5FA1A2" : "#4F8A8B") : isDark ? "#4B5563" : "#CBD5E1"}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F7F5",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E6E4",
  },
  closeBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#0F172A",
  },
  content: {
    padding: 16,
  },
  heroBanner: {
    alignItems: "center",
    paddingVertical: 16,
  },
  heroIconBadge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#EBF3F3",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
    letterSpacing: -0.4,
  },
  heroSubtitle: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 4,
  },
  planCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#E2E6E4",
    padding: 16,
    marginBottom: 14,
  },
  planCardActive: {
    borderColor: "#4F8A8B",
    backgroundColor: "#FAFDFD",
  },
  planCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  bestValueBadge: {
    backgroundColor: "#4F8A8B",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: "flex-start",
    marginBottom: 4,
  },
  bestValueText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  planName: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  planSubname: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 1,
  },
  planPrice: {
    fontSize: 24,
    fontWeight: "800",
    color: "#0F172A",
  },
  planPeriod: {
    fontSize: 11,
    color: "#64748B",
  },
  divider: {
    height: 1,
    backgroundColor: "#E2E6E4",
    marginVertical: 12,
  },
  featureList: {
    gap: 8,
  },
  featureItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  featureItemText: {
    fontSize: 13,
    color: "#475569",
    flex: 1,
  },
  comparisonHeader: {
    fontSize: 11,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 1,
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 4,
  },
  matrixTable: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E6E4",
    overflow: "hidden",
    marginBottom: 16,
  },
  matrixRowHeader: {
    flexDirection: "row",
    backgroundColor: "#F1F3F2",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E6E4",
  },
  matrixRow: {
    flexDirection: "row",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F3F2",
    alignItems: "center",
  },
  matrixCol: {
    fontSize: 12,
    color: "#0F172A",
    fontWeight: "600",
  },
  matrixColCell: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  matrixColCenter: {
    flex: 1,
    textAlign: "center",
    alignItems: "center",
    justifyContent: "center",
  },
  disclaimerText: {
    fontSize: 11,
    color: "#94A3B8",
    lineHeight: 16,
    textAlign: "center",
    paddingHorizontal: 8,
    marginTop: 8,
  },
  restoreLink: {
    alignItems: "center",
    paddingVertical: 12,
    marginTop: 6,
  },
  restoreLinkText: {
    fontSize: 13,
    color: "#4F8A8B",
    fontWeight: "700",
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E2E6E4",
  },
  ctaButton: {
    backgroundColor: "#4F8A8B",
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  ctaButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
});

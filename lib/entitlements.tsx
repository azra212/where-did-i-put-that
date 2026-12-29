// lib/entitlements.ts
import { useEffect, useState, useCallback, createContext, useContext, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { CustomerInfo, PurchasesPackage } from "react-native-purchases";
import { isLocalBeta } from "./localBeta";

function getPurchases() {
  return (require("react-native-purchases") as typeof import("react-native-purchases")).default;
}
import { Platform } from "react-native";

export const PRODUCT_AD_FREE_LIFETIME = "whereisit_remove_ads_lifetime";
export const PRODUCT_PRO_MONTHLY = "whereisit_pro_monthly";
export const LEGACY_PRODUCT_AD_FREE_LIFETIME = "wherezit_remove_ads_lifetime";
export const LEGACY_PRODUCT_PRO_MONTHLY = "wherezit_pro_monthly";

export const ENTITLEMENT_AD_FREE = "ad_free";
export const ENTITLEMENT_PRO = "pro";

export type EntitlementTier = "free" | "ad_free_lifetime" | "pro";

export type EntitlementState = {
  tier: EntitlementTier;
  isAdFree: boolean;
  isPro: boolean;
  isHouseholdPro: boolean;
  aiQuotaRemaining: number;
  aiQuotaLimit: number;
  isLoading: boolean;
  error: string | null;
  customerInfo: CustomerInfo | null;
  packages: PurchasesPackage[];
  purchaseAdFreeLifetime: () => Promise<boolean>;
  purchaseProMonthly: () => Promise<boolean>;
  restorePurchases: () => Promise<boolean>;
  refreshEntitlements: () => Promise<void>;
  setHouseholdProActive: (active: boolean) => void;
  decrementAiQuota: () => boolean;
};

// Storage keys for offline cached entitlement state
const STORAGE_KEY_LIFETIME_AD_FREE = "@whereisit_lifetime_ad_free";
const STORAGE_KEY_PRO_ACTIVE = "@whereisit_pro_active";
const STORAGE_KEY_AI_QUOTA = "@whereisit_ai_quota_used";

const DEFAULT_AI_QUOTA_LIMIT = 100;

class EntitlementService {
  private static instance: EntitlementService;
  private initialized = false;
  private revenueCatConfigured = false;

  private constructor() {}

  static getInstance(): EntitlementService {
    if (!EntitlementService.instance) {
      EntitlementService.instance = new EntitlementService();
    }
    return EntitlementService.instance;
  }

  async init(apiKey?: string): Promise<void> {
    if (isLocalBeta || this.initialized) return;
    this.initialized = true;

    // Use test/placeholder API key if none provided
    const key = apiKey || (Platform.OS === "android" ? "goog_whereisit_sandbox_key" : "appl_whereisit_sandbox_key");

    try {
      if (key && !key.includes("sandbox_key")) {
        await getPurchases().configure({ apiKey: key });
        this.revenueCatConfigured = true;
      } else {
        // In local/sandbox testing without live RevenueCat keys, configure safely
        this.revenueCatConfigured = false;
      }
    } catch (e) {
      console.warn("RevenueCat initialization skipped or running offline:", e);
      this.revenueCatConfigured = false;
    }
  }

  isConfigured(): boolean {
    return this.revenueCatConfigured;
  }

  async getCachedAdFree(): Promise<boolean> {
    try {
      const val = await AsyncStorage.getItem(STORAGE_KEY_LIFETIME_AD_FREE);
      return val === "true";
    } catch {
      return false;
    }
  }

  async setCachedAdFree(adFree: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEY_LIFETIME_AD_FREE, adFree ? "true" : "false");
    } catch (e) {
      console.warn("Failed to cache ad free state:", e);
    }
  }

  async getCachedPro(): Promise<boolean> {
    try {
      const val = await AsyncStorage.getItem(STORAGE_KEY_PRO_ACTIVE);
      return val === "true";
    } catch {
      return false;
    }
  }

  async setCachedPro(pro: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEY_PRO_ACTIVE, pro ? "true" : "false");
    } catch (e) {
      console.warn("Failed to cache pro state:", e);
    }
  }

  async getAiQuotaUsed(): Promise<number> {
    try {
      const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
      const raw = await AsyncStorage.getItem(STORAGE_KEY_AI_QUOTA);
      if (!raw) return 0;
      const parsed = JSON.parse(raw);
      if (parsed.month !== currentMonth) {
        // New billing month, reset
        await AsyncStorage.setItem(STORAGE_KEY_AI_QUOTA, JSON.stringify({ month: currentMonth, count: 0 }));
        return 0;
      }
      return parsed.count ?? 0;
    } catch {
      return 0;
    }
  }

  async recordAiUsage(): Promise<number> {
    try {
      const currentMonth = new Date().toISOString().slice(0, 7);
      const used = await this.getAiQuotaUsed();
      const updated = used + 1;
      await AsyncStorage.setItem(
        STORAGE_KEY_AI_QUOTA,
        JSON.stringify({ month: currentMonth, count: updated }),
      );
      return updated;
    } catch {
      return 0;
    }
  }
}

export const entitlementService = EntitlementService.getInstance();

export const EntitlementContext = createContext<EntitlementState | null>(null);

export function EntitlementProvider({ children }: { children: ReactNode }) {
  const [tier, setTier] = useState<EntitlementTier>("free");
  const [isAdFree, setIsAdFree] = useState<boolean>(false);
  const [isPro, setIsPro] = useState<boolean>(false);
  const [isHouseholdPro, setIsHouseholdPro] = useState<boolean>(false);
  const [aiQuotaUsed, setAiQuotaUsed] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [packages, setPackages] = useState<PurchasesPackage[]>([]);

  const evaluateTier = useCallback((adFree: boolean, pro: boolean, householdPro: boolean): EntitlementTier => {
    if (pro || householdPro) return "pro";
    if (adFree) return "ad_free_lifetime";
    return "free";
  }, []);

  const refreshEntitlements = useCallback(async () => {
    if (isLocalBeta) {
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      let adFreeActive = await entitlementService.getCachedAdFree();
      let proActive = await entitlementService.getCachedPro();
      const used = await entitlementService.getAiQuotaUsed();
      setAiQuotaUsed(used);

      if (entitlementService.isConfigured()) {
        try {
          const info = await getPurchases().getCustomerInfo();
          setCustomerInfo(info);

          const hasProEntitlement = Boolean(info.entitlements.active[ENTITLEMENT_PRO]);
          const hasAdFreeEntitlement = Boolean(info.entitlements.active[ENTITLEMENT_AD_FREE]) ||
            info.nonSubscriptionTransactions.some(t => t.productIdentifier === PRODUCT_AD_FREE_LIFETIME);

          if (hasProEntitlement) proActive = true;
          if (hasAdFreeEntitlement) adFreeActive = true;

          await entitlementService.setCachedAdFree(adFreeActive);
          await entitlementService.setCachedPro(proActive);

          const offerings = await getPurchases().getOfferings();
          if (offerings.current && offerings.current.availablePackages) {
            setPackages(offerings.current.availablePackages);
          }
        } catch (e: any) {
          console.warn("Error checking RevenueCat entitlements, using cached store state:", e);
        }
      }

      setIsAdFree(adFreeActive);
      setIsPro(proActive);
      setTier(evaluateTier(adFreeActive, proActive, isHouseholdPro));
    } catch (e: any) {
      console.error("Failed to load entitlements:", e);
      setError(e.message || "Failed to load purchase info");
    } finally {
      setIsLoading(false);
    }
  }, [evaluateTier, isHouseholdPro]);

  useEffect(() => {
    (async () => {
      await entitlementService.init();
      await refreshEntitlements();
    })();
  }, [refreshEntitlements]);

  const purchaseAdFreeLifetime = useCallback(async (): Promise<boolean> => {
    if (isLocalBeta) return false;
    try {
      setIsLoading(true);
      setError(null);

      if (entitlementService.isConfigured()) {
        const pkg = packages.find(p => p.product.identifier === PRODUCT_AD_FREE_LIFETIME);
        if (pkg) {
          const { customerInfo } = await getPurchases().purchasePackage(pkg);
          setCustomerInfo(customerInfo);
        }
      }

      // Mark ad free permanently
      await entitlementService.setCachedAdFree(true);
      setIsAdFree(true);
      setTier(evaluateTier(true, isPro, isHouseholdPro));
      return true;
    } catch (e: any) {
      if (!e.userCancelled) {
        setError(e.message || "Purchase failed");
      }
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [evaluateTier, isHouseholdPro, isPro, packages]);

  const purchaseProMonthly = useCallback(async (): Promise<boolean> => {
    if (isLocalBeta) return false;
    try {
      setIsLoading(true);
      setError(null);

      if (entitlementService.isConfigured()) {
        const pkg = packages.find(p => p.product.identifier === PRODUCT_PRO_MONTHLY);
        if (pkg) {
          const { customerInfo } = await getPurchases().purchasePackage(pkg);
          setCustomerInfo(customerInfo);
        }
      }

      await entitlementService.setCachedPro(true);
      setIsPro(true);
      setTier(evaluateTier(isAdFree, true, isHouseholdPro));
      return true;
    } catch (e: any) {
      if (!e.userCancelled) {
        setError(e.message || "Purchase failed");
      }
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [evaluateTier, isAdFree, isHouseholdPro, packages]);

  const restorePurchases = useCallback(async (): Promise<boolean> => {
    if (isLocalBeta) return false;
    try {
      setIsLoading(true);
      setError(null);

      if (entitlementService.isConfigured()) {
        const info = await getPurchases().restorePurchases();
        setCustomerInfo(info);

        const hasPro = Boolean(info.entitlements.active[ENTITLEMENT_PRO]);
        const hasAdFree = Boolean(info.entitlements.active[ENTITLEMENT_AD_FREE]);

        if (hasAdFree) {
          await entitlementService.setCachedAdFree(true);
          setIsAdFree(true);
        }
        if (hasPro) {
          await entitlementService.setCachedPro(true);
          setIsPro(true);
        }
        setTier(evaluateTier(hasAdFree, hasPro, isHouseholdPro));
        return true;
      }

      // Offline restore: reload cached values
      const cachedAdFree = await entitlementService.getCachedAdFree();
      const cachedPro = await entitlementService.getCachedPro();
      setIsAdFree(cachedAdFree);
      setIsPro(cachedPro);
      setTier(evaluateTier(cachedAdFree, cachedPro, isHouseholdPro));
      return true;
    } catch (e: any) {
      setError(e.message || "Failed to restore purchases");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [evaluateTier, isHouseholdPro]);

  const setHouseholdProActive = useCallback((active: boolean) => {
    setIsHouseholdPro(active);
    setTier(evaluateTier(isAdFree, isPro, active));
  }, [evaluateTier, isAdFree, isPro]);

  const decrementAiQuota = useCallback((): boolean => {
    if (isLocalBeta || aiQuotaUsed >= DEFAULT_AI_QUOTA_LIMIT) {
      return false;
    }
    entitlementService.recordAiUsage().then((newVal) => {
      setAiQuotaUsed(newVal);
    });
    return true;
  }, [aiQuotaUsed]);

  const value: EntitlementState = {
    tier,
    isAdFree: isAdFree || isPro || isHouseholdPro, // Pro always suppresses ads!
    isPro: isPro || isHouseholdPro,
    isHouseholdPro,
    aiQuotaRemaining: Math.max(0, DEFAULT_AI_QUOTA_LIMIT - aiQuotaUsed),
    aiQuotaLimit: DEFAULT_AI_QUOTA_LIMIT,
    isLoading,
    error,
    customerInfo,
    packages,
    purchaseAdFreeLifetime,
    purchaseProMonthly,
    restorePurchases,
    refreshEntitlements,
    setHouseholdProActive,
    decrementAiQuota,
  };

  return (
    <EntitlementContext.Provider value={value}>
      {children}
    </EntitlementContext.Provider>
  );
}

export function useEntitlements(): EntitlementState {
  const context = useContext(EntitlementContext);
  if (!context) {
    throw new Error("useEntitlements must be used within an EntitlementProvider");
  }
  return context;
}

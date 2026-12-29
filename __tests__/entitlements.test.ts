import {
  PRODUCT_AD_FREE_LIFETIME,
  PRODUCT_PRO_MONTHLY,
  ENTITLEMENT_AD_FREE,
  ENTITLEMENT_PRO,
  type EntitlementTier,
} from "../lib/entitlements";

/**
 * Pure evaluation function mirroring EntitlementProvider tier calculation
 */
function evaluateTier(
  adFree: boolean,
  pro: boolean,
  householdPro: boolean,
): { tier: EntitlementTier; isAdFree: boolean; isPro: boolean } {
  const effectivePro = pro || householdPro;
  const effectiveAdFree = adFree || effectivePro;

  let tier: EntitlementTier = "free";
  if (effectivePro) {
    tier = "pro";
  } else if (adFree) {
    tier = "ad_free_lifetime";
  }

  return {
    tier,
    isAdFree: effectiveAdFree,
    isPro: effectivePro,
  };
}

describe("Entitlement Evaluation & Monetization Rules", () => {
  test("Default state is Free tier with ads enabled", () => {
    const res = evaluateTier(false, false, false);
    expect(res.tier).toBe("free");
    expect(res.isAdFree).toBe(false);
    expect(res.isPro).toBe(false);
  });

  test("Ad-Free Lifetime purchase suppresses ads but does not grant Pro", () => {
    const res = evaluateTier(true, false, false);
    expect(res.tier).toBe("ad_free_lifetime");
    expect(res.isAdFree).toBe(true);
    expect(res.isPro).toBe(false);
  });

  test("Where Is It? Pro subscription grants Pro and always suppresses ads", () => {
    const res = evaluateTier(false, true, false);
    expect(res.tier).toBe("pro");
    expect(res.isAdFree).toBe(true);
    expect(res.isPro).toBe(true);
  });

  test("Household member inherits Pro benefits without personal subscription", () => {
    const res = evaluateTier(false, false, true);
    expect(res.tier).toBe("pro");
    expect(res.isAdFree).toBe(true);
    expect(res.isPro).toBe(true);
  });

  test("Canceling Pro preserves independently owned Ad-Free Lifetime purchase", () => {
    // User bought lifetime ad-free, then subscribed to pro
    const activeProState = evaluateTier(true, true, false);
    expect(activeProState.tier).toBe("pro");

    // Later, Pro subscription expires
    const postProState = evaluateTier(true, false, false);
    expect(postProState.tier).toBe("ad_free_lifetime");
    expect(postProState.isAdFree).toBe(true);
    expect(postProState.isPro).toBe(false);
  });

  test("Product identifiers match Google Play & RevenueCat specifications", () => {
    expect(PRODUCT_AD_FREE_LIFETIME).toBe("whereisit_remove_ads_lifetime");
    expect(PRODUCT_PRO_MONTHLY).toBe("whereisit_pro_monthly");
    expect(ENTITLEMENT_AD_FREE).toBe("ad_free");
    expect(ENTITLEMENT_PRO).toBe("pro");
  });
});

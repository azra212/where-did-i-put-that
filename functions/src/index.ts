import * as functions from "firebase-functions/v2";
import { defineSecret } from "firebase-functions/params";
import * as admin from "firebase-admin";

admin.initializeApp();
const db = admin.firestore();

const revenueCatWebhookAuth = defineSecret("REVENUECAT_WEBHOOK_AUTH");
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const AI_QUOTA_LIMIT_PER_MONTH = 100;

const isProProduct = (id: string) => id === "whereisit_pro_monthly" || id === "wherezit_pro_monthly";
const isAdFreeProduct = (id: string) => id === "whereisit_remove_ads_lifetime" || id === "wherezit_remove_ads_lifetime";

/**
 * 1. RevenueCat Webhook Handler
 * Idempotently handles store purchase, renewal, cancellation, and expiration events.
 */
export const revenueCatWebhook = functions.https.onRequest({ secrets: [revenueCatWebhookAuth] }, async (req, res) => {
  const secret = revenueCatWebhookAuth.value();
  if (!secret?.trim()) {
    res.status(503).send("Webhook unavailable");
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || authHeader !== `Bearer ${secret}`) {
    res.status(401).send("Unauthorized webhook");
    return;
  }

  const event = req.body?.event;
  if (!event || !event.id) {
    res.status(400).send("Invalid event payload");
    return;
  }

  const eventId = event.id;
  const eventRef = db.collection("processed_webhook_events").doc(eventId);

  try {
    // Idempotency check: prevent duplicate execution
    const docSnap = await eventRef.get();
    if (docSnap.exists) {
      res.status(200).send("Event already processed");
      return;
    }

    const appUserId = event.app_user_id;
    const type = event.type;
    const productId = event.product_id;

    if (appUserId) {
      const userRef = db.collection("users").doc(appUserId);
      const userDoc = await userRef.get();
      const householdId = userDoc.data()?.householdId;

      let isPro = false;
      let isAdFree = false;

      if (type === "INITIAL_PURCHASE" || type === "RENEWAL" || type === "UNCANCELLATION") {
        if (isProProduct(productId)) {
          isPro = true;
        } else if (isAdFreeProduct(productId)) {
          isAdFree = true;
        }
      } else if (type === "EXPIRATION") {
        isPro = false;
      }

      const updates: Record<string, any> = {
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      if (isProProduct(productId)) {
        updates.isPro = isPro;
      }
      if (isAdFreeProduct(productId)) {
        updates.isAdFree = isAdFree;
      }

      await userRef.set(updates, { merge: true });

      // Update household pro status if user owns a household
      if (householdId && isProProduct(productId)) {
        const householdRef = db.collection("households").doc(householdId);
        const householdSnap = await householdRef.get();
        if (householdSnap.exists && householdSnap.data()?.subscriptionOwnerId === appUserId) {
          await householdRef.update({
            isProActive: isPro,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        }
      }
    }

    // Mark event processed
    await eventRef.set({
      processedAt: admin.firestore.FieldValue.serverTimestamp(),
      type: event.type,
      userId: appUserId,
    });

    res.status(200).send("Webhook successfully processed");
  } catch (err: any) {
    console.error("Webhook processing error:", err);
    res.status(500).send(err.message || "Internal server error");
  }
});

/**
 * 2. Secure Household Invitation Acceptance
 * Validates 48-hour expiration and enforces <= 5 members limit server-side.
 */
export const acceptHouseholdInvite = functions.https.onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new functions.https.HttpsError("unauthenticated", "User must be authenticated");
  }

  const code = (request.data?.code || "").trim().toUpperCase();
  if (!code) {
    throw new functions.https.HttpsError("invalid-argument", "Missing invitation code");
  }

  const inviteRef = db.collection("household_invitations").doc(code);

  return db.runTransaction(async (transaction) => {
    const inviteDoc = await transaction.get(inviteRef);
    if (!inviteDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Invitation code not found");
    }

    const inviteData = inviteDoc.data()!;
    if (inviteData.used) {
      throw new functions.https.HttpsError("failed-precondition", "Invitation already used");
    }

    if (new Date(inviteData.expiresAt).getTime() < Date.now()) {
      throw new functions.https.HttpsError("deadline-exceeded", "Invitation code has expired");
    }

    const householdRef = db.collection("households").doc(inviteData.householdId);
    const householdDoc = await transaction.get(householdRef);
    if (!householdDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Household no longer exists");
    }

    const householdData = householdDoc.data()!;
    const members = householdData.members || [];
    if (members.length >= 5) {
      throw new functions.https.HttpsError("resource-exhausted", "Household has reached maximum of 5 members");
    }

    const userDoc = await transaction.get(db.collection("users").doc(uid));
    const userData = userDoc.data() || {};

    const newMember = {
      uid,
      email: userData.email || request.auth?.token.email || null,
      displayName: userData.displayName || null,
      role: "member",
      joinedAt: new Date().toISOString(),
    };

    transaction.update(householdRef, {
      members: admin.firestore.FieldValue.arrayUnion(newMember),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    transaction.update(inviteRef, {
      used: true,
      usedBy: uid,
    });

    transaction.set(
      db.collection("users").doc(uid),
      {
        householdId: inviteData.householdId,
        householdRole: "member",
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return {
      success: true,
      householdId: inviteData.householdId,
      householdName: inviteData.householdName,
    };
  });
});

/**
 * 3. Secure Gemini Vision Proxy & Server-side Quota Deduction
 * Enforces 100 requests per household per month.
 */
export const recognizeItemVision = functions.https.onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new functions.https.HttpsError("unauthenticated", "User must be signed in");
  }

  const base64Image = request.data?.base64Image;
  const mimeType = request.data?.mimeType || "image/jpeg";
  if (!base64Image) {
    throw new functions.https.HttpsError("invalid-argument", "Missing base64 image data");
  }

  // Check user & entitlement
  const userDoc = await db.collection("users").doc(uid).get();
  const userData = userDoc.data() || {};
  const householdId = userData.householdId;

  // Determine quota scope
  const quotaDocId = householdId || uid;
  const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
  const quotaRef = db.collection("ai_quotas").doc(`${quotaDocId}_${currentMonth}`);

  await db.runTransaction(async (transaction) => {
    const quotaDoc = await transaction.get(quotaRef);
    const count = quotaDoc.exists ? quotaDoc.data()?.count || 0 : 0;

    if (count >= AI_QUOTA_LIMIT_PER_MONTH) {
      throw new functions.https.HttpsError(
        "resource-exhausted",
        `Monthly household AI quota (${AI_QUOTA_LIMIT_PER_MONTH} requests) reached. Manual entry remains unlimited.`,
      );
    }

    transaction.set(
      quotaRef,
      {
        count: count + 1,
        month: currentMonth,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });

  // Call Gemini Vision REST API securely from server
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;
  const prompt = `Analyze this physical item photograph for an inventory app. Return strictly JSON matching: {"suggestedName":"...","suggestedDescription":"...","suggestedCategory":"...","suggestedTags":["..."],"multipleObjectsDetected":false,"needsUserReview":true}`;

  const payload = {
    contents: [
      {
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType, data: base64Image } },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 400,
      responseMimeType: "application/json",
    },
  };

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new functions.https.HttpsError("internal", `Gemini API error: ${errorText}`);
  }

  const result: any = await response.json();
  const rawContent = result?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";

  try {
    return JSON.parse(rawContent.replace(/```json/gi, "").replace(/```/g, "").trim());
  } catch {
    return {
      suggestedName: "Item",
      suggestedDescription: "",
      suggestedCategory: "Miscellaneous",
      suggestedTags: [],
      multipleObjectsDetected: false,
      needsUserReview: true,
    };
  }
});

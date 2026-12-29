// lib/householdService.ts
import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  query,
  where,
  getDocs,
} from "firebase/firestore";
import { randomUUID } from "expo-crypto";
import { firestore, isFirebaseConfigured } from "./firebase";

export const MAX_HOUSEHOLD_MEMBERS = 5;
export const INVITATION_EXPIRY_HOURS = 48;

export type HouseholdMember = {
  uid: string;
  email: string | null;
  displayName: string | null;
  role: "owner" | "member";
  joinedAt: string;
};

export type Household = {
  id: string;
  name: string;
  ownerId: string;
  members: HouseholdMember[];
  subscriptionOwnerId: string;
  isProActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type HouseholdInvitation = {
  code: string;
  householdId: string;
  householdName: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  used: boolean;
  usedBy?: string | null;
};

/**
 * Generate a random 6-character uppercase alphanumeric invite code.
 */
function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Create a new household.
 */
export async function createHousehold(
  name: string,
  ownerUid: string,
  ownerEmail: string | null,
  ownerDisplayName: string | null,
): Promise<Household> {
  const householdId = randomUUID();
  const now = new Date().toISOString();

  const ownerMember: HouseholdMember = {
    uid: ownerUid,
    email: ownerEmail,
    displayName: ownerDisplayName || "Owner",
    role: "owner",
    joinedAt: now,
  };

  const householdData: Household = {
    id: householdId,
    name: name.trim(),
    ownerId: ownerUid,
    members: [ownerMember],
    subscriptionOwnerId: ownerUid,
    isProActive: true,
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseConfigured()) {
    await setDoc(doc(firestore, "households", householdId), {
      ...householdData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Update user's profile with householdId
    await updateDoc(doc(firestore, "users", ownerUid), {
      householdId,
      householdRole: "owner",
    });
  }

  return householdData;
}

/**
 * Create a secure 48-hour expiring invitation code.
 */
export async function createInvitation(
  household: Household,
  creatorUid: string,
): Promise<HouseholdInvitation> {
  if (household.members.length >= MAX_HOUSEHOLD_MEMBERS) {
    throw new Error(`Household is already at the maximum capacity (${MAX_HOUSEHOLD_MEMBERS} members).`);
  }

  const code = generateInviteCode();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITATION_EXPIRY_HOURS * 60 * 60 * 1000).toISOString();

  const invitation: HouseholdInvitation = {
    code,
    householdId: household.id,
    householdName: household.name,
    createdBy: creatorUid,
    createdAt: now.toISOString(),
    expiresAt,
    used: false,
    usedBy: null,
  };

  if (isFirebaseConfigured()) {
    await setDoc(doc(firestore, "household_invitations", code), invitation);
  }

  return invitation;
}

/**
 * Accept an invitation code and join a household.
 */
export async function acceptInvitation(
  code: string,
  userUid: string,
  userEmail: string | null,
  userDisplayName: string | null,
): Promise<Household> {
  const cleanCode = code.trim().toUpperCase();

  if (!isFirebaseConfigured()) {
    throw new Error("Cloud synchronization must be configured to join a shared household.");
  }

  const inviteRef = doc(firestore, "household_invitations", cleanCode);
  const inviteSnap = await getDoc(inviteRef);

  if (!inviteSnap.exists()) {
    throw new Error("Invalid invitation code. Please check with the household owner.");
  }

  const inviteData = inviteSnap.data() as HouseholdInvitation;

  if (inviteData.used) {
    throw new Error("This invitation code has already been used.");
  }

  if (new Date(inviteData.expiresAt).getTime() < Date.now()) {
    throw new Error("This invitation code has expired. Ask the owner for a new invite.");
  }

  // Fetch household
  const householdRef = doc(firestore, "households", inviteData.householdId);
  const householdSnap = await getDoc(householdRef);

  if (!householdSnap.exists()) {
    throw new Error("Household no longer exists.");
  }

  const household = householdSnap.data() as Household;

  if (household.members.length >= MAX_HOUSEHOLD_MEMBERS) {
    throw new Error(`Household has reached the maximum of ${MAX_HOUSEHOLD_MEMBERS} members.`);
  }

  const alreadyMember = household.members.some((m) => m.uid === userUid);
  if (alreadyMember) {
    return household;
  }

  const newMember: HouseholdMember = {
    uid: userUid,
    email: userEmail,
    displayName: userDisplayName || "Member",
    role: "member",
    joinedAt: new Date().toISOString(),
  };

  // Add member atomically
  await updateDoc(householdRef, {
    members: arrayUnion(newMember),
    updatedAt: serverTimestamp(),
  });

  // Mark invitation used
  await updateDoc(inviteRef, {
    used: true,
    usedBy: userUid,
  });

  // Update user profile
  await updateDoc(doc(firestore, "users", userUid), {
    householdId: household.id,
    householdRole: "member",
  });

  household.members.push(newMember);
  return household;
}

/**
 * Remove a member from a household (owner action).
 */
export async function removeHouseholdMember(
  householdId: string,
  memberUid: string,
  callerUid: string,
): Promise<void> {
  if (!isFirebaseConfigured()) return;

  const householdRef = doc(firestore, "households", householdId);
  const snap = await getDoc(householdRef);
  if (!snap.exists()) throw new Error("Household not found");

  const household = snap.data() as Household;
  if (household.ownerId !== callerUid && callerUid !== memberUid) {
    throw new Error("Unauthorized to remove member.");
  }

  if (memberUid === household.ownerId) {
    throw new Error("Household owner cannot be removed. Transfer ownership or delete the household.");
  }

  const updatedMembers = household.members.filter((m) => m.uid !== memberUid);
  await updateDoc(householdRef, {
    members: updatedMembers,
    updatedAt: serverTimestamp(),
  });

  // Clear member's household pointer
  await updateDoc(doc(firestore, "users", memberUid), {
    householdId: null,
    householdRole: null,
  });
}

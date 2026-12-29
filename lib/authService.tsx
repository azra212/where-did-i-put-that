// lib/authService.ts
import React, { createContext, useContext, useEffect, useState, ReactNode } from "react";
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  deleteUser as fbDeleteUser,
  updateProfile,
} from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp, deleteDoc } from "firebase/firestore";
import { auth, firestore, isFirebaseConfigured } from "./firebase";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type UserProfile = {
  uid: string;
  email: string | null;
  displayName: string | null;
  householdId: string | null;
  householdRole: "owner" | "member" | null;
  isPro: boolean;
};

export type AuthContextType = {
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  isConfigured: boolean;
  signInEmail: (email: string, pass: string) => Promise<void>;
  signUpEmail: (email: string, pass: string, name?: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | null>(null);

const STORAGE_KEY_AUTH_CACHE = "@whereisit_auth_profile";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadProfile = async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      await AsyncStorage.removeItem(STORAGE_KEY_AUTH_CACHE);
      return;
    }

    try {
      if (isFirebaseConfigured()) {
        const userRef = doc(firestore, "users", firebaseUser.uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          const data = snap.data();
          const loaded: UserProfile = {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName || data.displayName || "",
            householdId: data.householdId || null,
            householdRole: data.householdRole || null,
            isPro: Boolean(data.isPro),
          };
          setProfile(loaded);
          await AsyncStorage.setItem(STORAGE_KEY_AUTH_CACHE, JSON.stringify(loaded));
          return;
        } else {
          // Initialize user doc
          const newProfile: UserProfile = {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName || "",
            householdId: null,
            householdRole: null,
            isPro: false,
          };
          await setDoc(userRef, {
            email: firebaseUser.email,
            displayName: firebaseUser.displayName || "",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setProfile(newProfile);
          await AsyncStorage.setItem(STORAGE_KEY_AUTH_CACHE, JSON.stringify(newProfile));
          return;
        }
      }

      // Offline / unconfigured fallback
      const fallback: UserProfile = {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName: firebaseUser.displayName || "Where Is It? User",
        householdId: null,
        householdRole: null,
        isPro: false,
      };
      setProfile(fallback);
    } catch (e) {
      console.warn("Could not fetch remote user profile, using cache:", e);
      const cached = await AsyncStorage.getItem(STORAGE_KEY_AUTH_CACHE);
      if (cached) {
        setProfile(JSON.parse(cached));
      }
    }
  };

  useEffect(() => {
    try {
      if (!auth) {
        setIsLoading(false);
        return;
      }
      const unsub = onAuthStateChanged(auth, async (currUser) => {
        setUser(currUser);
        await loadProfile(currUser);
        setIsLoading(false);
      });
      return () => unsub();
    } catch {
      setIsLoading(false);
    }
  }, []);

  const signInEmail = async (email: string, pass: string) => {
    if (!auth) throw new Error("Firebase Auth not initialized");
    const cred = await signInWithEmailAndPassword(auth, email, pass);
    await loadProfile(cred.user);
  };

  const signUpEmail = async (email: string, pass: string, name?: string) => {
    if (!auth) throw new Error("Firebase Auth not initialized");
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    if (name) {
      await updateProfile(cred.user, { displayName: name });
    }
    await loadProfile(cred.user);
  };

  const signOut = async () => {
    if (auth) {
      await fbSignOut(auth);
    }
    setUser(null);
    setProfile(null);
    await AsyncStorage.removeItem(STORAGE_KEY_AUTH_CACHE);
  };

  const deleteAccount = async () => {
    if (user && isFirebaseConfigured()) {
      try {
        await deleteDoc(doc(firestore, "users", user.uid));
        await fbDeleteUser(user);
      } catch (err) {
        console.error("Account deletion error:", err);
        throw err;
      }
    }
    await signOut();
  };

  const refreshProfile = async () => {
    if (user) {
      await loadProfile(user);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isLoading,
        isConfigured: isFirebaseConfigured(),
        signInEmail,
        signUpEmail,
        signOut,
        deleteAccount,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

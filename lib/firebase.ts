// lib/firebase.ts
import { isLocalBeta } from "@/lib/localBeta";
import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { getAuth, Auth } from "firebase/auth";
import { getFirestore, Firestore } from "firebase/firestore";
import { getStorage, FirebaseStorage } from "firebase/storage";
import { getFunctions, Functions } from "firebase/functions";

// Production Firebase Configuration
// Environment variables can override these for local development or CI/CD
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || "AIzaSyD-WHEREISIT-MOCK-DEV-KEY-12345",
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || "where-is-it-prod.firebaseapp.com",
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || "where-is-it-prod",
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || "where-is-it-prod.appspot.com",
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "123456789012",
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || "1:123456789012:android:abcdef1234567890",
};

let app: FirebaseApp;
let auth: Auth;
let firestore: Firestore;
let storage: FirebaseStorage;
let functions: Functions;

export function isFirebaseConfigured(): boolean {
  return (
    !isLocalBeta &&
    Boolean(process.env.EXPO_PUBLIC_FIREBASE_API_KEY) &&
    !process.env.EXPO_PUBLIC_FIREBASE_API_KEY.includes("MOCK")
  );
}

if (!isLocalBeta) {
  try {
    if (getApps().length === 0) {
      app = initializeApp(firebaseConfig);
    } else {
      app = getApp();
    }

    // React Native persistence for Firebase Auth
    auth = getAuth(app);
    firestore = getFirestore(app);
    storage = getStorage(app);
    functions = getFunctions(app);
  } catch (e) {
    console.warn("Firebase initialized in mock/fallback mode:", e);
  }
}

export { app, auth, firestore, storage, functions };

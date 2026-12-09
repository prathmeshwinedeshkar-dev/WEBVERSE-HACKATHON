
/**
 * MEDORA — Single Shared Firebase Configuration
 */

import { initializeApp, getApps, getApp } from "firebase/app";

import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getFunctions } from "firebase/functions";
import { getMessaging, isSupported } from "firebase/messaging";
import { getAnalytics, isSupported as isAnalyticsSupported } from "firebase/analytics";

export const firebaseConfig = {
  apiKey: "AIzaSyAilNjxiYaqsszLirWaG7sWdx0W9XOlptA",
  authDomain: "webverse2026-c1366.firebaseapp.com",
  projectId: "webverse2026-c1366",
  storageBucket: "webverse2026-c1366.firebasestorage.app",
  messagingSenderId: "904362364056",
  appId: "1:904362364056:web:35cf879725d928394f54ed",
  measurementId: "G-TYW3KGMFCF"
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith("YOUR_") &&
    firebaseConfig.projectId
  );
}

let app = null;
let auth = null;
let db = null;
let storage = null;
let functions = null;

if (isFirebaseConfigured()) {
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);

  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
  functions = getFunctions(app);
}

export async function getMessagingSafe() {
  if (!app) return null;

  try {
    if (await isSupported()) {
      return getMessaging(app);
    }
  } catch (error) {
    console.error("Firebase Messaging unavailable:", error);
  }

  return null;
}

export async function getAnalyticsSafe() {
  if (!app) return null;

  try {
    if (await isAnalyticsSupported()) {
      return getAnalytics(app);
    }
  } catch (error) {
    console.error("Firebase Analytics unavailable:", error);
  }

  return null;
}

export { app, auth, db, storage, functions };

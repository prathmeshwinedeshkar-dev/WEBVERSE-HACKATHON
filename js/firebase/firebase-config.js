/**
 * MEDORA — Single Shared Firebase Configuration
 * --------------------------------------------------------------------------
 * Replace the placeholder values below with your Firebase project's web config
 * (Firebase Console -> Project Settings -> Your Apps -> Web App).
 * Never commit production service account credentials or secrets.
 */

import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { getStorage } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js';
import { getFunctions } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js';
import { getMessaging, isSupported } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js';

export const firebaseConfig = {
  apiKey: "AIzaSyAilNjxiYaqsszLirWaG7sWdx0W9XOlptA",
  authDomain: "webverse2026-c1366.firebaseapp.com",
  projectId: "webverse2026-c1366",
  storageBucket: "webverse2026-c1366.firebasestorage.app",
  messagingSenderId: "904362364056",
  appId: "1:904362364056:web:35cf879725d928394f54ed",
  measurementId: "G-TYW3KGMFCF"
};

/**
 * Returns true only when real Firebase credentials have been configured.
 * When false, MEDORA runs in clearly-labeled Demo Preview Mode using local state
 * so every workflow remains testable before Firebase keys are added.
 */
export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith('YOUR_') &&
    firebaseConfig.projectId &&
    !firebaseConfig.projectId.startsWith('YOUR_')
  );
}

let app = null;
let auth = null;
let db = null;
let storage = null;
let functions = null;

if (isFirebaseConfigured()) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
  functions = getFunctions(app);
}

export async function getMessagingSafe() {
  if (!app) return null;
  try {
    const supported = await isSupported();
    return supported ? getMessaging(app) : null;
  } catch {
    return null;
  }
}

export { app, auth, db, storage, functions };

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
  apiKey: 'YOUR_FIREBASE_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.appspot.com',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_FIREBASE_APP_ID',
  // Public Web Push VAPID key (Firebase Console -> Cloud Messaging -> Web Push certificates)
  vapidKey: 'YOUR_WEB_PUSH_VAPID_KEY'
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

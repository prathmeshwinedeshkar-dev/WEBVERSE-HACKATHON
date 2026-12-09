/**
 * MEDORA — Authentication, Role Claims & Route Guard Service
 * Uses Firebase Authentication when configured; provides a clearly-labeled
 * Demo Persona switcher ONLY when Firebase keys are still placeholders.
 */

import { auth, db, functions, isFirebaseConfigured } from '../firebase/firebase-config.js';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  onAuthStateChanged,
  updateProfile
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js';
import { rootPath } from '../utils/dom.js';

const DEMO_USER_KEY = 'medora_demo_current_user_v1';
const activeListeners = new Set();
const authSubscribers = new Set();
let currentUserState = null;
let authInitialized = false;

export const DEMO_PERSONAS = {
  patient: {
    uid: 'demo-patient-1',
    name: 'Meera Deshmukh',
    email: 'meera.patient@medora.demo',
    phone: '+91-9823000101',
    role: 'patient',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    city: 'Pune',
    area: 'Deccan Gymkhana',
    dob: '1992-04-12',
    gender: 'Female'
  },
  doctor: {
    uid: 'doc-gadkari',
    name: 'Dr. Milind Gadkari',
    email: 'milind.gadkari@medora.demo',
    phone: '+91-9823000202',
    role: 'doctor',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    hospitalId: 'hosp-sahyadri',
    hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana',
    specialization: 'Cardiology'
  },
  hospital_admin: {
    uid: 'demo-hosp-admin-a',
    name: 'Dr. Sunita Mehra',
    email: 'sunita.admin@sahyadri.demo',
    role: 'hospital_admin',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    hospitalId: 'hosp-sahyadri',
    hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana'
  },
  hospital_admin_b: {
    uid: 'demo-hosp-admin-b',
    name: 'Dr. Rajesh Patil (Hospital B)',
    email: 'rajesh.admin@ruby.demo',
    role: 'hospital_admin',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    hospitalId: 'hosp-ruby',
    hospitalName: 'Ruby Hall Clinic, Sassoon Road'
  },
  hospital_staff: {
    uid: 'demo-staff-nurse',
    name: 'Rekha Patil',
    email: 'rekha.nurse@medora.demo',
    role: 'hospital_staff',
    staffType: 'nurse',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    hospitalId: 'hosp-sahyadri',
    hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana'
  },
  receptionist: {
    uid: 'demo-staff-reception',
    name: 'Kavita Deshpande',
    email: 'kavita.desk@medora.demo',
    role: 'hospital_staff',
    staffType: 'receptionist',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    hospitalId: 'hosp-sahyadri',
    hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana'
  },
  pharmacy: {
    uid: 'store-noble',
    name: 'Noble 24x7 Medical',
    email: 'care@noblemedical.demo',
    role: 'pharmacy',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    storeId: 'store-noble'
  },
  ambulance_provider: {
    uid: 'amb-1',
    name: 'Pune Lifeline Ambulance',
    email: 'dispatch@lifeline.demo',
    role: 'ambulance_provider',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    providerId: 'amb-1'
  },
  volunteer: {
    uid: 'demo-vol-1',
    name: 'Aman Verma (Volunteer)',
    email: 'aman.vol@medora.demo',
    role: 'volunteer',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    area: 'Shivajinagar'
  },
  blood_donor: {
    uid: 'donor-imran',
    name: 'Imran Khan',
    email: 'imran.donor@medora.demo',
    phone: '+91-9823000505',
    role: 'blood_donor',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    bloodGroup: 'O-',
    area: 'Shivajinagar'
  },
  vet_doctor: {
    uid: 'vet-1',
    name: 'Dr. Kavita Gokhale',
    email: 'kavita.vet@medora.demo',
    role: 'vet_doctor',
    status: 'active',
    emailVerified: true,
    isVerified: true,
    hospitalId: 'vethosp-paws'
  },
  admin: {
    uid: 'demo-admin-1',
    name: 'Platform Admin',
    email: 'admin@medora.demo',
    role: 'admin',
    status: 'active',
    emailVerified: true,
    isVerified: true
  }
};

export function registerListener(unsub) {
  if (typeof unsub === 'function') activeListeners.add(unsub);
  return unsub;
}

export function cleanupListeners() {
  activeListeners.forEach((unsub) => {
    try { unsub(); } catch { /* ignore */ }
  });
  activeListeners.clear();
}

function notifyAuthSubscribers() {
  authSubscribers.forEach((cb) => {
    try { cb(currentUserState); } catch (e) { console.error(e); }
  });
}

export function initAuthObserver() {
  if (authInitialized) return;
  authInitialized = true;

  if (!isFirebaseConfigured()) {
    try {
      const saved = localStorage.getItem(DEMO_USER_KEY);
      currentUserState = saved ? JSON.parse(saved) : null;
    } catch {
      currentUserState = null;
    }
    notifyAuthSubscribers();
    return;
  }

  onAuthStateChanged(auth, async (fbUser) => {
    if (!fbUser) {
      cleanupListeners();
      currentUserState = null;
      notifyAuthSubscribers();
      return;
    }
    try {
      const tokenResult = await fbUser.getIdTokenResult();
      const claims = tokenResult.claims || {};
      const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
      const profile = userSnap.exists() ? userSnap.data() : {};
      currentUserState = {
        uid: fbUser.uid,
        email: fbUser.email,
        name: profile.name || fbUser.displayName || fbUser.email,
        phone: profile.phone || '',
        role: claims.role || profile.role || 'patient',
        status: claims.status || profile.status || 'active',
        isVerified: Boolean(claims.isVerified ?? profile.isVerified ?? fbUser.emailVerified),
        hospitalId: claims.hospitalId || profile.hospitalId || null,
        staffType: claims.staffType || profile.staffType || null,
        emailVerified: fbUser.emailVerified,
        ...profile
      };
    } catch (err) {
      console.error('Failed to hydrate user profile:', err);
      currentUserState = {
        uid: fbUser.uid,
        email: fbUser.email,
        name: fbUser.displayName || fbUser.email,
        role: 'patient',
        status: 'active',
        emailVerified: fbUser.emailVerified
      };
    }
    notifyAuthSubscribers();
  });
}

export function subscribeAuth(callback) {
  initAuthObserver();
  authSubscribers.add(callback);
  callback(currentUserState);
  return () => authSubscribers.delete(callback);
}

export function getCurrentUser() {
  initAuthObserver();
  return currentUserState;
}

export function switchDemoPersona(personaKey) {
  if (isFirebaseConfigured()) return null;
  if (!personaKey) {
    localStorage.removeItem(DEMO_USER_KEY);
    currentUserState = null;
  } else {
    const user = DEMO_PERSONAS[personaKey] ? { ...DEMO_PERSONAS[personaKey] } : null;
    if (user) localStorage.setItem(DEMO_USER_KEY, JSON.stringify(user));
    currentUserState = user;
  }
  notifyAuthSubscribers();
  return currentUserState;
}

export async function loginWithEmail(email, password) {
  if (!isFirebaseConfigured()) {
    const match = Object.values(DEMO_PERSONAS).find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
    const user = match || {
      uid: 'demo-user-' + Date.now(),
      name: email.split('@')[0],
      email: email.trim(),
      role: 'patient',
      status: 'active',
      emailVerified: true,
      isVerified: true
    };
    localStorage.setItem(DEMO_USER_KEY, JSON.stringify(user));
    currentUserState = user;
    notifyAuthSubscribers();
    return user;
  }
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await cred.user.reload();
  return cred.user;
}

export async function registerAccount(payload) {
  const { email, password, name, role = 'patient', ...rest } = payload;
  if (!isFirebaseConfigured()) {
    const isDoctorLike = role === 'doctor' || role === 'vet_doctor';
    const user = {
      uid: (role === 'doctor' ? 'doc-' : 'user-') + Date.now(),
      name,
      email,
      role,
      status: isDoctorLike ? 'pending' : 'active',
      isVerified: !isDoctorLike,
      emailVerified: true,
      ...rest
    };
    localStorage.setItem(DEMO_USER_KEY, JSON.stringify(user));
    currentUserState = user;
    notifyAuthSubscribers();
    return { user, pendingReview: isDoctorLike };
  }

  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: name });
  await sendEmailVerification(cred.user);

  // Store safe self-registration profile; sensitive role/status claims are finalized by Cloud Function
  await setDoc(doc(db, 'users', cred.user.uid), {
    name,
    email: email.trim(),
    requestedRole: role,
    role: role === 'doctor' || role === 'vet_doctor' ? role : 'patient',
    status: role === 'doctor' || role === 'vet_doctor' ? 'pending' : 'active',
    isVerified: false,
    createdAt: serverTimestamp(),
    ...rest
  });

  try {
    const fn = httpsCallable(functions, 'registerUserRole');
    await fn({ requestedRole: role, profile: { name, ...rest } });
  } catch (e) {
    console.warn('registerUserRole callable deferred or unavailable:', e.message);
  }

  return { user: cred.user, pendingReview: role === 'doctor' || role === 'vet_doctor' };
}

export async function logoutUser() {
  cleanupListeners();
  if (!isFirebaseConfigured()) {
    localStorage.removeItem(DEMO_USER_KEY);
    currentUserState = null;
    notifyAuthSubscribers();
    return;
  }
  await signOut(auth);
}

export async function resendVerificationEmail() {
  if (!isFirebaseConfigured()) return true;
  if (auth.currentUser) {
    await sendEmailVerification(auth.currentUser);
  }
  return true;
}

export async function requestPasswordReset(email) {
  if (!isFirebaseConfigured()) return true;
  await sendPasswordResetEmail(auth, email.trim());
  return true;
}

export function getDashboardPathForRole(role) {
  switch (role) {
    case 'doctor': return rootPath('doctor/dashboard.html');
    case 'hospital_admin': return rootPath('hospital/dashboard.html');
    case 'hospital_staff': return rootPath('staff/dashboard.html');
    case 'admin': return rootPath('admin/dashboard.html');
    case 'vet_doctor':
    case 'animal_owner': return rootPath('veterinary/index.html');
    case 'pharmacy':
    case 'ambulance_provider':
    case 'volunteer':
    case 'blood_donor': return rootPath('emergency/index.html');
    default: return rootPath('patient/dashboard.html');
  }
}

/** Route guard for protected dashboards */
export function enforceRouteGuard({ allowedRoles = [], requireEmailVerified = true } = {}) {
  return new Promise((resolve) => {
    const unsub = subscribeAuth((user) => {
      if (!user) {
        const nextUrl = encodeURIComponent(window.location.href);
        window.location.href = `${rootPath('auth/login.html')}?redirect=${nextUrl}`;
        return;
      }
      if (requireEmailVerified && !user.emailVerified && isFirebaseConfigured()) {
        window.location.href = `${rootPath('auth/login.html')}?verify=1`;
        return;
      }
      if (user.status === 'deactivated' || user.status === 'suspended') {
        resolve({ allowed: false, reason: `Your account is currently ${user.status}. Please contact MEDORA support.`, user });
        unsub();
        return;
      }
      if (allowedRoles.length && !allowedRoles.includes(user.role)) {
        resolve({ allowed: false, reason: 'You don\'t have access to this page.', user });
        unsub();
        return;
      }
      resolve({ allowed: true, user });
      unsub();
    });
  });
}

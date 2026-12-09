/**
 * MEDORA — Unified Data, Storage, Cloud Function & Demo-Fallback Service
 * --------------------------------------------------------------------------
 * 1. When Firebase is configured, reads/writes live Firestore, Storage, and
 *    Cloud Functions (`httpsCallable`).
 * 2. When Firebase is still unconfigured (placeholder config) or a public
 *    collection is empty, falls back cleanly to Pune demo data (`isDemo: true`)
 *    stored in localStorage for interactive demonstration, enforcing the exact
 *    same slot locking, hospital isolation, consent checks, and audit trails.
 */

import { db, storage, functions, isFirebaseConfigured } from '../firebase/firebase-config.js';
import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc,
  query, where, orderBy, limit, onSnapshot, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js';
import { createDemoDataset } from '../utils/seed-data.js';
import { getCurrentUser, registerListener } from './auth-service.js';

const DEMO_DB_KEY = 'medora_demo_db_v2';
const realtimeListeners = new Set();
const realtimeChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('medora-realtime-sync') : null;

if (realtimeChannel) {
  realtimeChannel.onmessage = (ev) => {
    realtimeListeners.forEach((cb) => {
      try { cb(ev.data); } catch (e) { console.error(e); }
    });
  };
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key === DEMO_DB_KEY) {
      realtimeListeners.forEach((cb) => {
        try { cb({ topic: 'storage', ts: Date.now() }); } catch (e) { console.error(e); }
      });
    }
  });
}

export function emitRealtimeSync(topic = 'db') {
  const payload = { topic, ts: Date.now() };
  if (realtimeChannel) realtimeChannel.postMessage(payload);
  realtimeListeners.forEach((cb) => {
    try { cb(payload); } catch (e) { console.error(e); }
  });
}

export function subscribeRealtimeSync(callback) {
  realtimeListeners.add(callback);
  return () => realtimeListeners.delete(callback);
}

export function loadDemoDB() {
  try {
    const raw = localStorage.getItem(DEMO_DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!parsed.unavailability) parsed.unavailability = [];
      if (!parsed.blockedSlots) parsed.blockedSlots = {};
      if (!parsed.volunteers) parsed.volunteers = createDemoDataset().volunteers;
      if (!parsed.waitlist) parsed.waitlist = [];
      return parsed;
    }
  } catch { /* ignore */ }
  const seed = {
    ...createDemoDataset(),
    unavailability: [],
    blockedSlots: {},
    waitlist: [],
    patients: {
      'demo-patient-1': {
        records: [
          {
            id: 'rec-1',
            title: 'Annual Lipid Profile & CBC',
            type: 'Lab Report',
            date: '2026-11-18',
            note: 'Fasting blood test at Sahyadri Lab',
            size: 420000,
            contentType: 'application/pdf',
            sharedWith: ['doc-gadkari'],
            isDemo: true
          }
        ],
        prescriptions: [
          {
            id: 'rx-1',
            doctorId: 'doc-gadkari',
            doctorName: 'Dr. Milind Gadkari',
            date: '2026-11-20',
            medicines: 'Telmisartan 40mg (1 tab morning), Vitamin D3 60K (once weekly)',
            advice: 'Low-salt balanced diet and 30 min daily walk.',
            followUp: 'After 4 weeks',
            isDemo: true
          }
        ],
        insurance: [
          {
            id: 'ins-1',
            provider: 'Star Health & Allied Insurance',
            policyNumber: 'SHAI-8829-4410-9123',
            type: 'Family Floater',
            sumInsured: '₹10,00,000',
            holder: 'Meera Deshmukh',
            membersCovered: 'Meera, Rohan, Aarav',
            startDate: '2026-01-10',
            expiryDate: new Date(Date.now() + 18 * 86400000).toISOString().split('T')[0],
            sharedWith: ['hosp-sahyadri'],
            isDemo: true
          }
        ]
      }
    },
    chats: {
      'demo-patient-1_doc-gadkari': [
        {
          id: 'msg-1',
          senderId: 'demo-patient-1',
          senderName: 'Meera Deshmukh',
          text: 'Hello Dr. Gadkari, I uploaded my fasting lipid report for my checkup.',
          createdAt: new Date(Date.now() - 3600000).toISOString(),
          readBy: ['demo-patient-1', 'doc-gadkari']
        },
        {
          id: 'msg-2',
          senderId: 'doc-gadkari',
          senderName: 'Dr. Milind Gadkari',
          text: 'Thank you Meera! I can see it now. Please bring your current BP log.',
          createdAt: new Date(Date.now() - 1800000).toISOString(),
          readBy: ['demo-patient-1', 'doc-gadkari']
        }
      ]
    },
    donorContactRequests: [],
    notifications: [
      {
        id: 'notif-1',
        userId: 'demo-patient-1',
        type: 'appointment_confirmed',
        title: 'Appointment Confirmed',
        body: 'Your visit with Dr. Milind Gadkari at Sahyadri Super Speciality Hospital is confirmed.',
        read: false,
        createdAt: new Date(Date.now() - 3600000).toISOString()
      }
    ],
    reports: [],
    animals: [
      {
        id: 'animal-1',
        ownerId: 'demo-patient-1',
        name: 'Bruno',
        species: 'dog',
        breed: 'Golden Retriever',
        age: '4 years',
        sex: 'Male',
        weight: '29 kg',
        tagId: 'PET-PUN-204',
        vaccinationNotes: 'Rabies & DHPPi up to date (Oct 2026)',
        isDemo: true
      }
    ],
    vetRecords: [
      {
        id: 'vetrec-1',
        animalId: 'animal-1',
        vetName: 'Dr. Vinay Gorhe',
        date: '2026-10-12',
        diagnosis: 'Annual wellness & booster vaccination',
        treatment: 'Rabies booster administered; deworming tablet given',
        isDemo: true
      }
    ],
    vetAppointments: [],
    vetRequests: [],
    users: [
      { uid: 'demo-patient-1', name: 'Meera Deshmukh', email: 'meera.patient@medora.demo', role: 'patient', status: 'active', createdAt: '2026-09-12T10:00:00Z' },
      { uid: 'doc-gadkari', name: 'Dr. Milind Gadkari', email: 'milind.gadkari@medora.demo', role: 'doctor', status: 'active', isVerified: true, hospitalId: 'hosp-sahyadri', createdAt: '2026-08-20T10:00:00Z' },
      { uid: 'doc-bende', name: 'Dr. Anup Bende', email: 'anup.bende@medora.demo', role: 'doctor', status: 'active', isVerified: true, hospitalId: 'hosp-sahyadri', createdAt: '2026-08-22T10:00:00Z' },
      { uid: 'doc-pending-1', name: 'Dr. Siddharth Kulkarni', email: 'siddharth.k@medora.demo', role: 'doctor', status: 'pending', isVerified: false, specialization: 'ENT', qualifications: ['MBBS', 'MS (ENT)'], experienceYears: 6, consultationFee: 500, council: 'Maharashtra Medical Council', regNumber: 'MMC-2019-44812', hospitalName: 'Deenanath Mangeshkar Hospital & Research Center', createdAt: new Date().toISOString() },
      { uid: 'demo-hosp-admin-a', name: 'Dr. Sunita Mehra', email: 'sunita.admin@sahyadri.demo', role: 'hospital_admin', status: 'active', hospitalId: 'hosp-sahyadri', createdAt: '2026-07-05T10:00:00Z' },
      { uid: 'demo-staff-nurse', name: 'Rekha Patil', email: 'rekha.nurse@medora.demo', role: 'hospital_staff', staffType: 'nurse', status: 'active', hospitalId: 'hosp-sahyadri', createdAt: '2026-08-01T10:00:00Z' },
      { uid: 'demo-staff-reception', name: 'Kavita Deshpande', email: 'kavita.desk@medora.demo', role: 'hospital_staff', staffType: 'receptionist', status: 'active', hospitalId: 'hosp-sahyadri', createdAt: '2026-08-05T10:00:00Z' },
      { uid: 'amb-1', name: 'Jehangir Hospital Cardiac Ambulance (1066)', email: 'ambulance@jehangir.demo', role: 'ambulance_provider', status: 'active', isVerified: true, createdAt: '2026-09-01T10:00:00Z' },
      { uid: 'demo-vol-1', name: 'Aman Verma', email: 'aman.vol@medora.demo', role: 'volunteer', status: 'active', isVerified: true, createdAt: '2026-10-05T10:00:00Z' }
    ],
    pendingHospitals: [
      {
        id: 'hosp-pending-1',
        name: 'Noble Hospital & Research Centre, Hadapsar',
        type: 'Multi-specialty',
        city: 'Pune',
        area: 'Hadapsar',
        address: '153, Magarpatta City Road, Hadapsar, Pune - 411013',
        phone: '+91 20 6628 5000',
        licenseNumber: 'MH-PUN-HSP-9921',
        issuingAuthority: 'Pune Municipal Corporation Health Dept',
        adminName: 'Dr. Madhuri Kale',
        adminEmail: 'madhuri@noblehospital.demo',
        status: 'pending',
        createdAt: new Date(Date.now() - 14400000).toISOString()
      }
    ]
  };
  saveDemoDB(seed);
  return seed;
}

export function saveDemoDB(state, topic = 'db') {
  try {
    localStorage.setItem(DEMO_DB_KEY, JSON.stringify(state));
    emitRealtimeSync(topic);
  } catch (e) {
    console.warn('Demo storage quota reached:', e);
  }
}

export function addDemoAudit(dbState, { action, collection: colName, recordId, hospitalId = null, summary }) {
  const actor = getCurrentUser();
  dbState.auditLogs.unshift({
    id: 'audit-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    actorId: actor?.uid || 'system',
    actorRole: actor?.role || 'system',
    action,
    collection: colName,
    recordId,
    hospitalId,
    summary,
    timestamp: new Date().toISOString()
  });
}

/** Read public projection with graceful demo fallback when empty */
async function readPublicCollection(collectionName, demoKey) {
  if (!isFirebaseConfigured()) {
    const d = loadDemoDB();
    return { items: d[demoKey] || [], isDemo: true };
  }
  try {
    const snap = await getDocs(collection(db, collectionName));
    if (snap.empty) {
      const d = loadDemoDB();
      return { items: d[demoKey] || [], isDemo: true };
    }
    return { items: snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })), isDemo: false };
  } catch (err) {
    console.warn(`Error reading ${collectionName}:`, err);
    throw err;
  }
}

export const DataService = {
  // ---------- PUBLIC DISCOVERY (Task 1) ----------
  getVerifiedDoctors: () => readPublicCollection('publicDoctors', 'doctors'),
  getApprovedHospitals: () => readPublicCollection('publicHospitals', 'hospitals'),
  getMedicalStores: () => readPublicCollection('publicMedicalStores', 'medicalStores'),
  getMedicines: () => readPublicCollection('medicines', 'medicines'),
  getPublicBloodDonors: () => readPublicCollection('publicBloodDonors', 'bloodDonors'),
  getVerifiedAmbulances: () => readPublicCollection('publicAmbulances', 'ambulanceProviders'),
  getPublicRequests: () => readPublicCollection('publicUrgentRequests', 'requests'),
  getVetHospitals: () => readPublicCollection('publicVetHospitals', 'vetHospitals'),
  getVetDoctors: () => readPublicCollection('publicVetDoctors', 'vetDoctors'),

  async getDoctorById(id) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      return d.doctors.find((x) => x.id === id) || null;
    }
    const snap = await getDoc(doc(db, 'publicDoctors', id));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  },

  // ---------- APPOINTMENTS & SLOTS (Task 2 + Unavailability Slot Blocking) ----------
  async getBookedSlotsForDoctor(doctorId, dateStr) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const booked = d.appointments
        .filter((a) => a.doctorId === doctorId && a.date === dateStr && !['Cancelled', 'Rejected', 'rescheduled', 'needs_rescheduling'].includes(a.status))
        .map((a) => a.timeSlot);
      // Include blocked slots from active unavailability windows
      const blocked = Object.values(d.blockedSlots || {})
        .filter((b) => b.doctorId === doctorId && b.date === dateStr && b.blocked)
        .map((b) => b.timeSlot);
      return [...new Set([...booked, ...blocked])];
    }
    const q = query(
      collection(db, 'slots'),
      where('doctorId', '==', doctorId),
      where('date', '==', dateStr)
    );
    const snap = await getDocs(q);
    return snap.docs
      .filter((s) => s.data().status === 'booked' || s.data().blocked === true)
      .map((s) => s.data().timeSlot);
  },

  async bookAppointment({ doctorId, date, timeSlot, reason, mode = 'in-person' }) {
    const user = getCurrentUser();
    if (!user) throw new Error('Please log in so we can save your appointment.');

    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const docObj = d.doctors.find((x) => x.id === doctorId && x.isVerified && x.status === 'active');
      if (!docObj) throw new Error('This doctor is not available for booking right now.');
      const slotKey = `${doctorId}_${date.replace(/-/g, '')}_${timeSlot.replace(':', '')}`;
      if (d.blockedSlots?.[slotKey]?.blocked) {
        throw new Error('Sorry, the doctor is unavailable at that time. Please pick another slot.');
      }
      const conflict = d.appointments.some(
        (a) => a.doctorId === doctorId && a.date === date && a.timeSlot === timeSlot && !['Cancelled', 'Rejected', 'rescheduled', 'needs_rescheduling'].includes(a.status)
      );
      if (conflict) {
        throw new Error('Sorry, someone just booked that time. Please pick another slot.');
      }
      const apt = {
        id: 'apt-' + Date.now(),
        patientId: user.uid,
        patientName: user.name,
        doctorId,
        doctorName: docObj.name,
        hospitalId: docObj.hospitalId,
        hospitalName: docObj.hospitalName,
        date,
        timeSlot,
        reason: reason || 'General consultation',
        status: 'Pending',
        fee: docObj.consultationFee,
        mode,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      d.appointments.unshift(apt);
      saveDemoDB(d);
      return apt;
    }

    const fn = httpsCallable(functions, 'bookAppointment');
    const res = await fn({ doctorId, date, timeSlot, reason, mode });
    return res.data;
  },

  async cancelAppointment(appointmentId, reason = '') {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const apt = d.appointments.find((a) => a.id === appointmentId);
      if (!apt) throw new Error('Appointment not found.');
      apt.status = 'Cancelled';
      apt.cancellationReason = reason;
      apt.cancelledBy = getCurrentUser()?.uid;
      apt.updatedAt = new Date().toISOString();
      saveDemoDB(d);
      return apt;
    }
    const fn = httpsCallable(functions, 'cancelAppointment');
    return (await fn({ appointmentId, reason })).data;
  },

  async updateAppointmentStatus(appointmentId, status, reason = '') {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const apt = d.appointments.find((a) => a.id === appointmentId);
      if (!apt) throw new Error('Appointment not found.');
      apt.status = status;
      if (reason) apt.statusNote = reason;
      apt.updatedAt = new Date().toISOString();
      saveDemoDB(d);
      return apt;
    }
    const fn = httpsCallable(functions, 'updateAppointmentStatus');
    return (await fn({ appointmentId, status, reason })).data;
  },

  async getUserAppointments(role, uid, hospitalId = null) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      if (role === 'doctor') return d.appointments.filter((a) => a.doctorId === uid);
      if (role === 'hospital_admin' || role === 'hospital_staff') return d.appointments.filter((a) => a.hospitalId === hospitalId);
      return d.appointments.filter((a) => a.patientId === uid);
    }
    const field = role === 'doctor' ? 'doctorId'
      : (role === 'hospital_admin' || role === 'hospital_staff') ? 'hospitalId'
      : 'patientId';
    const targetVal = (role === 'hospital_admin' || role === 'hospital_staff') ? hospitalId : uid;
    const snap = await getDocs(query(collection(db, 'appointments'), where(field, '==', targetVal), orderBy('createdAt', 'desc')));
    return snap.docs.map((s) => ({ id: s.id, ...s.data() }));
  },

  // ---------- CONSULTATION CHAT (Task 2 — Participant Only) ----------
  subscribeChat(patientId, doctorId, callback) {
    const chatId = `${patientId}_${doctorId}`;
    if (!isFirebaseConfigured()) {
      const emit = () => {
        const d = loadDemoDB();
        callback(d.chats[chatId] || []);
      };
      emit();
      const timer = setInterval(emit, 2000);
      return registerListener(() => clearInterval(timer));
    }
    const q = query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'asc'), limit(100));
    return registerListener(onSnapshot(q, (snap) => {
      callback(snap.docs.map((s) => ({ id: s.id, ...s.data() })));
    }));
  },

  async sendChatMessage(patientId, doctorId, text) {
    const user = getCurrentUser();
    if (!user) throw new Error('Please log in to send messages.');
    const chatId = `${patientId}_${doctorId}`;
    const trimmed = String(text || '').trim().slice(0, 1000);
    if (!trimmed) return;

    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      if (!d.chats[chatId]) d.chats[chatId] = [];
      d.chats[chatId].push({
        id: 'msg-' + Date.now(),
        senderId: user.uid,
        senderName: user.name,
        text: trimmed,
        createdAt: new Date().toISOString(),
        readBy: [user.uid]
      });
      saveDemoDB(d);
      return;
    }

    await addDoc(collection(db, 'chats', chatId, 'messages'), {
      senderId: user.uid,
      senderName: user.name,
      text: trimmed,
      readBy: [user.uid],
      createdAt: serverTimestamp()
    });
  },

  // ---------- MEDICAL RECORDS & INSURANCE (Task 2 — Private Storage) ----------
  async getPatientBundle(patientId) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      return d.patients[patientId] || { records: [], prescriptions: [], insurance: [] };
    }
    const [recSnap, rxSnap, insSnap] = await Promise.all([
      getDocs(collection(db, 'patients', patientId, 'records')),
      getDocs(collection(db, 'patients', patientId, 'prescriptions')),
      getDocs(collection(db, 'patients', patientId, 'insurance'))
    ]);
    return {
      records: recSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      prescriptions: rxSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      insurance: insSnap.docs.map((s) => ({ id: s.id, ...s.data() }))
    };
  },

  async uploadPatientRecord(patientId, { title, type, date, note, file, sharedWith = [] }) {
    if (file && file.size > 10 * 1024 * 1024) {
      throw new Error('File must be 10 MB or smaller.');
    }
    const recordId = 'rec-' + Date.now();
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      if (!d.patients[patientId]) d.patients[patientId] = { records: [], prescriptions: [], insurance: [] };
      d.patients[patientId].records.unshift({
        id: recordId,
        title,
        type,
        date,
        note,
        fileName: file?.name || 'report.pdf',
        size: file?.size || 120000,
        contentType: file?.type || 'application/pdf',
        sharedWith,
        createdAt: new Date().toISOString()
      });
      saveDemoDB(d);
      return;
    }
    let storagePath = '';
    if (file) {
      const safeExt = (file.name.split('.').pop() || 'pdf').replace(/[^a-z0-9]/gi, '');
      storagePath = `medicalRecords/${patientId}/${recordId}/${crypto.randomUUID()}.${safeExt}`;
      await uploadBytes(ref(storage, storagePath), file, { contentType: file.type });
    }
    await setDoc(doc(db, 'patients', patientId, 'records', recordId), {
      title,
      type,
      date,
      note,
      storagePath,
      size: file?.size || 0,
      contentType: file?.type || '',
      uploadedBy: getCurrentUser()?.uid,
      sharedWith,
      createdAt: serverTimestamp()
    });
  },

  async deletePatientRecord(patientId, recordId, storagePath = '') {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      if (d.patients[patientId]) {
        d.patients[patientId].records = d.patients[patientId].records.filter((r) => r.id !== recordId);
        saveDemoDB(d);
      }
      return;
    }
    if (storagePath) {
      try { await deleteObject(ref(storage, storagePath)); } catch { /* ignore */ }
    }
    await deleteDoc(doc(db, 'patients', patientId, 'records', recordId));
  },

  async saveInsurancePolicy(patientId, policy) {
    const id = policy.id || 'ins-' + Date.now();
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      if (!d.patients[patientId]) d.patients[patientId] = { records: [], prescriptions: [], insurance: [] };
      const list = d.patients[patientId].insurance;
      const idx = list.findIndex((i) => i.id === id);
      const entry = { ...policy, id };
      if (idx >= 0) list[idx] = entry;
      else list.unshift(entry);
      saveDemoDB(d);
      return entry;
    }
    await setDoc(doc(db, 'patients', patientId, 'insurance', id), { ...policy, updatedAt: serverTimestamp() }, { merge: true });
    return { ...policy, id };
  },

  async issuePrescription(patientId, rx) {
    const id = 'rx-' + Date.now();
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      if (!d.patients[patientId]) d.patients[patientId] = { records: [], prescriptions: [], insurance: [] };
      d.patients[patientId].prescriptions.unshift({ id, ...rx, date: new Date().toISOString().split('T')[0] });
      saveDemoDB(d);
      return;
    }
    await setDoc(doc(db, 'patients', patientId, 'prescriptions', id), {
      ...rx,
      createdAt: serverTimestamp()
    });
  },

  // ---------- EMERGENCY, BLOOD, MEDICINES, AMBULANCE, VOLUNTEERS (Task 3) ----------
  async createRequest(reqPayload) {
    const user = getCurrentUser();
    if (!user) throw new Error('Please log in so we can track your request.');
    const id = 'req-' + Date.now();
    const newReq = {
      id,
      requesterId: user.uid,
      status: 'Submitted',
      statusHistory: [{ status: 'Submitted', actorRole: user.role, timestamp: new Date().toISOString(), note: 'Submitted by citizen' }],
      isPublicUrgent: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...reqPayload
    };
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      d.requests.unshift(newReq);
      saveDemoDB(d);
      return newReq;
    }
    await setDoc(doc(db, 'requests', id), { ...newReq, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return newReq;
  },

  async updateRequestStatus(requestId, status, note = '') {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const req = d.requests.find((r) => r.id === requestId);
      if (!req) throw new Error('Request not found.');
      req.status = status;
      req.updatedAt = new Date().toISOString();
      req.statusHistory = req.statusHistory || [];
      req.statusHistory.push({
        status,
        actorRole: getCurrentUser()?.role || 'user',
        timestamp: new Date().toISOString(),
        note
      });
      saveDemoDB(d);
      return req;
    }
    const fn = httpsCallable(functions, 'updateRequestStatus');
    return (await fn({ requestId, status, note })).data;
  },

  async claimVolunteerTask(requestId) {
    const user = getCurrentUser();
    if (!user) throw new Error('Please log in as a volunteer to accept tasks.');
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const req = d.requests.find((r) => r.id === requestId);
      if (!req) throw new Error('Task not found.');
      if (req.assignedTo && req.status !== 'Submitted') {
        throw new Error('Another volunteer just accepted this task. Thank you for offering to help!');
      }
      req.assignedTo = user.uid;
      req.assignedToName = user.name;
      req.status = 'Accepted';
      req.updatedAt = new Date().toISOString();
      req.statusHistory.push({ status: 'Accepted', actorRole: 'volunteer', timestamp: new Date().toISOString(), note: `Accepted by ${user.name}` });
      saveDemoDB(d);
      return req;
    }
    const fn = httpsCallable(functions, 'claimVolunteerTask');
    return (await fn({ requestId })).data;
  },

  async registerBloodDonor(donorInput) {
    const user = getCurrentUser();
    if (!user) throw new Error('Please log in first.');
    const parts = (donorInput.name || user.name || 'Donor').trim().split(/\s+/);
    const maskedName = parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
    // Snap coordinates to ~1.5km coarse grid for privacy
    const lat = Number((Math.round((donorInput.lat || 18.52) * 50) / 50).toFixed(2));
    const lng = Number((Math.round((donorInput.lng || 73.85) * 50) / 50).toFixed(2));
    const publicRecord = {
      id: user.uid,
      maskedName,
      bloodGroup: donorInput.bloodGroup,
      city: donorInput.city || 'Pune',
      area: donorInput.area,
      approxLocation: { lat, lng },
      availability: donorInput.availability || 'Available',
      preferredContact: donorInput.preferredContact || 'In-app',
      lastDonationDate: donorInput.lastDonationDate || '',
      isDemo: !isFirebaseConfigured()
    };
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const idx = d.bloodDonors.findIndex((x) => x.id === user.uid);
      if (idx >= 0) d.bloodDonors[idx] = publicRecord;
      else d.bloodDonors.unshift(publicRecord);
      saveDemoDB(d);
      return publicRecord;
    }
    await setDoc(doc(db, 'publicBloodDonors', user.uid), publicRecord, { merge: true });
    await setDoc(doc(db, 'privateBloodDonors', user.uid), { phone: donorInput.phone, consent: true, updatedAt: serverTimestamp() });
    return publicRecord;
  },

  async requestDonorContact(donorId, message) {
    const user = getCurrentUser();
    if (!user) throw new Error('Please log in to send a contact request.');
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const entry = {
        id: 'dcr-' + Date.now(),
        donorId,
        requesterId: user.uid,
        requesterName: user.name,
        message,
        status: 'pending',
        revealedContact: null,
        createdAt: new Date().toISOString()
      };
      d.donorContactRequests.unshift(entry);
      saveDemoDB(d);
      return entry;
    }
    const fn = httpsCallable(functions, 'requestDonorContact');
    return (await fn({ donorId, message })).data;
  },

  async respondDonorContact(contactRequestId, accept) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const item = d.donorContactRequests.find((c) => c.id === contactRequestId);
      if (!item) throw new Error('Contact request not found.');
      item.status = accept ? 'accepted' : 'declined';
      if (accept) {
        item.revealedContact = getCurrentUser()?.phone || '+91-9823000505 (Consented Share)';
      }
      saveDemoDB(d);
      return item;
    }
    const fn = httpsCallable(functions, 'respondDonorContact');
    return (await fn({ contactRequestId, accept })).data;
  },

  getDonorContactRequests() {
    if (!isFirebaseConfigured()) return loadDemoDB().donorContactRequests || [];
    return [];
  },

  async saveMedicine(medInput) {
    const id = medInput.id || 'med-' + Date.now();
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const idx = d.medicines.findIndex((m) => m.id === id);
      const entry = { ...medInput, id, updatedAt: new Date().toISOString() };
      if (idx >= 0) d.medicines[idx] = entry;
      else d.medicines.unshift(entry);
      saveDemoDB(d);
      return entry;
    }
    await setDoc(doc(db, 'medicines', id), { ...medInput, updatedAt: serverTimestamp() }, { merge: true });
    return { ...medInput, id };
  },

  async updateAmbulanceStatus(providerId, availability, shareLocation) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const item = d.ambulanceProviders.find((a) => a.id === providerId);
      if (item) {
        item.availability = availability;
        item.shareLocation = shareLocation;
        item.updatedAt = new Date().toISOString();
        saveDemoDB(d);
      }
      return item;
    }
    await updateDoc(doc(db, 'publicAmbulances', providerId), {
      availability,
      shareLocation,
      updatedAt: serverTimestamp()
    });
  },

  // ---------- HOSPITAL ADMIN, STAFF, TASKS & ISOLATION (Task 4) ----------
  async registerHospital(payload) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const item = {
        id: 'hosp-' + Date.now(),
        status: 'pending',
        isVerified: false,
        createdAt: new Date().toISOString(),
        ...payload
      };
      d.pendingHospitals.unshift(item);
      addDemoAudit(d, { action: 'hospital.registered', collection: 'hospitals', recordId: item.id, hospitalId: item.id, summary: `New hospital registration submitted: ${item.name}` });
      saveDemoDB(d);
      return item;
    }
    const fn = httpsCallable(functions, 'registerHospital');
    return (await fn(payload)).data;
  },

  async getHospitalPrivateData(targetHospitalId) {
    const user = getCurrentUser();
    if (!user) throw new Error('Authentication required.');
    if (!isFirebaseConfigured()) {
      // Enforce strict Hospital A vs Hospital B isolation in Demo Mode too!
      if (user.role !== 'admin' && user.hospitalId !== targetHospitalId) {
        throw new Error(`PERMISSION_DENIED: Hospital isolation rule blocked user (${user.hospitalId || user.role}) from reading private records of ${targetHospitalId}.`);
      }
      const d = loadDemoDB();
      return {
        staff: d.hospitalStaff.filter((s) => s.hospitalId === targetHospitalId),
        tasks: d.hospitalTasks.filter((t) => t.hospitalId === targetHospitalId),
        doctors: d.doctors.filter((docItem) => docItem.hospitalId === targetHospitalId),
        audit: d.auditLogs.filter((a) => a.hospitalId === targetHospitalId)
      };
    }
    const [staffSnap, tasksSnap, auditSnap] = await Promise.all([
      getDocs(collection(db, 'hospitals', targetHospitalId, 'staff')),
      getDocs(collection(db, 'hospitals', targetHospitalId, 'tasks')),
      getDocs(query(collection(db, 'hospitals', targetHospitalId, 'activity'), orderBy('timestamp', 'desc'), limit(30)))
    ]);
    return {
      staff: staffSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      tasks: tasksSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      audit: auditSnap.docs.map((s) => ({ id: s.id, ...s.data() }))
    };
  },

  async createHospitalStaff(staffInput) {
    const user = getCurrentUser();
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const staff = {
        id: 'staff-' + Date.now(),
        hospitalId: user.hospitalId,
        availability: 'On duty',
        status: 'active',
        createdAt: new Date().toISOString(),
        ...staffInput
      };
      d.hospitalStaff.unshift(staff);
      d.users.unshift({ uid: staff.id, name: staff.name, email: staff.email, role: 'hospital_staff', staffType: staff.staffType, status: 'active', hospitalId: user.hospitalId, createdAt: staff.createdAt });
      addDemoAudit(d, { action: 'staff.created', collection: 'staff', recordId: staff.id, hospitalId: user.hospitalId, summary: `Added ${staff.staffType} ${staff.name}` });
      saveDemoDB(d);
      return staff;
    }
    const fn = httpsCallable(functions, 'createStaff');
    return (await fn(staffInput)).data;
  },

  async assignStaffTask({ hospitalId, assignedTo, description, priority, deadline, patientRef = '' }) {
    const user = getCurrentUser();
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const staffMember = d.hospitalStaff.find((s) => s.id === assignedTo && s.hospitalId === hospitalId && s.status === 'active');
      if (!staffMember) {
        throw new Error('PERMISSION_DENIED: Doctors can only assign tasks to active staff of the same hospital.');
      }
      const task = {
        id: 'task-' + Date.now(),
        hospitalId,
        assignedBy: user.uid,
        assignedByName: user.name,
        assignedTo,
        assignedToName: staffMember.name,
        description,
        priority,
        deadline,
        status: 'To do',
        patientRef,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      d.hospitalTasks.unshift(task);
      addDemoAudit(d, { action: 'task.assigned', collection: 'tasks', recordId: task.id, hospitalId, summary: `Assigned ${priority} task to ${staffMember.name}` });
      saveDemoDB(d);
      return task;
    }
    const fn = httpsCallable(functions, 'assignTask');
    return (await fn({ hospitalId, assignedTo, description, priority, deadline, patientRef })).data;
  },

  async updateStaffTaskStatus(hospitalId, taskId, status, note = '') {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const t = d.hospitalTasks.find((x) => x.id === taskId && x.hospitalId === hospitalId);
      if (!t) throw new Error('Task not found.');
      t.status = status;
      if (note) t.resultNote = note;
      if (status === 'Completed') t.completedAt = new Date().toISOString();
      t.updatedAt = new Date().toISOString();
      saveDemoDB(d);
      return t;
    }
    const fn = httpsCallable(functions, 'updateTaskStatus');
    return (await fn({ hospitalId, taskId, status, note })).data;
  },

  // ---------- VETERINARY (Task 4.6 — Strictly Separate Collections) ----------
  async getVetWorkspace(ownerId) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      return {
        animals: d.animals.filter((a) => !ownerId || a.ownerId === ownerId),
        vetRecords: d.vetRecords,
        vetAppointments: d.vetAppointments,
        vetRequests: d.vetRequests
      };
    }
    const [aSnap, rSnap, aptSnap, reqSnap] = await Promise.all([
      getDocs(query(collection(db, 'animals'), where('ownerId', '==', ownerId))),
      getDocs(query(collection(db, 'vetRecords'), where('ownerId', '==', ownerId))),
      getDocs(query(collection(db, 'vetAppointments'), where('ownerId', '==', ownerId))),
      getDocs(query(collection(db, 'vetRequests'), where('ownerId', '==', ownerId)))
    ]);
    return {
      animals: aSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      vetRecords: rSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      vetAppointments: aptSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      vetRequests: reqSnap.docs.map((s) => ({ id: s.id, ...s.data() }))
    };
  },

  async saveAnimalProfile(animal) {
    const user = getCurrentUser();
    if (!user) throw new Error('Please log in to save an animal profile.');
    const entry = { id: 'animal-' + Date.now(), ownerId: user.uid, ...animal, createdAt: new Date().toISOString() };
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      d.animals.unshift(entry);
      saveDemoDB(d);
      return entry;
    }
    await setDoc(doc(db, 'animals', entry.id), entry);
    return entry;
  },

  async bookVetAppointment({ vetId, animalId, date, timeSlot, reason }) {
    const user = getCurrentUser();
    if (!user) throw new Error('Please log in to book a veterinary visit.');
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const vet = d.vetDoctors.find((v) => v.id === vetId);
      const animal = d.animals.find((a) => a.id === animalId);
      const apt = {
        id: 'vetapt-' + Date.now(),
        ownerId: user.uid,
        vetId,
        vetName: vet?.name || 'Veterinarian',
        animalId,
        animalName: animal?.name || 'Pet',
        species: animal?.species || 'other',
        fee: vet?.consultationFee || 400,
        date,
        timeSlot,
        reason,
        status: 'Confirmed',
        createdAt: new Date().toISOString()
      };
      d.vetAppointments.unshift(apt);
      saveDemoDB(d);
      return apt;
    }
    const fn = httpsCallable(functions, 'bookVetAppointment');
    return (await fn({ vetId, animalId, date, timeSlot, reason })).data;
  },

  async createVetRequest(payload) {
    const user = getCurrentUser();
    const req = {
      id: 'vetreq-' + Date.now(),
      ownerId: user?.uid || 'guest',
      status: 'Submitted',
      createdAt: new Date().toISOString(),
      ...payload
    };
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      d.vetRequests.unshift(req);
      saveDemoDB(d);
      return req;
    }
    await setDoc(doc(db, 'vetRequests', req.id), req);
    return req;
  },

  // ---------- PLATFORM ADMIN & ANALYTICS (Task 4.7–4.9) ----------
  async getAdminOverview() {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      return {
        users: d.users,
        pendingHospitals: d.pendingHospitals,
        hospitals: d.hospitals,
        doctors: d.doctors,
        appointments: d.appointments,
        requests: d.requests,
        auditLogs: d.auditLogs,
        reports: d.reports || []
      };
    }
    const [uSnap, hSnap, pHospSnap, dSnap, aSnap, rSnap, logSnap] = await Promise.all([
      getDocs(limit(100) ? query(collection(db, 'users'), limit(100)) : collection(db, 'users')),
      getDocs(collection(db, 'publicHospitals')),
      getDocs(query(collection(db, 'hospitals'), where('status', '==', 'pending'))),
      getDocs(collection(db, 'doctors')),
      getDocs(query(collection(db, 'appointments'), limit(100))),
      getDocs(collection(db, 'publicUrgentRequests')),
      getDocs(query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(100)))
    ]);
    return {
      users: uSnap.docs.map((s) => ({ uid: s.id, ...s.data() })),
      hospitals: hSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      pendingHospitals: pHospSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      doctors: dSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      appointments: aSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      requests: rSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      auditLogs: logSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
      reports: []
    };
  },

  async verifyDoctorAdmin(doctorId, approve, reason = '') {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const userDoc = d.users.find((u) => u.uid === doctorId);
      if (approve && userDoc) {
        userDoc.status = 'active';
        userDoc.isVerified = true;
        d.doctors.unshift({
          id: doctorId,
          name: userDoc.name,
          specialization: userDoc.specialization || 'General Medicine',
          qualifications: userDoc.qualifications || ['MBBS'],
          experienceYears: userDoc.experienceYears || 5,
          hospitalId: 'hosp-kothrud',
          hospitalName: userDoc.hospitalName || 'Private Clinic',
          consultationFee: userDoc.consultationFee || 500,
          currency: 'INR',
          languages: ['English', 'Hindi'],
          bio: 'Verified MEDORA consultant.',
          availability: { status: 'Available today', nextSlot: '10:30', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
          schedule: { slotMinutes: 20, start: '10:00', end: '16:00', days: [1, 2, 3, 4, 5] },
          leaveDates: [],
          videoConsultation: true,
          location: { lat: 18.52, lng: 73.85, city: 'Pune', area: 'Pune' },
          isVerified: true,
          status: 'active'
        });
      } else if (userDoc) {
        userDoc.status = 'rejected';
        userDoc.rejectionReason = reason;
      }
      addDemoAudit(d, {
        action: approve ? 'doctor.verified' : 'doctor.rejected',
        collection: 'doctors',
        recordId: doctorId,
        summary: approve ? `Verified doctor ${userDoc?.name || doctorId}` : `Rejected doctor ${userDoc?.name || doctorId}: ${reason}`
      });
      saveDemoDB(d);
      return;
    }
    const fn = httpsCallable(functions, 'verifyDoctor');
    return (await fn({ doctorId, approve, reason })).data;
  },

  async reviewHospitalAdmin(hospitalId, approve, reason = '') {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const idx = d.pendingHospitals.findIndex((h) => h.id === hospitalId);
      if (idx < 0) return;
      const hosp = d.pendingHospitals[idx];
      if (approve) {
        hosp.status = 'approved';
        hosp.isVerified = true;
        d.hospitals.unshift({
          ...hosp,
          location: hosp.location || { lat: 18.5679, lng: 73.9143 },
          facilities: hosp.facilities || ['Pharmacy', 'Diagnostic Lab'],
          openingTime: hosp.openingTime || '08:00',
          closingTime: hosp.closingTime || '22:00',
          is24x7: Boolean(hosp.is24x7)
        });
        d.pendingHospitals.splice(idx, 1);
      } else {
        hosp.status = 'rejected';
        hosp.rejectionReason = reason;
      }
      addDemoAudit(d, {
        action: approve ? 'hospital.approved' : 'hospital.rejected',
        collection: 'hospitals',
        recordId: hospitalId,
        hospitalId,
        summary: approve ? `Approved hospital ${hosp.name}` : `Rejected hospital ${hosp.name}: ${reason}`
      });
      saveDemoDB(d);
      return;
    }
    const fn = httpsCallable(functions, approve ? 'approveHospital' : 'rejectHospital');
    return (await fn({ hospitalId, reason })).data;
  },

  async setAccountStatusAdmin(uid, status, reason = '') {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      const u = d.users.find((x) => x.uid === uid);
      if (u) {
        u.status = status;
        u.statusReason = reason;
      }
      addDemoAudit(d, {
        action: status === 'active' ? 'account.activated' : 'account.deactivated',
        collection: 'users',
        recordId: uid,
        summary: `Set ${u?.name || uid} status to ${status}${reason ? ': ' + reason : ''}`
      });
      saveDemoDB(d);
      return;
    }
    const fn = httpsCallable(functions, 'setAccountStatus');
    return (await fn({ uid, status, reason })).data;
  },

  async reportContent({ targetType, targetId, reason }) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      d.reports = d.reports || [];
      d.reports.unshift({
        id: 'rep-' + Date.now(),
        targetType,
        targetId,
        reason,
        reporterId: getCurrentUser()?.uid || 'anonymous',
        createdAt: new Date().toISOString()
      });
      saveDemoDB(d);
      return;
    }
    await addDoc(collection(db, 'reports'), {
      targetType,
      targetId,
      reason,
      reporterId: getCurrentUser()?.uid || 'anonymous',
      createdAt: serverTimestamp()
    });
  },

  async getUserNotifications(uid) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      return (d.notifications || []).filter((n) => !uid || n.userId === uid || n.userId === 'all');
    }
    const snap = await getDocs(query(collection(db, 'notifications'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(40)));
    return snap.docs.map((s) => ({ id: s.id, ...s.data() }));
  },

  async markNotificationsRead(uid, notifId = null) {
    if (!isFirebaseConfigured()) {
      const d = loadDemoDB();
      (d.notifications || []).forEach((n) => {
        if ((n.userId === uid || n.userId === 'all') && (!notifId || n.id === notifId)) n.read = true;
      });
      saveDemoDB(d, 'notifications');
      return;
    }
    if (notifId) {
      await updateDoc(doc(db, 'notifications', notifId), { read: true });
    }
  },

  async getVolunteers() {
    return readPublicCollection('publicVolunteers', 'volunteers');
  },

  async seedLiveFirestore() {
    if (!isFirebaseConfigured()) {
      localStorage.removeItem(DEMO_DB_KEY);
      loadDemoDB();
      emitRealtimeSync('reset');
      return { seeded: true, mode: 'demo' };
    }
    const seed = createDemoDataset();
    for (const h of seed.hospitals) await setDoc(doc(db, 'publicHospitals', h.id), h, { merge: true });
    for (const docItem of seed.doctors) await setDoc(doc(db, 'publicDoctors', docItem.id), docItem, { merge: true });
    for (const s of seed.medicalStores) await setDoc(doc(db, 'publicMedicalStores', s.id), s, { merge: true });
    for (const m of seed.medicines) await setDoc(doc(db, 'medicines', m.id), m, { merge: true });
    for (const b of seed.bloodDonors) await setDoc(doc(db, 'publicBloodDonors', b.id), b, { merge: true });
    for (const a of seed.ambulanceProviders) await setDoc(doc(db, 'publicAmbulances', a.id), a, { merge: true });
    for (const r of seed.requests) await setDoc(doc(db, 'publicUrgentRequests', r.id), r, { merge: true });
    for (const v of seed.volunteers) await setDoc(doc(db, 'publicVolunteers', v.id), v, { merge: true });
    for (const vh of seed.vetHospitals) await setDoc(doc(db, 'publicVetHospitals', vh.id), vh, { merge: true });
    for (const vd of seed.vetDoctors) await setDoc(doc(db, 'publicVetDoctors', vd.id), vd, { merge: true });
    return { seeded: true, mode: 'firestore' };
  }
};

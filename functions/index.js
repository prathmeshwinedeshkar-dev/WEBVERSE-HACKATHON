/**
 * MEDORA — Trusted Cloud Functions (Firebase Functions v2 + Admin SDK)
 * Enforces roles, custom claims, transaction-safe slot booking, consented donor
 * contact reveals, hospital isolation, state transitions, stats & audit logs.
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();
const authAdmin = admin.auth();
const FieldValue = admin.firestore.FieldValue;

// ---------- HELPERS ----------
function requireAuth(request) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Please log in to perform this action.');
  }
  return request.auth;
}

function requireRole(request, allowedRoles) {
  const auth = requireAuth(request);
  const role = auth.token?.role;
  if (!allowedRoles.includes(role)) {
    throw new HttpsError('permission-denied', 'You do not have permission to perform this action.');
  }
  return auth;
}

async function writeAuditLog({ actorId, actorRole, action, collection, recordId, hospitalId = null, summary = '', reason = '' }) {
  const entry = {
    actorId,
    actorRole: actorRole || 'system',
    action,
    collection,
    recordId,
    hospitalId,
    summary,
    reason,
    timestamp: FieldValue.serverTimestamp()
  };
  await db.collection('auditLogs').add(entry);
  if (hospitalId) {
    await db.collection('hospitals').doc(hospitalId).collection('activity').add(entry);
  }
}

// ---------- 1. REGISTRATION & ROLE CLAIMS ----------
exports.registerUserRole = onCall(async (request) => {
  const auth = requireAuth(request);
  const requestedRole = request.data?.requestedRole || 'patient';
  const allowedSelfRoles = ['patient', 'animal_owner', 'doctor', 'vet_doctor', 'volunteer', 'blood_donor', 'pharmacy', 'ambulance_provider'];
  const role = allowedSelfRoles.includes(requestedRole) ? requestedRole : 'patient';
  const requiresReview = ['doctor', 'vet_doctor', 'pharmacy', 'ambulance_provider'].includes(role);
  const status = requiresReview ? 'pending' : 'active';

  await authAdmin.setCustomUserClaims(auth.uid, {
    role,
    status,
    isVerified: !requiresReview
  });

  await db.collection('users').doc(auth.uid).set({
    role,
    status,
    isVerified: !requiresReview,
    updatedAt: FieldValue.serverTimestamp()
  }, { merge: true });

  return { role, status };
});

// ---------- 2. ADMIN VERIFICATION & ACCOUNT LIFECYCLE ----------
exports.verifyDoctor = onCall(async (request) => {
  const adminAuth = requireRole(request, ['admin']);
  const { doctorId, approve, reason = '' } = request.data || {};
  if (!doctorId) throw new HttpsError('invalid-argument', 'Doctor ID is required.');
  if (!approve && !String(reason).trim()) {
    throw new HttpsError('invalid-argument', 'A rejection reason is required.');
  }

  const status = approve ? 'active' : 'rejected';
  const userRef = db.collection('users').doc(doctorId);
  const userSnap = await userRef.get();
  if (!userSnap.exists) throw new HttpsError('not-found', 'Doctor record not found.');
  const u = userSnap.data();

  await authAdmin.setCustomUserClaims(doctorId, {
    role: u.role || 'doctor',
    status,
    isVerified: Boolean(approve),
    hospitalId: u.hospitalId || null
  });

  await userRef.update({ status, isVerified: Boolean(approve), rejectionReason: reason, updatedAt: FieldValue.serverTimestamp() });
  await db.collection('doctors').doc(doctorId).set({
    ...u,
    status,
    isVerified: Boolean(approve),
    updatedAt: FieldValue.serverTimestamp()
  }, { merge: true });

  await writeAuditLog({
    actorId: adminAuth.uid,
    actorRole: 'admin',
    action: approve ? 'doctor.verified' : 'doctor.rejected',
    collection: 'doctors',
    recordId: doctorId,
    hospitalId: u.hospitalId || null,
    summary: approve ? `Verified doctor ${u.name}` : `Rejected doctor ${u.name}`,
    reason
  });

  return { doctorId, status };
});

exports.setAccountStatus = onCall(async (request) => {
  const adminAuth = requireRole(request, ['admin']);
  const { uid, status, reason = '' } = request.data || {};
  if (!uid || !['active', 'suspended', 'deactivated'].includes(status)) {
    throw new HttpsError('invalid-argument', 'Valid uid and status are required.');
  }

  const userSnap = await db.collection('users').doc(uid).get();
  const existing = userSnap.exists ? userSnap.data() : {};

  await authAdmin.setCustomUserClaims(uid, {
    role: existing.role || 'patient',
    status,
    isVerified: Boolean(existing.isVerified),
    hospitalId: existing.hospitalId || null,
    staffType: existing.staffType || null
  });

  // Immediately revoke refresh tokens when deactivating or suspending
  if (status !== 'active') {
    await authAdmin.revokeRefreshTokens(uid);
  }

  await db.collection('users').doc(uid).set({ status, statusReason: reason, updatedAt: FieldValue.serverTimestamp() }, { merge: true });

  await writeAuditLog({
    actorId: adminAuth.uid,
    actorRole: 'admin',
    action: status === 'active' ? 'account.activated' : 'account.deactivated',
    collection: 'users',
    recordId: uid,
    summary: `Updated account status to ${status}`,
    reason
  });

  return { uid, status };
});

// ---------- 3. TRANSACTION-SAFE APPOINTMENT BOOKING (PREVENT DOUBLE BOOKING) ----------
exports.bookAppointment = onCall(async (request) => {
  const auth = requireAuth(request);
  if (!auth.token?.email_verified) {
    throw new HttpsError('failed-precondition', 'Please verify your email before booking an appointment.');
  }

  const { doctorId, date, timeSlot, reason = '', mode = 'in-person' } = request.data || {};
  if (!doctorId || !date || !timeSlot) {
    throw new HttpsError('invalid-argument', 'Doctor, date, and time slot are required.');
  }

  const cleanDate = String(date).replace(/-/g, '');
  const cleanTime = String(timeSlot).replace(':', '');
  const slotDocId = `${doctorId}_${cleanDate}_${cleanTime}`;
  const slotRef = db.collection('slots').doc(slotDocId);
  const pubDocRef = db.collection('publicDoctors').doc(doctorId);
  const aptRef = db.collection('appointments').doc();

  await db.runTransaction(async (tx) => {
    const [docSnap, slotSnap] = await Promise.all([tx.get(pubDocRef), tx.get(slotRef)]);
    if (!docSnap.exists) {
      throw new HttpsError('not-found', 'Doctor not found.');
    }
    const doctor = docSnap.data();
    if (!doctor.isVerified || doctor.status !== 'active') {
      throw new HttpsError('failed-precondition', 'This doctor is currently unavailable for booking.');
    }
    if ((doctor.leaveDates || []).includes(date)) {
      throw new HttpsError('failed-precondition', 'Doctor is on leave on the selected date.');
    }
    if (slotSnap.exists && slotSnap.data().status === 'booked') {
      throw new HttpsError('already-exists', 'Sorry, someone just booked that time. Please pick another slot.');
    }

    // Atomic slot lock + appointment creation prevents concurrent race conditions
    tx.set(slotRef, {
      doctorId,
      date,
      timeSlot,
      status: 'booked',
      appointmentId: aptRef.id,
      createdAt: FieldValue.serverTimestamp()
    });

    tx.set(aptRef, {
      patientId: auth.uid,
      doctorId,
      doctorName: doctor.name,
      hospitalId: doctor.hospitalId || null,
      hospitalName: doctor.hospitalName || 'Private Clinic',
      date,
      timeSlot,
      reason: String(reason).slice(0, 500),
      mode: mode === 'video' ? 'video' : 'in-person',
      fee: doctor.consultationFee || 0,
      status: 'Pending',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
  });

  return { appointmentId: aptRef.id, status: 'Pending' };
});

exports.cancelAppointment = onCall(async (request) => {
  const auth = requireAuth(request);
  const { appointmentId, reason = '' } = request.data || {};
  if (!appointmentId) throw new HttpsError('invalid-argument', 'Appointment ID required.');

  const aptRef = db.collection('appointments').doc(appointmentId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(aptRef);
    if (!snap.exists) throw new HttpsError('not-found', 'Appointment not found.');
    const apt = snap.data();
    const isOwner = apt.patientId === auth.uid || apt.doctorId === auth.uid || auth.token?.hospitalId === apt.hospitalId;
    if (!isOwner && auth.token?.role !== 'admin') {
      throw new HttpsError('permission-denied', 'You cannot cancel this appointment.');
    }

    const slotDocId = `${apt.doctorId}_${String(apt.date).replace(/-/g, '')}_${String(apt.timeSlot).replace(':', '')}`;
    tx.delete(db.collection('slots').doc(slotDocId));
    tx.update(aptRef, {
      status: 'Cancelled',
      cancelledBy: auth.uid,
      cancellationReason: String(reason).slice(0, 300),
      updatedAt: FieldValue.serverTimestamp()
    });
  });

  return { appointmentId, status: 'Cancelled' };
});

exports.updateAppointmentStatus = onCall(async (request) => {
  const auth = requireRole(request, ['doctor', 'hospital_admin', 'hospital_staff', 'admin']);
  const { appointmentId, status, reason = '' } = request.data || {};
  const valid = ['Pending', 'Confirmed', 'In consultation', 'Completed', 'No-show', 'Rejected', 'Cancelled'];
  if (!appointmentId || !valid.includes(status)) {
    throw new HttpsError('invalid-argument', 'Valid appointmentId and status required.');
  }

  const aptRef = db.collection('appointments').doc(appointmentId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(aptRef);
    if (!snap.exists) throw new HttpsError('not-found', 'Appointment not found.');
    const apt = snap.data();
    if (auth.token?.role === 'doctor' && apt.doctorId !== auth.uid) {
      throw new HttpsError('permission-denied', 'You can update only your own appointments.');
    }
    if (['hospital_admin', 'hospital_staff'].includes(auth.token?.role) && apt.hospitalId !== auth.token?.hospitalId) {
      throw new HttpsError('permission-denied', 'Hospital isolation: cannot update another hospital’s appointment.');
    }

    if (['Rejected', 'Cancelled'].includes(status)) {
      const slotDocId = `${apt.doctorId}_${String(apt.date).replace(/-/g, '')}_${String(apt.timeSlot).replace(':', '')}`;
      tx.delete(db.collection('slots').doc(slotDocId));
    }
    tx.update(aptRef, { status, statusNote: reason, updatedAt: FieldValue.serverTimestamp() });
  });

  return { appointmentId, status };
});

// ---------- 4. TASK 3: DONOR CONSENT REVEAL, VOLUNTEER CLAIM & REQUEST TRANSITIONS ----------
exports.requestDonorContact = onCall(async (request) => {
  const auth = requireAuth(request);
  const { donorId, message = '' } = request.data || {};
  if (!donorId) throw new HttpsError('invalid-argument', 'Donor ID required.');
  const reqRef = await db.collection('donorContactRequests').add({
    donorId,
    requesterId: auth.uid,
    message: String(message).slice(0, 300),
    status: 'pending',
    revealedContact: null,
    createdAt: FieldValue.serverTimestamp()
  });
  return { contactRequestId: reqRef.id, status: 'pending' };
});

exports.respondDonorContact = onCall(async (request) => {
  const auth = requireAuth(request);
  const { contactRequestId, accept } = request.data || {};
  const reqRef = db.collection('donorContactRequests').doc(contactRequestId);
  const snap = await reqRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Contact request not found.');
  if (snap.data().donorId !== auth.uid) throw new HttpsError('permission-denied', 'Only the donor can respond.');

  let revealedContact = null;
  if (accept) {
    const priv = await db.collection('privateBloodDonors').doc(auth.uid).get();
    revealedContact = priv.exists ? priv.data().phone : null;
  }
  await reqRef.update({
    status: accept ? 'accepted' : 'declined',
    revealedContact,
    respondedAt: FieldValue.serverTimestamp()
  });
  return { status: accept ? 'accepted' : 'declined', revealedContact };
});

exports.claimVolunteerTask = onCall(async (request) => {
  const auth = requireAuth(request);
  const { requestId } = request.data || {};
  if (!requestId) throw new HttpsError('invalid-argument', 'Request ID required.');

  const reqRef = db.collection('requests').doc(requestId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists) throw new HttpsError('not-found', 'Task not found.');
    const r = snap.data();
    if (r.assignedTo || r.status !== 'Submitted') {
      throw new HttpsError('already-exists', 'Another volunteer just accepted this task.');
    }
    tx.update(reqRef, {
      assignedTo: auth.uid,
      status: 'Accepted',
      updatedAt: FieldValue.serverTimestamp(),
      statusHistory: FieldValue.arrayUnion({
        status: 'Accepted',
        actorRole: 'volunteer',
        timestamp: new Date().toISOString(),
        note: 'Claimed by volunteer'
      })
    });
  });

  return { requestId, status: 'Accepted' };
});

exports.updateRequestStatus = onCall(async (request) => {
  const auth = requireAuth(request);
  const { requestId, status, note = '' } = request.data || {};
  const validStatuses = ['Submitted', 'Under Review', 'Accepted', 'In Progress', 'Completed', 'Rejected', 'Cancelled'];
  if (!requestId || !validStatuses.includes(status)) {
    throw new HttpsError('invalid-argument', 'Invalid requestId or status.');
  }

  const reqRef = db.collection('requests').doc(requestId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists) throw new HttpsError('not-found', 'Request not found.');
    const r = snap.data();
    const isRequester = r.requesterId === auth.uid;
    const isResponder = r.assignedTo === auth.uid;
    const isAdmin = auth.token?.role === 'admin';

    if (status === 'Cancelled' && !isRequester && !isAdmin) {
      throw new HttpsError('permission-denied', 'Only the requester can cancel.');
    }
    if (['Accepted', 'In Progress', 'Completed', 'Rejected'].includes(status) && !isResponder && !isAdmin && auth.token?.role !== 'pharmacy') {
      throw new HttpsError('permission-denied', 'Only an assigned responder can update progress.');
    }

    tx.update(reqRef, {
      status,
      updatedAt: FieldValue.serverTimestamp(),
      statusHistory: FieldValue.arrayUnion({
        status,
        actorRole: auth.token?.role || 'user',
        timestamp: new Date().toISOString(),
        note: String(note).slice(0, 250)
      })
    });
  });

  return { requestId, status };
});

// ---------- 5. TASK 4: HOSPITAL REGISTRATION, STAFF & TASK ASSIGNMENT ----------
exports.registerHospital = onCall(async (request) => {
  const auth = requireAuth(request);
  const payload = request.data || {};
  if (!payload.name || !payload.licenseNumber) {
    throw new HttpsError('invalid-argument', 'Hospital name and license number are required.');
  }
  const hospRef = db.collection('hospitals').doc();
  await hospRef.set({
    ...payload,
    applicantUid: auth.uid,
    status: 'pending',
    isVerified: false,
    createdAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog({
    actorId: auth.uid,
    actorRole: auth.token?.role || 'user',
    action: 'hospital.registered',
    collection: 'hospitals',
    recordId: hospRef.id,
    hospitalId: hospRef.id,
    summary: `Submitted hospital registration: ${payload.name}`
  });

  return { hospitalId: hospRef.id, status: 'pending' };
});

exports.approveHospital = onCall(async (request) => {
  const adminAuth = requireRole(request, ['admin']);
  const { hospitalId } = request.data || {};
  const hospRef = db.collection('hospitals').doc(hospitalId);
  const snap = await hospRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Hospital not found.');
  const h = snap.data();

  await hospRef.update({ status: 'approved', isVerified: true, updatedAt: FieldValue.serverTimestamp() });
  if (h.applicantUid) {
    await authAdmin.setCustomUserClaims(h.applicantUid, {
      role: 'hospital_admin',
      status: 'active',
      isVerified: true,
      hospitalId
    });
  }

  await writeAuditLog({
    actorId: adminAuth.uid,
    actorRole: 'admin',
    action: 'hospital.approved',
    collection: 'hospitals',
    recordId: hospitalId,
    hospitalId,
    summary: `Approved hospital ${h.name}`
  });
  return { hospitalId, status: 'approved' };
});

exports.rejectHospital = onCall(async (request) => {
  const adminAuth = requireRole(request, ['admin']);
  const { hospitalId, reason = '' } = request.data || {};
  if (!String(reason).trim()) throw new HttpsError('invalid-argument', 'Rejection reason is required.');

  await db.collection('hospitals').doc(hospitalId).update({
    status: 'rejected',
    isVerified: false,
    rejectionReason: reason,
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog({
    actorId: adminAuth.uid,
    actorRole: 'admin',
    action: 'hospital.rejected',
    collection: 'hospitals',
    recordId: hospitalId,
    hospitalId,
    summary: 'Rejected hospital registration',
    reason
  });
  return { hospitalId, status: 'rejected' };
});

exports.createStaff = onCall(async (request) => {
  const auth = requireRole(request, ['hospital_admin', 'admin']);
  const hospitalId = auth.token?.hospitalId || request.data?.hospitalId;
  const { name, email, phone = '', staffType = 'nurse', department = 'General', shift = 'Day' } = request.data || {};
  if (!hospitalId || !name || !email) {
    throw new HttpsError('invalid-argument', 'Hospital ID, name, and email are required.');
  }

  const userRec = await authAdmin.createUser({ email, displayName: name });
  await authAdmin.setCustomUserClaims(userRec.uid, {
    role: 'hospital_staff',
    staffType,
    hospitalId,
    status: 'active',
    isVerified: true
  });

  await db.collection('hospitals').doc(hospitalId).collection('staff').doc(userRec.uid).set({
    name, email, phone, staffType, department, shift,
    hospitalId, availability: 'On duty', status: 'active', createdAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog({
    actorId: auth.uid,
    actorRole: auth.token?.role,
    action: 'staff.created',
    collection: 'staff',
    recordId: userRec.uid,
    hospitalId,
    summary: `Created ${staffType} staff member ${name}`
  });

  return { staffId: userRec.uid };
});

exports.assignTask = onCall(async (request) => {
  const auth = requireRole(request, ['doctor', 'hospital_admin']);
  const { hospitalId, assignedTo, description, priority = 'normal', deadline, patientRef = '' } = request.data || {};
  if (!hospitalId || auth.token?.hospitalId !== hospitalId) {
    throw new HttpsError('permission-denied', 'You can only assign tasks within your own hospital.');
  }
  const staffSnap = await db.collection('hospitals').doc(hospitalId).collection('staff').doc(assignedTo).get();
  if (!staffSnap.exists || staffSnap.data().status !== 'active') {
    throw new HttpsError('failed-precondition', 'Target staff member is not active in this hospital.');
  }

  const taskRef = await db.collection('hospitals').doc(hospitalId).collection('tasks').add({
    hospitalId,
    assignedBy: auth.uid,
    assignedTo,
    assignedToName: staffSnap.data().name,
    description: String(description).slice(0, 500),
    priority,
    deadline,
    patientRef: String(patientRef).slice(0, 120),
    status: 'To do',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog({
    actorId: auth.uid,
    actorRole: auth.token?.role,
    action: 'task.assigned',
    collection: 'tasks',
    recordId: taskRef.id,
    hospitalId,
    summary: `Assigned ${priority} task to ${staffSnap.data().name}`
  });

  return { taskId: taskRef.id };
});

exports.updateTaskStatus = onCall(async (request) => {
  const auth = requireRole(request, ['hospital_staff', 'doctor', 'hospital_admin']);
  const { hospitalId, taskId, status, note = '' } = request.data || {};
  if (!hospitalId || auth.token?.hospitalId !== hospitalId) {
    throw new HttpsError('permission-denied', 'Hospital isolation violation.');
  }
  const taskRef = db.collection('hospitals').doc(hospitalId).collection('tasks').doc(taskId);
  const snap = await taskRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Task not found.');
  if (auth.token?.role === 'hospital_staff' && snap.data().assignedTo !== auth.uid) {
    throw new HttpsError('permission-denied', 'Staff can update only their own assigned tasks.');
  }

  await taskRef.update({
    status,
    resultNote: String(note).slice(0, 300),
    completedAt: status === 'Completed' ? FieldValue.serverTimestamp() : null,
    updatedAt: FieldValue.serverTimestamp()
  });
  return { taskId, status };
});

// ---------- 6. VETERINARY APPOINTMENT TRANSACTION ----------
exports.bookVetAppointment = onCall(async (request) => {
  const auth = requireAuth(request);
  const { vetId, animalId, date, timeSlot, reason = '' } = request.data || {};
  const aptRef = db.collection('vetAppointments').doc();
  await aptRef.set({
    ownerId: auth.uid,
    vetId,
    animalId,
    date,
    timeSlot,
    reason,
    status: 'Confirmed',
    createdAt: FieldValue.serverTimestamp()
  });
  return { vetAppointmentId: aptRef.id };
});

// ---------- 7. PUBLIC PROJECTION SYNC TRIGGERS ----------
exports.syncPublicDoctor = onDocumentWritten('doctors/{doctorId}', async (event) => {
  const after = event.data?.after?.data();
  const pubRef = db.collection('publicDoctors').doc(event.params.doctorId);
  if (!after || !after.isVerified || after.status !== 'active') {
    await pubRef.delete().catch(() => {});
    return;
  }
  // Allow-listed safe public fields only (never phone, email, or reg certificates)
  await pubRef.set({
    name: after.name,
    specialization: after.specialization,
    qualifications: after.qualifications || [],
    experienceYears: after.experienceYears || 0,
    hospitalId: after.hospitalId || 'private',
    hospitalName: after.hospitalName || 'Private Clinic',
    consultationFee: after.consultationFee || 0,
    currency: after.currency || 'INR',
    languages: after.languages || ['English'],
    bio: after.bio || '',
    photoURL: after.photoURL || '',
    availability: after.availability || {},
    schedule: after.schedule || {},
    leaveDates: after.leaveDates || [],
    videoConsultation: Boolean(after.videoConsultation),
    location: after.location || {},
    isVerified: true,
    status: 'active'
  }, { merge: true });
});

exports.syncPublicHospital = onDocumentWritten('hospitals/{hospitalId}', async (event) => {
  const after = event.data?.after?.data();
  const pubRef = db.collection('publicHospitals').doc(event.params.hospitalId);
  if (!after || !after.isVerified || after.status !== 'approved') {
    await pubRef.delete().catch(() => {});
    return;
  }
  await pubRef.set({
    name: after.name,
    type: after.type,
    imageURL: after.imageURL || '',
    address: after.address,
    city: after.city,
    area: after.area,
    location: after.location || {},
    facilities: after.facilities || [],
    departments: after.departments || [],
    openingTime: after.openingTime || '08:00',
    closingTime: after.closingTime || '22:00',
    is24x7: Boolean(after.is24x7),
    phone: after.phone || '',
    emergencyPhone: after.emergencyPhone || after.phone || '',
    status: 'approved',
    isVerified: true
  }, { merge: true });
});

// ---------- 8. STATS AGGREGATION & BACKFILL ----------
exports.backfillStats = onCall(async (request) => {
  requireRole(request, ['admin']);
  const [usersSnap, hospSnap, docSnap, aptSnap, reqSnap] = await Promise.all([
    db.collection('users').count().get(),
    db.collection('publicHospitals').count().get(),
    db.collection('publicDoctors').count().get(),
    db.collection('appointments').count().get(),
    db.collection('requests').count().get()
  ]);

  const summary = {
    totalUsers: usersSnap.data().count,
    totalHospitals: hospSnap.data().count,
    totalDoctors: docSnap.data().count,
    totalAppointments: aptSnap.data().count,
    totalRequests: reqSnap.data().count,
    updatedAt: FieldValue.serverTimestamp()
  };

  await db.collection('stats').doc('overview').set(summary, { merge: true });
  return summary;
});

// ---------- 9. SURPRISE ADD-ON: DOCTOR UNAVAILABILITY, RESCHEDULE & COMMAND CENTRE ----------
function isDateInRangeServer(dateStr, startDate, endDate, scope) {
  if (scope === 'indefinite') return dateStr >= startDate;
  return dateStr >= startDate && dateStr <= (endDate || startDate);
}

function isTimeInWindowServer(timeSlot, startTime, endTime) {
  if (!startTime || !endTime) return true;
  return timeSlot >= startTime && timeSlot <= endTime;
}

exports.markDoctorUnavailable = onCall(async (request) => {
  const auth = requireAuth(request);
  const { doctorId, scope = 'single', startDate, endDate, startTime = '', endTime = '', reasonCode = 'unexpected_unavailability' } = request.data || {};
  if (!doctorId || !startDate) throw new HttpsError('invalid-argument', 'Doctor ID and startDate are required.');

  const docRef = db.collection('doctors').doc(doctorId);
  const docSnap = await docRef.get();
  if (!docSnap.exists) throw new HttpsError('not-found', 'Doctor not found.');
  const doctor = docSnap.data();

  const callerRole = auth.token?.role;
  const isAllowed = callerRole === 'admin' ||
    (callerRole === 'doctor' && auth.uid === doctorId) ||
    ((callerRole === 'hospital_admin' || (callerRole === 'hospital_staff' && auth.token?.staffType === 'receptionist')) && auth.token?.hospitalId === doctor.hospitalId);
  if (!isAllowed) throw new HttpsError('permission-denied', 'Not authorized to mark this doctor unavailable.');

  const effEnd = scope === 'single' ? startDate : (endDate || startDate);
  const unavailRef = docRef.collection('unavailability').doc();

  await unavailRef.set({
    startDate,
    endDate: effEnd,
    scope,
    startTime: startTime || null,
    endTime: endTime || null,
    reasonCode,
    status: 'active',
    createdBy: auth.uid,
    createdAt: FieldValue.serverTimestamp(),
    affectedCount: 0
  });

  // Fetch active appointments for doctor and transition idempotently in chunked batches
  const aptSnap = await db.collection('appointments')
    .where('doctorId', '==', doctorId)
    .where('status', 'in', ['Pending', 'Confirmed'])
    .get();

  const affectedApts = aptSnap.docs.filter((d) => {
    const a = d.data();
    return isDateInRangeServer(a.date, startDate, effEnd, scope) && isTimeInWindowServer(a.timeSlot, startTime, endTime);
  });

  const batch = db.batch();
  const affectedIds = [];

  // Block slots + mark affected appointments
  for (const dSnap of affectedApts) {
    const a = dSnap.data();
    affectedIds.push(dSnap.id);
    const slotDocId = `${doctorId}_${String(a.date).replace(/-/g, '')}_${String(a.timeSlot).replace(':', '')}`;
    batch.set(db.collection('slots').doc(slotDocId), {
      doctorId,
      date: a.date,
      timeSlot: a.timeSlot,
      blocked: true,
      blockedBy: unavailRef.id,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });

    batch.update(dSnap.ref, {
      previousStatus: a.status,
      status: 'needs_rescheduling',
      disruptedAt: FieldValue.serverTimestamp(),
      disruptionId: unavailRef.id,
      originalSlot: a.originalSlot || { date: a.date, timeSlot: a.timeSlot, doctorId, doctorName: doctor.name },
      updatedAt: FieldValue.serverTimestamp()
    });

    const notifRef = db.collection('notifications').doc();
    batch.set(notifRef, {
      userId: a.patientId,
      type: 'doctor_unavailable',
      title: 'Appointment needs a new time',
      body: `We’re sorry, ${doctor.name} is unexpectedly unavailable on ${a.date}. Please choose another doctor or time, or cancel with no penalty.`,
      appointmentId: dSnap.id,
      read: false,
      createdAt: FieldValue.serverTimestamp()
    });
  }

  batch.update(unavailRef, { affectedCount: affectedIds.length });
  batch.update(docRef, { 'availability.status': 'Temporarily unavailable', updatedAt: FieldValue.serverTimestamp() });
  await batch.commit();

  await writeAuditLog({
    actorId: auth.uid,
    actorRole: callerRole,
    action: 'doctor.marked_unavailable',
    collection: 'doctors',
    recordId: doctorId,
    hospitalId: doctor.hospitalId || null,
    summary: `Marked ${doctor.name} unavailable (${startDate} to ${effEnd}). Affected ${affectedIds.length} booking(s).`
  });

  return { unavailabilityId: unavailRef.id, affectedCount: affectedIds.length, affectedIds };
});

exports.restoreDoctorAvailability = onCall(async (request) => {
  const auth = requireAuth(request);
  const { doctorId, unavailabilityId = null, restoreAppointments = true } = request.data || {};
  const docRef = db.collection('doctors').doc(doctorId);
  const docSnap = await docRef.get();
  if (!docSnap.exists) throw new HttpsError('not-found', 'Doctor not found.');
  const doctor = docSnap.data();

  const callerRole = auth.token?.role;
  const isAllowed = callerRole === 'admin' ||
    (callerRole === 'doctor' && auth.uid === doctorId) ||
    (callerRole === 'hospital_admin' && auth.token?.hospitalId === doctor.hospitalId);
  if (!isAllowed) throw new HttpsError('permission-denied', 'Not authorized.');

  const batch = db.batch();
  if (unavailabilityId) {
    batch.update(docRef.collection('unavailability').doc(unavailabilityId), { status: 'ended', endedAt: FieldValue.serverTimestamp() });
  }
  batch.update(docRef, { 'availability.status': 'Available today', updatedAt: FieldValue.serverTimestamp() });

  // Unblock slots that are not booked
  const blockedSnap = await db.collection('slots').where('doctorId', '==', doctorId).where('blocked', '==', true).get();
  blockedSnap.docs.forEach((s) => {
    if (s.data().status !== 'booked') batch.delete(s.ref);
  });

  let restoredCount = 0;
  if (restoreAppointments) {
    const disSnap = await db.collection('appointments').where('doctorId', '==', doctorId).where('status', '==', 'needs_rescheduling').get();
    disSnap.docs.forEach((dSnap) => {
      const a = dSnap.data();
      batch.update(dSnap.ref, {
        status: a.previousStatus || 'Confirmed',
        needsAttention: false,
        attentionReason: null,
        restoredAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
      const notifRef = db.collection('notifications').doc();
      batch.set(notifRef, {
        userId: a.patientId,
        type: 'action_needed',
        title: `${doctor.name} is available again`,
        body: `Good news, ${doctor.name} is available again. Your original appointment on ${a.date} at ${a.timeSlot} is restored.`,
        appointmentId: dSnap.id,
        read: false,
        createdAt: FieldValue.serverTimestamp()
      });
      restoredCount++;
    });
  }

  await batch.commit();
  await writeAuditLog({
    actorId: auth.uid,
    actorRole: callerRole,
    action: 'doctor.available_again',
    collection: 'doctors',
    recordId: doctorId,
    hospitalId: doctor.hospitalId || null,
    summary: `Restored ${doctor.name} availability (${restoredCount} unresolved booking(s) restored).`
  });
  return { restoredCount };
});

exports.rescheduleAppointment = onCall(async (request) => {
  const auth = requireAuth(request);
  const { appointmentId, targetDoctorId, newDate, newTimeSlot, mode = 'in-person' } = request.data || {};
  if (!appointmentId || !targetDoctorId || !newDate || !newTimeSlot) {
    throw new HttpsError('invalid-argument', 'Missing reschedule details.');
  }

  const oldRef = db.collection('appointments').doc(appointmentId);
  const newRef = db.collection('appointments').doc();
  const targetDocRef = db.collection('publicDoctors').doc(targetDoctorId);
  const newSlotId = `${targetDoctorId}_${String(newDate).replace(/-/g, '')}_${String(newTimeSlot).replace(':', '')}`;
  const newSlotRef = db.collection('slots').doc(newSlotId);

  await db.runTransaction(async (tx) => {
    const [oldSnap, docSnap, slotSnap] = await Promise.all([tx.get(oldRef), tx.get(targetDocRef), tx.get(newSlotRef)]);
    if (!oldSnap.exists) throw new HttpsError('not-found', 'Original appointment not found.');
    const oldApt = oldSnap.data();

    const callerRole = auth.token?.role;
    const isReceptionist = callerRole === 'hospital_staff' && auth.token?.staffType === 'receptionist' && auth.token?.hospitalId === oldApt.hospitalId;
    const isHospAdmin = callerRole === 'hospital_admin' && auth.token?.hospitalId === oldApt.hospitalId;
    if (oldApt.patientId !== auth.uid && !isReceptionist && !isHospAdmin && callerRole !== 'admin') {
      throw new HttpsError('permission-denied', 'You can only reschedule your own appointments.');
    }
    if (oldApt.status === 'rescheduled') {
      throw new HttpsError('already-exists', 'This appointment has already been rescheduled.');
    }
    if (!['needs_rescheduling', 'Confirmed', 'Pending'].includes(oldApt.status)) {
      throw new HttpsError('failed-precondition', 'Appointment cannot be rescheduled in its current state.');
    }
    if (!docSnap.exists || !docSnap.data().isVerified || docSnap.data().status !== 'active') {
      throw new HttpsError('failed-precondition', 'Target doctor is unavailable.');
    }
    if (slotSnap.exists && (slotSnap.data().status === 'booked' || slotSnap.data().blocked === true)) {
      throw new HttpsError('already-exists', 'Sorry, someone just booked that time. Please pick another.');
    }

    const targetDoc = docSnap.data();
    tx.set(newSlotRef, {
      doctorId: targetDoctorId,
      date: newDate,
      timeSlot: newTimeSlot,
      status: 'booked',
      appointmentId: newRef.id,
      createdAt: FieldValue.serverTimestamp()
    });

    tx.set(newRef, {
      patientId: oldApt.patientId,
      patientName: oldApt.patientName || '',
      doctorId: targetDoctorId,
      doctorName: targetDoc.name,
      hospitalId: targetDoc.hospitalId || null,
      hospitalName: targetDoc.hospitalName || 'Private Clinic',
      date: newDate,
      timeSlot: newTimeSlot,
      reason: oldApt.reason || '',
      mode: mode === 'video' ? 'video' : 'in-person',
      fee: targetDoc.consultationFee || 0,
      status: 'Confirmed',
      rescheduledFrom: appointmentId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    // Close old booking atomically; keep unavailable doctor's slot blocked
    tx.update(oldRef, {
      status: 'rescheduled',
      rescheduledTo: newRef.id,
      needsAttention: false,
      updatedAt: FieldValue.serverTimestamp()
    });
  });

  await writeAuditLog({
    actorId: auth.uid,
    actorRole: auth.token?.role || 'patient',
    action: 'appointment.rescheduled',
    collection: 'appointments',
    recordId: newRef.id,
    summary: `Rescheduled appointment ${appointmentId} -> ${newRef.id}`
  });

  return { oldAppointmentId: appointmentId, newAppointmentId: newRef.id, status: 'Confirmed' };
});

exports.nudgeDisruptedPatients = onCall(async (request) => {
  const auth = requireRole(request, ['doctor', 'hospital_admin', 'admin']);
  const { doctorId } = request.data || {};
  const snap = await db.collection('appointments').where('doctorId', '==', doctorId).where('status', '==', 'needs_rescheduling').get();
  const batch = db.batch();
  snap.docs.forEach((d) => {
    const a = d.data();
    batch.set(db.collection('notifications').doc(), {
      userId: a.patientId,
      type: 'action_needed',
      title: 'Reminder: Please pick a new appointment time',
      body: `Your appointment with ${a.doctorName} on ${a.date} still needs rescheduling.`,
      appointmentId: d.id,
      read: false,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  await batch.commit();
  return { nudgedCount: snap.size };
});

exports.joinWaitlist = onCall(async (request) => {
  const auth = requireAuth(request);
  const { appointmentId, note = '' } = request.data || {};
  const aptRef = db.collection('appointments').doc(appointmentId);
  const snap = await aptRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Appointment not found.');
  if (snap.data().patientId !== auth.uid && auth.token?.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Not authorized.');
  }
  await aptRef.update({
    needsAttention: true,
    attentionReason: 'No alternative available — patient joined priority waitlist',
    waitlistJoined: true,
    updatedAt: FieldValue.serverTimestamp()
  });
  await db.collection('waitlist').add({
    appointmentId,
    patientId: auth.uid,
    doctorId: snap.data().doctorId,
    hospitalId: snap.data().hospitalId || null,
    note: String(note).slice(0, 300),
    createdAt: FieldValue.serverTimestamp()
  });
  return { appointmentId, waitlisted: true };
});

exports.flagAttentionItems = onDocumentWritten('appointments/{aptId}', async (event) => {
  const after = event.data?.after?.data();
  if (!after || after.status !== 'needs_rescheduling' || after.needsAttention) return;
  const aptDt = new Date(`${after.date}T${after.timeSlot || '10:00'}:00`).getTime();
  if (aptDt - Date.now() <= 24 * 3600000) {
    await event.data.after.ref.update({
      needsAttention: true,
      attentionReason: 'Disrupted appointment under 24 hours away awaiting patient response'
    });
  }
});

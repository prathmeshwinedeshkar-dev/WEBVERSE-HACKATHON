/**
 * MEDORA — Feature A: Unexpected Doctor Unavailability Service
 * Handles provider marking unavailable, previewing affected bookings,
 * slot blocking, partial-day & overlapping windows, notifications,
 * throttled patient nudges, and "Doctor available again" restoration.
 */

import { db, functions, isFirebaseConfigured } from '../firebase/firebase-config.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js';
import { collection, getDocs, query, where } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { getCurrentUser } from './auth-service.js';
import { loadDemoDB, saveDemoDB, addDemoAudit } from './data-service.js';

const NUDGE_THROTTLE_KEY = 'medora_nudge_throttle_v1';

function isTimeInWindow(timeSlot, startTime, endTime) {
  if (!startTime || !endTime) return true;
  return timeSlot >= startTime && timeSlot <= endTime;
}

function isDateInRange(dateStr, startDate, endDate, scope) {
  if (scope === 'indefinite') return dateStr >= startDate;
  return dateStr >= startDate && dateStr <= (endDate || startDate);
}

function generateSlotTimes(doctor) {
  const startStr = doctor?.schedule?.start || '09:00';
  const endStr = doctor?.schedule?.end || '17:00';
  const step = Number(doctor?.schedule?.slotMinutes || 20);
  const [sh, sm] = startStr.split(':').map(Number);
  const [eh, em] = endStr.split(':').map(Number);
  let cur = sh * 60 + sm;
  const end = eh * 60 + em;
  const times = [];
  while (cur + step <= end) {
    times.push(`${String(Math.floor(cur / 60)).padStart(2, '0')}:${String(cur % 60).padStart(2, '0')}`);
    cur += step;
  }
  return times;
}

function enumerateDates(startDate, endDate, scope) {
  const dates = [];
  const start = new Date(`${startDate}T00:00:00`);
  const end = scope === 'indefinite'
    ? new Date(start.getTime() + 7 * 86400000)
    : new Date(`${(endDate || startDate)}T00:00:00`);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    dates.push(d.toISOString().split('T')[0]);
  }
  return dates;
}

function verifyProviderScope(user, doctor) {
  if (!user) throw new Error('Authentication required.');
  if (user.role === 'admin') return;
  if (user.role === 'doctor' && user.uid === doctor.id) return;
  if ((user.role === 'hospital_admin' || (user.role === 'hospital_staff' && user.staffType === 'receptionist')) && user.hospitalId === doctor.hospitalId) {
    return;
  }
  throw new Error('PERMISSION_DENIED: You can only manage availability for yourself or doctors in your own hospital.');
}

export const UnavailabilityService = {
  /** Preview affected appointments before confirming unavailability. */
  async previewAffected({ doctorId, scope = 'single', startDate, endDate, startTime = '', endTime = '' }) {
    const d = loadDemoDB();
    const doctor = d.doctors.find((x) => x.id === doctorId);
    const affected = d.appointments.filter((a) =>
      a.doctorId === doctorId &&
      ['Pending', 'Confirmed'].includes(a.status) &&
      isDateInRange(a.date, startDate, endDate, scope) &&
      isTimeInWindow(a.timeSlot, startTime, endTime)
    );
    const uniquePatients = new Set(affected.map((a) => a.patientId));
    return {
      doctor,
      affectedAppointments: affected,
      affectedCount: affected.length,
      patientCount: uniquePatients.size
    };
  },

  /** Mark doctor unavailable (Cloud Function transaction or Demo Mode atomic equivalent). */
  async markDoctorUnavailable({ doctorId, scope = 'single', startDate, endDate, startTime = '', endTime = '', reasonCode = 'unexpected_unavailability' }) {
    const user = getCurrentUser();
    if (isFirebaseConfigured()) {
      const fn = httpsCallable(functions, 'markDoctorUnavailable');
      return (await fn({ doctorId, scope, startDate, endDate, startTime, endTime, reasonCode })).data;
    }

    const d = loadDemoDB();
    const doctor = d.doctors.find((x) => x.id === doctorId);
    if (!doctor) throw new Error('Doctor not found.');
    verifyProviderScope(user, doctor);

    const effEnd = scope === 'single' ? startDate : (endDate || startDate);
    // Merge cleanly with any overlapping active unavailability to avoid duplicate notifications/counts
    let existing = d.unavailability.find((u) =>
      u.doctorId === doctorId && u.status === 'active' &&
      !(effEnd < u.startDate || startDate > u.endDate)
    );

    const disruptionId = existing ? existing.id : 'unavail-' + Date.now();
    if (existing) {
      existing.startDate = startDate < existing.startDate ? startDate : existing.startDate;
      existing.endDate = effEnd > existing.endDate ? effEnd : existing.endDate;
      existing.scope = scope === 'indefinite' ? 'indefinite' : existing.scope;
      existing.updatedAt = new Date().toISOString();
    } else {
      existing = {
        id: disruptionId,
        doctorId,
        doctorName: doctor.name,
        hospitalId: doctor.hospitalId,
        specialty: doctor.specialization,
        scope,
        startDate,
        endDate: effEnd,
        startTime: startTime || null,
        endTime: endTime || null,
        reasonCode,
        status: 'active',
        createdBy: user.uid,
        createdAt: new Date().toISOString(),
        affectedCount: 0
      };
      d.unavailability.unshift(existing);
    }

    // Block all slots inside the unavailability window
    const dates = enumerateDates(startDate, effEnd, scope);
    const slotTimes = generateSlotTimes(doctor);
    dates.forEach((dt) => {
      slotTimes.forEach((tm) => {
        if (isTimeInWindow(tm, startTime, endTime)) {
          const slotKey = `${doctorId}_${dt.replace(/-/g, '')}_${tm.replace(':', '')}`;
          d.blockedSlots[slotKey] = {
            doctorId,
            date: dt,
            timeSlot: tm,
            blocked: true,
            blockedBy: disruptionId
          };
        }
      });
    });

    // Check if specialty has other active verified doctors available
    const sameSpecialtyAltCount = d.doctors.filter((other) =>
      other.id !== doctorId &&
      other.specialization === doctor.specialization &&
      other.isVerified &&
      other.status === 'active' &&
      !(other.availability?.status || '').toLowerCase().includes('unavailable')
    ).length;

    // Identify & transition active bookings (idempotent: skips already needs_rescheduling)
    const affectedIds = [];
    const todayStr = new Date().toISOString().split('T')[0];
    d.appointments.forEach((apt) => {
      if (
        apt.doctorId === doctorId &&
        ['Pending', 'Confirmed'].includes(apt.status) &&
        isDateInRange(apt.date, startDate, effEnd, scope) &&
        isTimeInWindow(apt.timeSlot, startTime, endTime)
      ) {
        apt.previousStatus = apt.status;
        apt.status = 'needs_rescheduling';
        apt.disruptedAt = new Date().toISOString();
        apt.disruptionId = disruptionId;
        apt.originalSlot = apt.originalSlot || {
          date: apt.date,
          timeSlot: apt.timeSlot,
          doctorId: apt.doctorId,
          doctorName: apt.doctorName,
          hospitalName: apt.hospitalName
        };
        if (sameSpecialtyAltCount === 0) {
          apt.needsAttention = true;
          apt.attentionReason = 'No alternative doctor or slot available in this specialty';
        }
        apt.updatedAt = new Date().toISOString();
        affectedIds.push(apt.id);

        // Privacy-safe in-app notification for affected patient
        d.notifications.unshift({
          id: 'notif-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          userId: apt.patientId,
          type: 'doctor_unavailable',
          title: 'Appointment needs a new time',
          body: `We’re sorry, ${doctor.name} is unexpectedly unavailable on ${apt.date}. Your appointment is paused — please pick another doctor or time, or cancel with no penalty.`,
          appointmentId: apt.id,
          read: false,
          createdAt: new Date().toISOString()
        });
      }
    });

    existing.affectedCount = (existing.affectedCount || 0) + affectedIds.length;
    if (dates.includes(todayStr) || scope === 'indefinite') {
      doctor.availability = { ...(doctor.availability || {}), status: 'Temporarily unavailable' };
    }

    if (affectedIds.length > 0) {
      d.notifications.unshift({
        id: 'notif-hosp-' + Date.now(),
        userId: doctor.hospitalId,
        type: 'action_needed',
        title: `${doctor.name} marked unavailable`,
        body: `${affectedIds.length} appointment(s) marked as Doctor unavailable, action needed.`,
        read: false,
        createdAt: new Date().toISOString()
      });
    }

    addDemoAudit(d, {
      action: 'doctor.marked_unavailable',
      collection: 'doctors',
      recordId: doctorId,
      hospitalId: doctor.hospitalId,
      summary: `Marked ${doctor.name} unavailable (${startDate} to ${effEnd}). Affected ${affectedIds.length} booking(s).`
    });

    saveDemoDB(d, 'unavailability');
    return { unavailabilityId: disruptionId, affectedCount: affectedIds.length, affectedIds };
  },

  /** "Doctor available again": reopens free blocked slots and restores unresolved bookings. */
  async restoreDoctorAvailability({ doctorId, unavailabilityId, restoreAppointments = true }) {
    const user = getCurrentUser();
    if (isFirebaseConfigured()) {
      const fn = httpsCallable(functions, 'restoreDoctorAvailability');
      return (await fn({ doctorId, unavailabilityId, restoreAppointments })).data;
    }

    const d = loadDemoDB();
    const doctor = d.doctors.find((x) => x.id === doctorId);
    if (!doctor) throw new Error('Doctor not found.');
    verifyProviderScope(user, doctor);

    const win = d.unavailability.find((u) => u.id === unavailabilityId || (u.doctorId === doctorId && u.status === 'active'));
    if (win) {
      win.status = 'ended';
      win.endedAt = new Date().toISOString();
    }

    // Reopen blocked slots tied to this unavailability window
    Object.keys(d.blockedSlots || {}).forEach((k) => {
      if (d.blockedSlots[k].doctorId === doctorId && (!win || d.blockedSlots[k].blockedBy === win.id)) {
        delete d.blockedSlots[k];
      }
    });

    doctor.availability = { ...(doctor.availability || {}), status: 'Available today' };

    let restoredCount = 0;
    if (restoreAppointments) {
      d.appointments.forEach((apt) => {
        // Never reverse appointments already rescheduled or cancelled
        if (apt.doctorId === doctorId && apt.status === 'needs_rescheduling' && (!win || apt.disruptionId === win.id)) {
          apt.status = apt.previousStatus || 'Confirmed';
          apt.needsAttention = false;
          apt.attentionReason = null;
          apt.restoredAt = new Date().toISOString();
          apt.updatedAt = new Date().toISOString();
          restoredCount++;

          d.notifications.unshift({
            id: 'notif-rest-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
            userId: apt.patientId,
            type: 'action_needed',
            title: `${doctor.name} is available again`,
            body: `Good news, ${doctor.name} is available again. Your original appointment on ${apt.date} at ${apt.timeSlot} is restored.`,
            appointmentId: apt.id,
            read: false,
            createdAt: new Date().toISOString()
          });
        }
      });
    }

    addDemoAudit(d, {
      action: 'doctor.available_again',
      collection: 'doctors',
      recordId: doctorId,
      hospitalId: doctor.hospitalId,
      summary: `Restored ${doctor.name} availability. Restored ${restoredCount} unresolved appointment(s).`
    });

    saveDemoDB(d, 'unavailability');
    return { restoredCount };
  },

  /** Throttled gentle reminder for patients who haven't acted on needs_rescheduling. */
  async nudgeDisruptedPatients(doctorId) {
    const lastMap = JSON.parse(localStorage.getItem(NUDGE_THROTTLE_KEY) || '{}');
    const last = lastMap[doctorId] || 0;
    if (Date.now() - last < 60000) {
      throw new Error('Patients were nudged recently. Please wait a minute before sending another reminder.');
    }

    if (isFirebaseConfigured()) {
      const fn = httpsCallable(functions, 'nudgeDisruptedPatients');
      const res = (await fn({ doctorId })).data;
      lastMap[doctorId] = Date.now();
      localStorage.setItem(NUDGE_THROTTLE_KEY, JSON.stringify(lastMap));
      return res;
    }

    const d = loadDemoDB();
    const pending = d.appointments.filter((a) => a.doctorId === doctorId && a.status === 'needs_rescheduling');
    pending.forEach((apt) => {
      d.notifications.unshift({
        id: 'notif-nudge-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        userId: apt.patientId,
        type: 'action_needed',
        title: 'Reminder: Please pick a new appointment time',
        body: `Your visit originally scheduled with ${apt.doctorName} on ${apt.date} still needs rescheduling or cancellation.`,
        appointmentId: apt.id,
        read: false,
        createdAt: new Date().toISOString()
      });
    });
    lastMap[doctorId] = Date.now();
    localStorage.setItem(NUDGE_THROTTLE_KEY, JSON.stringify(lastMap));
    saveDemoDB(d, 'notifications');
    return { nudgedCount: pending.length };
  },

  async getDisruptionsOverview({ doctorId = null, hospitalId = null } = {}) {
    if (isFirebaseConfigured()) {
      const constraints = [where('status', 'in', ['needs_rescheduling', 'rescheduled', 'Cancelled'])];
      if (doctorId) constraints.push(where('doctorId', '==', doctorId));
      if (hospitalId) constraints.push(where('hospitalId', '==', hospitalId));
      const snap = await getDocs(query(collection(db, 'appointments'), ...constraints));
      const appointments = snap.docs.map((s) => ({ id: s.id, ...s.data() }));
      return { appointments, activeWindows: [] };
    }
    const d = loadDemoDB();
    const appointments = d.appointments.filter((a) => {
      if (doctorId && a.doctorId !== doctorId) return false;
      if (hospitalId && a.hospitalId !== hospitalId) return false;
      return ['needs_rescheduling', 'rescheduled'].includes(a.status) || (a.status === 'Cancelled' && a.reason === 'doctor_unavailable');
    });
    const activeWindows = (d.unavailability || []).filter((u) =>
      u.status === 'active' &&
      (!doctorId || u.doctorId === doctorId) &&
      (!hospitalId || u.hospitalId === hospitalId)
    );
    return { appointments, activeWindows };
  }
};

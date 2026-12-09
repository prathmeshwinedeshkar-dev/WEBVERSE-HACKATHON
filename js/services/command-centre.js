/**
 * MEDORA — Feature B: Wakanda Medical Response System (Command Centre Service)
 * Computes live healthcare strain metrics, deterministic System Status,
 * and transparent rule-based Administrative Attention Queue.
 */

import { db, isFirebaseConfigured } from '../firebase/firebase-config.js';
import { collection, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { DataService, loadDemoDB, subscribeRealtimeSync } from './data-service.js';
import { registerListener } from './auth-service.js';

export const COMMAND_CENTRE_RULES = {
  imminentHoursThreshold: 24,
  urgentRequestWaitMinutes: 20,
  volunteerShortageMinRequests: 4,
  volunteerShortageMinVolunteers: 5,
  largeDisruptionThreshold: 3
};

export function computeCommandCentreSnapshot(raw, { hospitalId = null } = {}) {
  const doctors = (raw.doctors || []).filter((d) => !hospitalId || d.hospitalId === hospitalId);
  const appointments = (raw.appointments || []).filter((a) => !hospitalId || a.hospitalId === hospitalId);
  const unavailability = (raw.unavailability || []).filter((u) => u.status === 'active' && (!hospitalId || u.hospitalId === hospitalId));
  const requests = (raw.requests || []).filter((r) => ['Submitted', 'Under Review', 'Accepted'].includes(r.status));
  const volunteers = (raw.volunteers || []);

  const availableDoctors = doctors.filter((d) => d.isVerified && d.status === 'active' && !(d.availability?.status || '').toLowerCase().includes('unavailable'));
  const unavailableDoctors = doctors.filter((d) => (d.availability?.status || '').toLowerCase().includes('unavailable') || unavailability.some((u) => u.doctorId === d.id));

  const needsRescheduling = appointments.filter((a) => a.status === 'needs_rescheduling');
  const rescheduled = appointments.filter((a) => a.status === 'rescheduled');
  const cancelledDisrupted = appointments.filter((a) => a.status === 'Cancelled' && a.reason === 'doctor_unavailable');

  const availableVolunteers = volunteers.filter((v) => v.availability === 'Available');

  const attentionQueue = [];
  const nowMs = Date.now();
  const todayStr = new Date().toISOString().split('T')[0];

  // Rule 1 & 2: Unresolved disrupted appointments (< 24h away or no alternative)
  needsRescheduling.forEach((apt) => {
    const aptDt = new Date(`${apt.date}T${apt.timeSlot || '10:00'}:00`).getTime();
    const hoursAway = (aptDt - nowMs) / 3600000;
    if (apt.needsAttention) {
      attentionQueue.push({
        id: `att-noalt-${apt.id}`,
        severity: 'high',
        flag: 'No alternative doctor or slot',
        summary: `${apt.doctorName} (${apt.date} ${apt.timeSlot}) — ${hospitalId ? apt.patientName : '1 patient'} waiting`,
        whyFlagged: apt.attentionReason || 'No other verified doctor in this specialty has open slots.',
        since: apt.disruptedAt || apt.updatedAt,
        actionType: 'waitlist',
        actionLabel: 'Review Waitlist & Reassign',
        doctorId: apt.doctorId,
        appointmentId: apt.id,
        hospitalId: apt.hospitalId
      });
    } else if (hoursAway <= COMMAND_CENTRE_RULES.imminentHoursThreshold) {
      attentionQueue.push({
        id: `att-imm-${apt.id}`,
        severity: 'high',
        flag: 'Patient hasn’t rescheduled',
        summary: `Imminent visit (${apt.date} ${apt.timeSlot}) with ${apt.doctorName}`,
        whyFlagged: `Original slot is under ${COMMAND_CENTRE_RULES.imminentHoursThreshold} hours away and status is still "Doctor unavailable, action needed".`,
        since: apt.disruptedAt || apt.updatedAt,
        actionType: 'nudge',
        actionLabel: 'Nudge Patient',
        doctorId: apt.doctorId,
        appointmentId: apt.id,
        hospitalId: apt.hospitalId
      });
    }
  });

  // Rule 3: Specialty has no available doctor today but has booked appointments
  const bySpecialty = new Map();
  doctors.forEach((d) => {
    if (!bySpecialty.has(d.specialization)) bySpecialty.set(d.specialization, []);
    bySpecialty.get(d.specialization).push(d);
  });
  bySpecialty.forEach((specDocs, spec) => {
    const anyAvail = specDocs.some((d) => !(d.availability?.status || '').toLowerCase().includes('unavailable'));
    const activeTodayOrAffected = appointments.some((a) =>
      specDocs.some((sd) => sd.id === a.doctorId) &&
      (a.date === todayStr || a.status === 'needs_rescheduling') &&
      ['Pending', 'Confirmed', 'needs_rescheduling'].includes(a.status)
    );
    if (!anyAvail && activeTodayOrAffected) {
      attentionQueue.push({
        id: `att-spec-${spec}`,
        severity: 'high',
        flag: 'Specialty uncovered',
        summary: `${spec} has 0 available doctors today`,
        whyFlagged: `All ${spec} doctors in this view are unavailable while appointments exist.`,
        since: new Date().toISOString(),
        actionType: 'restore',
        actionLabel: 'Manage Doctor Availability',
        doctorId: specDocs[0].id,
        hospitalId: specDocs[0].hospitalId
      });
    }
  });

  // Rule 4: Critical or urgent medical assistance request pending > N minutes (platform-wide view)
  if (!hospitalId) {
    requests.forEach((req) => {
      if (['critical', 'urgent'].includes(req.priority) && req.status === 'Submitted') {
        const waitMins = Math.round((nowMs - new Date(req.createdAt).getTime()) / 60000);
        if (waitMins >= COMMAND_CENTRE_RULES.urgentRequestWaitMinutes) {
          attentionQueue.push({
            id: `att-req-${req.id}`,
            severity: 'high',
            flag: 'Urgent request waiting',
            summary: `${req.type.toUpperCase()}: ${req.title} (${req.approxLocation?.area || 'Pune'})`,
            whyFlagged: `${req.priority.toUpperCase()} request waiting ${waitMins} mins (threshold: ${COMMAND_CENTRE_RULES.urgentRequestWaitMinutes} mins).`,
            since: req.createdAt,
            actionType: 'assign_volunteer',
            actionLabel: req.type === 'volunteer' ? 'Assign Volunteer' : 'Open Assistance Tracker',
            requestId: req.id,
            requestType: req.type
          });
        }
      }
    });

    // Rule 5: Volunteer shortage
    const openVolReqs = requests.filter((r) => r.status === 'Submitted').length;
    if (openVolReqs >= COMMAND_CENTRE_RULES.volunteerShortageMinRequests && availableVolunteers.length < COMMAND_CENTRE_RULES.volunteerShortageMinVolunteers) {
      attentionQueue.push({
        id: 'att-vol-shortage',
        severity: 'medium',
        flag: 'Volunteer shortage',
        summary: `${openVolReqs} open requests vs ${availableVolunteers.length} available volunteers`,
        whyFlagged: `Open requests >= ${COMMAND_CENTRE_RULES.volunteerShortageMinRequests} while available volunteers < ${COMMAND_CENTRE_RULES.volunteerShortageMinVolunteers}.`,
        since: new Date().toISOString(),
        actionType: 'open_emergency',
        actionLabel: 'View Volunteer Hub'
      });
    }
  }

  // Rule 6: Large disruption (>= N appointments)
  unavailability.forEach((u) => {
    if ((u.affectedCount || 0) >= COMMAND_CENTRE_RULES.largeDisruptionThreshold) {
      attentionQueue.push({
        id: `att-large-${u.id}`,
        severity: 'medium',
        flag: 'Large disruption',
        summary: `${u.doctorName} unavailability affects ${u.affectedCount} bookings`,
        whyFlagged: `Single unavailability affected ${u.affectedCount} or more appointments (threshold: ${COMMAND_CENTRE_RULES.largeDisruptionThreshold}).`,
        since: u.createdAt,
        actionType: 'nudge',
        actionLabel: 'Nudge Unresolved Patients',
        doctorId: u.doctorId,
        hospitalId: u.hospitalId
      });
    }
  });

  // Sort high severity first
  attentionQueue.sort((a, b) => (a.severity === 'high' ? 0 : 1) - (b.severity === 'high' ? 0 : 1));

  // Deterministic System Status
  const highCount = attentionQueue.filter((i) => i.severity === 'high').length;
  let systemStatus = {
    level: 'Stable',
    badgeClass: 'badge--success',
    icon: 'fa-circle-check',
    explanation: 'All specialties covered and disrupted bookings are within normal response limits.'
  };
  if (highCount >= 3 || needsRescheduling.length >= 4) {
    systemStatus = {
      level: 'Critical',
      badgeClass: 'badge--danger',
      icon: 'fa-circle-exclamation',
      explanation: `${highCount} high-severity attention item(s) and ${needsRescheduling.length} unresolved disrupted appointment(s) need immediate coordination.`
    };
  } else if (highCount >= 1 || attentionQueue.length >= 2 || needsRescheduling.length >= 1) {
    systemStatus = {
      level: 'Strained',
      badgeClass: 'badge--warning',
      icon: 'fa-triangle-exclamation',
      explanation: `${attentionQueue.length} situation(s) flagged for review (${needsRescheduling.length} appointment(s) awaiting reschedule).`
    };
  }

  return {
    availableDoctors,
    unavailableDoctors,
    disrupted: {
      needsRescheduling,
      rescheduled,
      cancelledDisrupted,
      unresolvedCount: needsRescheduling.length,
      totalCount: needsRescheduling.length + rescheduled.length + cancelledDisrupted.length
    },
    pendingRequests: requests,
    availableVolunteers,
    allVolunteers: volunteers,
    attentionQueue,
    systemStatus,
    updatedAt: new Date().toISOString()
  };
}

export const CommandCentreService = {
  async getSnapshot({ hospitalId = null } = {}) {
    if (!isFirebaseConfigured()) {
      return computeCommandCentreSnapshot(loadDemoDB(), { hospitalId });
    }
    const [docRes, reqRes, volRes] = await Promise.all([
      DataService.getVerifiedDoctors(),
      DataService.getPublicRequests(),
      DataService.getVolunteers()
    ]);
    const appointments = hospitalId
      ? await DataService.getUserAppointments('hospital_admin', null, hospitalId)
      : (await DataService.getAdminOverview()).appointments;
    return computeCommandCentreSnapshot({
      doctors: docRes.items,
      appointments,
      requests: reqRes.items,
      volunteers: volRes.items,
      unavailability: []
    }, { hospitalId });
  },

  /** Real-time live subscription (Firestore onSnapshot or cross-tab BroadcastChannel). */
  subscribe({ hospitalId = null, onUpdate, onError }) {
    const emit = async () => {
      try {
        const snap = await CommandCentreService.getSnapshot({ hospitalId });
        onUpdate(snap);
      } catch (err) {
        if (onError) onError(err);
      }
    };

    emit();

    if (!isFirebaseConfigured()) {
      const unsubSync = subscribeRealtimeSync(() => emit());
      return registerListener(unsubSync);
    }

    const unsubs = [
      onSnapshot(collection(db, 'appointments'), () => emit(), (e) => onError?.(e)),
      onSnapshot(collection(db, 'publicDoctors'), () => emit(), (e) => onError?.(e)),
      onSnapshot(collection(db, 'publicUrgentRequests'), () => emit(), (e) => onError?.(e))
    ];
    return registerListener(() => unsubs.forEach((u) => u()));
  }
};

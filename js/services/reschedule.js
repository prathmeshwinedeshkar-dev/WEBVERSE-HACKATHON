/**
 * MEDORA — Feature A: Alternative Discovery & Transaction-Safe Rescheduling Service
 * Ranks alternative doctors/slots fairly (closeness to original time, same hospital,
 * same fee band) and prevents leaving the old booking active or double-booking.
 */

import { functions, isFirebaseConfigured } from '../firebase/firebase-config.js';
import { httpsCallable } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js';
import { getCurrentUser } from './auth-service.js';
import { loadDemoDB, saveDemoDB, addDemoAudit } from './data-service.js';

function timeToMinutes(hhmm = '10:00') {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function generateFreeSlotsForDoctorOnDate(d, doctor, dateStr) {
  if ((doctor.leaveDates || []).includes(dateStr)) return [];
  const startStr = doctor.schedule?.start || '09:00';
  const endStr = doctor.schedule?.end || '17:00';
  const step = Number(doctor.schedule?.slotMinutes || 20);
  const startMin = timeToMinutes(startStr);
  const endMin = timeToMinutes(endStr);

  const now = new Date();
  const isToday = dateStr === now.toISOString().split('T')[0];
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const slots = [];
  for (let cur = startMin; cur + step <= endMin; cur += step) {
    if (isToday && cur <= nowMin) continue;
    const tm = `${String(Math.floor(cur / 60)).padStart(2, '0')}:${String(cur % 60).padStart(2, '0')}`;
    const slotKey = `${doctor.id}_${dateStr.replace(/-/g, '')}_${tm.replace(':', '')}`;
    if (d.blockedSlots?.[slotKey]?.blocked) continue;
    const booked = d.appointments.some(
      (a) => a.doctorId === doctor.id && a.date === dateStr && a.timeSlot === tm && !['Cancelled', 'Rejected', 'rescheduled', 'needs_rescheduling'].includes(a.status)
    );
    if (!booked) slots.push(tm);
  }
  return slots;
}

export const RescheduleService = {
  /** Rank fair alternative slots for a disrupted appointment. */
  async findFairAlternatives(appointment) {
    const d = loadDemoDB();
    const origDoctor = d.doctors.find((x) => x.id === appointment.doctorId);
    const specialty = origDoctor?.specialization || 'Cardiology';
    const origTimeMin = timeToMinutes(appointment.originalSlot?.timeSlot || appointment.timeSlot);
    const origFee = Number(appointment.fee || origDoctor?.consultationFee || 800);

    const candidateDates = [];
    for (let i = 0; i < 4; i++) {
      const dt = new Date(Date.now() + i * 86400000).toISOString().split('T')[0];
      candidateDates.push(dt);
    }

    // 1. Same doctor future dates (when available again)
    const sameDoctorOptions = [];
    if (origDoctor) {
      candidateDates.forEach((dt) => {
        const free = generateFreeSlotsForDoctorOnDate(d, origDoctor, dt);
        free.slice(0, 4).forEach((tm) => {
          sameDoctorOptions.push({
            doctor: origDoctor,
            date: dt,
            timeSlot: tm,
            reasons: ['Same doctor (next available)', Math.abs(timeToMinutes(tm) - origTimeMin) <= 60 ? 'Closest to your original time' : 'Available slot'],
            score: Math.abs(timeToMinutes(tm) - origTimeMin) + (dt === appointment.date ? 0 : 120)
          });
        });
      });
    }

    // 2. Other verified active doctors in the same specialty
    const otherDoctors = d.doctors.filter((docItem) =>
      docItem.id !== appointment.doctorId &&
      docItem.specialization === specialty &&
      docItem.isVerified &&
      docItem.status === 'active'
    );

    const otherOptions = [];
    otherDoctors.forEach((docItem) => {
      candidateDates.slice(0, 3).forEach((dt) => {
        const free = generateFreeSlotsForDoctorOnDate(d, docItem, dt);
        if (!free.length) return;
        // Pick slot closest to original time
        const sortedSlots = [...free].sort((a, b) => Math.abs(timeToMinutes(a) - origTimeMin) - Math.abs(timeToMinutes(b) - origTimeMin));
        const bestSlot = sortedSlots[0];
        const sameHospital = docItem.hospitalId === appointment.hospitalId;
        const similarFee = Math.abs(Number(docItem.consultationFee) - origFee) <= 150;
        const timeDiff = Math.abs(timeToMinutes(bestSlot) - origTimeMin);

        const reasons = [];
        if (sameHospital) reasons.push('Same hospital');
        if (timeDiff <= 60) reasons.push('Closest to your original time');
        if (similarFee) reasons.push('Same fee band');
        if (!reasons.length) reasons.push(`Verified ${specialty} specialist`);

        const score = (dt === appointment.date ? 0 : 150) + timeDiff + (sameHospital ? -80 : 40) + (similarFee ? -20 : 20);
        otherOptions.push({
          doctor: docItem,
          date: dt,
          timeSlot: bestSlot,
          allSlotsForDate: free.slice(0, 6),
          reasons,
          score
        });
      });
    });

    otherOptions.sort((a, b) => a.score - b.score);

    return {
      specialty,
      sameDoctorOptions: sameDoctorOptions.slice(0, 6),
      otherDoctorOptions: otherOptions.slice(0, 8),
      hasAnyAlternative: sameDoctorOptions.length > 0 || otherOptions.length > 0
    };
  },

  /** Transaction-safe reschedule: creates new booking, closes old as `rescheduled` with links. */
  async rescheduleAppointment({ appointmentId, targetDoctorId, newDate, newTimeSlot, mode = 'in-person' }) {
    const user = getCurrentUser();
    if (!user) throw new Error('Please log in to reschedule.');

    if (isFirebaseConfigured()) {
      const fn = httpsCallable(functions, 'rescheduleAppointment');
      return (await fn({ appointmentId, targetDoctorId, newDate, newTimeSlot, mode })).data;
    }

    const d = loadDemoDB();
    const oldApt = d.appointments.find((a) => a.id === appointmentId);
    if (!oldApt) throw new Error('Original appointment not found.');
    const isReceptionist = user.role === 'hospital_staff' && user.staffType === 'receptionist' && user.hospitalId === oldApt.hospitalId;
    const isHospAdmin = user.role === 'hospital_admin' && user.hospitalId === oldApt.hospitalId;
    if (oldApt.patientId !== user.uid && !isReceptionist && !isHospAdmin && user.role !== 'admin') {
      throw new Error('PERMISSION_DENIED: You can only reschedule your own appointments.');
    }
    if (oldApt.status === 'rescheduled') {
      throw new Error('This appointment has already been rescheduled.');
    }
    if (!['needs_rescheduling', 'Confirmed', 'Pending'].includes(oldApt.status)) {
      throw new Error('This appointment cannot be rescheduled in its current state.');
    }

    const targetDoc = d.doctors.find((x) => x.id === targetDoctorId && x.isVerified && x.status === 'active');
    if (!targetDoc) throw new Error('Selected doctor is not currently active.');

    const newSlotKey = `${targetDoctorId}_${newDate.replace(/-/g, '')}_${newTimeSlot.replace(':', '')}`;
    if (d.blockedSlots?.[newSlotKey]?.blocked) {
      throw new Error('Sorry, that slot is unavailable. Please pick another.');
    }
    const conflict = d.appointments.some(
      (a) => a.doctorId === targetDoctorId && a.date === newDate && a.timeSlot === newTimeSlot && !['Cancelled', 'Rejected', 'rescheduled', 'needs_rescheduling'].includes(a.status)
    );
    if (conflict) {
      throw new Error('Sorry, someone just booked that time. Please pick another.');
    }

    const newId = 'apt-' + Date.now();
    const newApt = {
      id: newId,
      patientId: oldApt.patientId,
      patientName: oldApt.patientName,
      doctorId: targetDoc.id,
      doctorName: targetDoc.name,
      hospitalId: targetDoc.hospitalId,
      hospitalName: targetDoc.hospitalName,
      date: newDate,
      timeSlot: newTimeSlot,
      reason: oldApt.reason,
      status: 'Confirmed',
      fee: targetDoc.consultationFee,
      mode: mode || oldApt.mode || 'in-person',
      rescheduledFrom: oldApt.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // Close old appointment atomically so only ONE active booking exists
    oldApt.status = 'rescheduled';
    oldApt.rescheduledTo = newId;
    oldApt.needsAttention = false;
    oldApt.updatedAt = new Date().toISOString();

    d.appointments.unshift(newApt);

    // Notifications (patient, new doctor, hospital admin)
    d.notifications.unshift(
      {
        id: 'notif-res-' + Date.now(),
        userId: oldApt.patientId,
        type: 'rescheduled',
        title: 'Appointment Rescheduled',
        body: `Moved from ${oldApt.date} ${oldApt.timeSlot} with ${oldApt.doctorName} to ${newDate} ${newTimeSlot} with ${targetDoc.name}.`,
        appointmentId: newId,
        read: false,
        createdAt: new Date().toISOString()
      },
      {
        id: 'notif-doc-' + Date.now(),
        userId: targetDoc.id,
        type: 'rescheduled',
        title: 'New Rescheduled Booking',
        body: `Appointment confirmed for ${newDate} at ${newTimeSlot}.`,
        appointmentId: newId,
        read: false,
        createdAt: new Date().toISOString()
      }
    );

    addDemoAudit(d, {
      action: 'appointment.rescheduled',
      collection: 'appointments',
      recordId: newId,
      hospitalId: targetDoc.hospitalId,
      summary: `Rescheduled ${oldApt.id} (${oldApt.doctorName}) -> ${newId} (${targetDoc.name}, ${newDate} ${newTimeSlot})`
    });

    saveDemoDB(d, 'rescheduled');
    return { oldAppointment: oldApt, newAppointment: newApt };
  },

  async cancelDisruptedAppointment(appointmentId) {
    if (isFirebaseConfigured()) {
      const fn = httpsCallable(functions, 'cancelAppointment');
      return (await fn({ appointmentId, reason: 'doctor_unavailable' })).data;
    }
    const d = loadDemoDB();
    const apt = d.appointments.find((a) => a.id === appointmentId);
    if (!apt) throw new Error('Appointment not found.');
    apt.status = 'Cancelled';
    apt.cancelledBy = 'patient';
    apt.reason = 'doctor_unavailable';
    apt.needsAttention = false;
    apt.updatedAt = new Date().toISOString();
    addDemoAudit(d, {
      action: 'appointment.cancelled_disrupted',
      collection: 'appointments',
      recordId: appointmentId,
      hospitalId: apt.hospitalId,
      summary: `Patient cancelled disrupted appointment ${appointmentId} (no penalty)`
    });
    saveDemoDB(d, 'cancelled');
    return apt;
  },

  async joinWaitlist(appointmentId, note = '') {
    if (isFirebaseConfigured()) {
      const fn = httpsCallable(functions, 'joinWaitlist');
      return (await fn({ appointmentId, note })).data;
    }
    const d = loadDemoDB();
    const apt = d.appointments.find((a) => a.id === appointmentId);
    if (!apt) throw new Error('Appointment not found.');
    apt.needsAttention = true;
    apt.attentionReason = 'No alternative available — patient joined priority waitlist';
    apt.waitlistJoined = true;
    d.waitlist.unshift({
      id: 'wl-' + Date.now(),
      appointmentId,
      patientId: apt.patientId,
      doctorId: apt.doctorId,
      hospitalId: apt.hospitalId,
      note,
      createdAt: new Date().toISOString()
    });
    saveDemoDB(d, 'waitlist');
    return apt;
  }
};

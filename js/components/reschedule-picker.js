/**
 * MEDORA — Reusable Alternative Doctor / Slot Picker Modal for Disrupted Appointments
 * Handles: (1) Same doctor later date, (2) Fairly-ranked alternative doctors,
 * (3) No alternative -> Waitlist + Admin Attention flag, (4) Before-and-after confirmation.
 */

import { RescheduleService } from '../services/reschedule.js';
import { el, clear, formatDateHuman, formatTime12h, formatCurrency, openModal, showToast } from '../utils/dom.js';

export async function openReschedulePicker({ appointment, mode = 'other', onDone }) {
  const container = el('div', {}, [el('div', { className: 'skeleton skeleton-card' })]);
  const { close } = openModal({
    title: 'Choose a New Appointment Time',
    body: container,
    large: true
  });

  const alts = await RescheduleService.findFairAlternatives(appointment);
  clear(container);

  container.appendChild(el('div', { className: 'banner banner--info mb-4' }, [
    el('div', { className: 'banner__content' }, [
      el('i', { className: 'fa-solid fa-calendar-days banner__icon', 'aria-hidden': 'true' }),
      el('div', { className: 'text-sm' }, [
        el('strong', { text: `Original booking: ${appointment.doctorName} • ${formatDateHuman(appointment.date)} at ${formatTime12h(appointment.timeSlot)}` }),
        el('div', { className: 'text-muted', text: 'Your original appointment stays paused until you confirm a new slot below. Once confirmed, the old booking closes automatically.' })
      ])
    ])
  ]));

  if (!alts.hasAnyAlternative) {
    container.appendChild(el('div', { className: 'empty-state' }, [
      el('div', { className: 'empty-state__icon' }, [el('i', { className: 'fa-solid fa-user-clock', 'aria-hidden': 'true' })]),
      el('h3', { text: `No ${alts.specialty} alternatives open right now` }),
      el('p', { className: 'text-muted', text: 'We have flagged this for hospital administrative attention. Join the priority waitlist and we will notify you as soon as a slot opens.' }),
      el('button', {
        type: 'button',
        className: 'btn btn--primary',
        text: 'Join Priority Waitlist & Flag Admin',
        onClick: async () => {
          await RescheduleService.joinWaitlist(appointment.id, 'No alternative doctor available');
          close();
          showToast('Added to priority waitlist and flagged for hospital admin.', 'info');
          if (onDone) onDone();
        }
      })
    ]));
    return;
  }

  async function confirmPick(targetDoctor, date, timeSlot) {
    try {
      const res = await RescheduleService.rescheduleAppointment({
        appointmentId: appointment.id,
        targetDoctorId: targetDoctor.id,
        newDate: date,
        newTimeSlot: timeSlot,
        mode: appointment.mode
      });
      close();
      openModal({
        title: 'Booking Rescheduled & Confirmed',
        body: el('div', {}, [
          el('div', { className: 'badge badge--success mb-3' }, [el('i', { className: 'fa-solid fa-circle-check', 'aria-hidden': 'true' }), 'Confirmed']),
          el('p', { text: `Moved from ${formatDateHuman(appointment.date)} ${formatTime12h(appointment.timeSlot)} with ${appointment.doctorName} to ${formatDateHuman(date)} ${formatTime12h(timeSlot)} with ${targetDoctor.name}.` }),
          el('p', { className: 'text-xs text-muted mb-0', text: `Old appointment (${res.oldAppointment.id}) is now closed as Rescheduled so you have only one active booking.` })
        ])
      });
      if (onDone) onDone(res);
    } catch (err) {
      showToast(err.message || 'Sorry, someone just booked that time. Please pick another.', 'error');
    }
  }

  // Section 1: Other Doctors (Fair Ranking)
  if (mode === 'other' || !alts.sameDoctorOptions.length) {
    container.appendChild(el('h3', { text: `Recommended ${alts.specialty} Doctors`, style: 'font-size:1.1rem;' }));
    if (!alts.otherDoctorOptions.length) {
      container.appendChild(el('div', { className: 'banner banner--warning mb-4' }, [
        el('div', { className: 'banner__content' }, [
          el('i', { className: 'fa-solid fa-circle-exclamation banner__icon', 'aria-hidden': 'true' }),
          el('div', { className: 'text-sm', text: `No other ${alts.specialty} doctors are available in this window. You can pick a future date with your original doctor below or join the priority waitlist.` })
        ])
      ]));
    } else {
      const list = el('div', { className: 'grid grid--2 mb-4' });
      alts.otherDoctorOptions.forEach((opt) => {
        list.appendChild(el('article', { className: 'card' }, [
          el('strong', { text: opt.doctor.name }),
          el('div', { className: 'text-xs text-muted mb-2', text: `${opt.doctor.hospitalName} • ${formatCurrency(opt.doctor.consultationFee)}` }),
          el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;' },
            opt.reasons.map((r) => el('span', { className: 'badge badge--info', text: r }))
          ),
          el('div', { className: 'text-sm mb-2', text: `Suggested: ${formatDateHuman(opt.date)} at ${formatTime12h(opt.timeSlot)}` }),
          el('button', {
            type: 'button',
            className: 'btn btn--primary btn--sm btn--block',
            text: `Confirm ${formatTime12h(opt.timeSlot)}`,
            onClick: () => confirmPick(opt.doctor, opt.date, opt.timeSlot)
          })
        ]));
      });
      container.appendChild(list);
    }
  }

  // Section 2: Same Doctor Future Available Dates
  if (alts.sameDoctorOptions.length) {
    container.appendChild(el('h3', { text: `Later Available Dates with ${appointment.doctorName}`, style: 'font-size:1.1rem;' }));
    const slotWrap = el('div', { className: 'slot-grid mb-4' });
    alts.sameDoctorOptions.forEach((opt) => {
      slotWrap.appendChild(el('button', {
        type: 'button',
        className: 'slot-btn',
        text: `${formatDateHuman(opt.date)} ${formatTime12h(opt.timeSlot)}`,
        onClick: () => confirmPick(opt.doctor, opt.date, opt.timeSlot)
      }));
    });
    container.appendChild(slotWrap);
  }

  // Waitlist fallback button
  container.appendChild(el('div', { style: 'border-top:1px solid var(--border-color);padding-top:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;' }, [
    el('span', { className: 'text-xs text-muted', text: 'None of these times work for you?' }),
    el('button', {
      type: 'button',
      className: 'btn btn--outline btn--sm',
      text: 'Request Admin / Waitlist Help',
      onClick: async () => {
        await RescheduleService.joinWaitlist(appointment.id, 'Patient requested alternative assistance');
        close();
        showToast('Flagged for hospital administrative attention.', 'info');
        if (onDone) onDone();
      }
    })
  ]));
}

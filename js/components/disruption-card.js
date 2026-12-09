/**
 * MEDORA — Reusable Disrupted Appointment Card & Status Badge Helper
 * Uses existing .card, .badge, and .btn styles (no design drift).
 */

import { RescheduleService } from '../services/reschedule.js';
import { openReschedulePicker } from './reschedule-picker.js';
import { el, formatDateHuman, formatTime12h, formatCurrency, confirmDialog, showToast } from '../utils/dom.js';

export function appointmentStatusBadge(status) {
  if (status === 'needs_rescheduling') {
    return el('span', { className: 'badge badge--warning' }, [
      el('i', { className: 'fa-solid fa-triangle-exclamation', 'aria-hidden': 'true' }),
      'Doctor unavailable, action needed'
    ]);
  }
  if (status === 'rescheduled') {
    return el('span', { className: 'badge badge--info' }, [
      el('i', { className: 'fa-solid fa-calendar-check', 'aria-hidden': 'true' }),
      'Rescheduled'
    ]);
  }
  const cls = status === 'Confirmed' || status === 'Completed' ? 'badge--success'
    : status === 'Pending' ? 'badge--warning'
    : status === 'Cancelled' || status === 'Rejected' ? 'badge--danger' : 'badge--info';
  return el('span', { className: `badge ${cls}`, text: status });
}

export function createDisruptionCard({ appointment, onChanged }) {
  return el('article', { className: 'card', style: 'border-left:4px solid var(--warning);' }, [
    el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:8px;' }, [
      el('strong', { text: appointment.doctorName }),
      appointmentStatusBadge(appointment.status)
    ]),
    el('div', { className: 'text-sm text-muted mb-2', text: `${appointment.hospitalName} • Original time: ${formatDateHuman(appointment.date)}, ${formatTime12h(appointment.timeSlot)} • ${formatCurrency(appointment.fee)}` }),
    el('p', {
      className: 'text-sm mb-3',
      text: `We’re sorry, ${appointment.doctorName} can’t see patients at this time due to unexpected unavailability. Your appointment is paused — pick another doctor or time in a few taps. Nothing is cancelled until you choose.`
    }),
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' }, [
      el('button', {
        type: 'button',
        className: 'btn btn--primary btn--sm',
        text: 'Choose Another Doctor',
        onClick: () => openReschedulePicker({ appointment, mode: 'other', onDone: onChanged })
      }),
      el('button', {
        type: 'button',
        className: 'btn btn--secondary btn--sm',
        text: 'Reschedule with Same Doctor',
        onClick: () => openReschedulePicker({ appointment, mode: 'same', onDone: onChanged })
      }),
      el('button', {
        type: 'button',
        className: 'btn btn--outline btn--sm',
        text: 'Cancel (No Penalty)',
        onClick: async () => {
          const res = await confirmDialog({
            title: 'Cancel this paused appointment?',
            message: 'There is no cancellation fee or penalty. You can book a new appointment anytime.'
          });
          if (!res.confirmed) return;
          await RescheduleService.cancelDisruptedAppointment(appointment.id);
          showToast('Appointment cancelled with no penalty.', 'info');
          if (onChanged) onChanged();
        }
      })
    ])
  ]);
}

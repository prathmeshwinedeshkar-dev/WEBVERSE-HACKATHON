/**
 * MEDORA — Reusable "Mark Doctor Unavailable" & Preview Modal Component
 */

import { UnavailabilityService } from '../services/unavailability.js';
import { el, clear, formatTime12h, openModal, showToast } from '../utils/dom.js';

export function openMarkUnavailableModal({ doctor, onDone }) {
  const today = new Date().toISOString().split('T')[0];
  let scope = 'single';
  let startDate = today;
  let endDate = today;
  let startTime = '';
  let endTime = '';
  let reasonCode = 'unexpected_unavailability';

  const scopeSel = el('select', { className: 'form-control' }, [
    el('option', { value: 'single', text: 'Single date' }),
    el('option', { value: 'range', text: 'Date range' }),
    el('option', { value: 'indefinite', text: 'From now until further notice' })
  ]);
  const startIn = el('input', { type: 'date', className: 'form-control', value: today, min: today });
  const endIn = el('input', { type: 'date', className: 'form-control', value: today, min: today });
  const endGroup = el('div', { className: 'form-group hidden' }, [el('label', { className: 'form-label', text: 'End date' }), endIn]);

  const timeFromIn = el('input', { type: 'time', className: 'form-control' });
  const timeToIn = el('input', { type: 'time', className: 'form-control' });
  const reasonSel = el('select', { className: 'form-control' }, [
    el('option', { value: 'unexpected_unavailability', text: 'Unexpected personal / medical unavailability' }),
    el('option', { value: 'emergency_duty', text: 'Hospital emergency / OT duty' }),
    el('option', { value: 'travel', text: 'Out of station / travel' })
  ]);

  const previewBox = el('div', { className: 'banner banner--warning mb-4' });

  async function refreshPreview() {
    const res = await UnavailabilityService.previewAffected({
      doctorId: doctor.id,
      scope,
      startDate,
      endDate,
      startTime,
      endTime
    });
    clear(previewBox);
    const listEl = el('ul', { className: 'text-xs mt-2', style: 'padding-left:16px;list-style:disc;' },
      res.affectedAppointments.map((a) => el('li', { text: `${a.date} ${formatTime12h(a.timeSlot)} — ${a.patientName || 'Patient'} (${a.status})` }))
    );
    const details = res.affectedCount > 0
      ? el('details', { className: 'mt-2' }, [
          el('summary', { className: 'text-xs', style: 'cursor:pointer;font-weight:600;', text: 'Preview affected bookings' }),
          listEl
        ])
      : null;

    previewBox.append(
      el('div', { className: 'banner__content' }, [
        el('i', { className: 'fa-solid fa-triangle-exclamation banner__icon', 'aria-hidden': 'true' }),
        el('div', {}, [
          el('strong', { text: `This will affect ${res.affectedCount} appointment${res.affectedCount === 1 ? '' : 's'} across ${res.patientCount} patient${res.patientCount === 1 ? '' : 's'}.` }),
          el('p', { className: 'text-xs mb-0', text: 'Patients will be notified in-app and asked to choose a new time or another doctor. Nothing is cancelled automatically.' }),
          details
        ])
      ])
    );
  }

  scopeSel.addEventListener('change', () => {
    scope = scopeSel.value;
    endGroup.classList.toggle('hidden', scope !== 'range');
    refreshPreview();
  });
  startIn.addEventListener('change', () => { startDate = startIn.value; if (endIn.value < startDate) { endIn.value = startDate; endDate = startDate; } refreshPreview(); });
  endIn.addEventListener('change', () => { endDate = endIn.value; refreshPreview(); });
  timeFromIn.addEventListener('change', () => { startTime = timeFromIn.value; refreshPreview(); });
  timeToIn.addEventListener('change', () => { endTime = timeToIn.value; refreshPreview(); });
  reasonSel.addEventListener('change', () => { reasonCode = reasonSel.value; });

  const confirmBtn = el('button', { type: 'button', className: 'btn btn--danger', text: 'Confirm & Notify Affected Patients' });

  const body = el('div', {}, [
    el('p', { className: 'text-sm text-muted', text: `Marking ${doctor.name} unavailable blocks new bookings in this window and moves active bookings to "Doctor unavailable, action needed".` }),
    el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Unavailability scope' }), scopeSel]),
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Start date' }), startIn]),
      endGroup
    ]),
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'From time (optional, leave blank for full day)' }), timeFromIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'To time (optional)' }), timeToIn])
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { className: 'form-label', text: 'Private reason (never shown in detail to patients)' }),
      reasonSel
    ]),
    previewBox
  ]);

  const { close } = openModal({
    title: `Mark Unavailable — ${doctor.name}`,
    body,
    footer: [confirmBtn]
  });

  refreshPreview();

  confirmBtn.addEventListener('click', async () => {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Updating schedule…';
    try {
      const result = await UnavailabilityService.markDoctorUnavailable({
        doctorId: doctor.id,
        scope,
        startDate,
        endDate,
        startTime,
        endTime,
        reasonCode
      });
      close();
      showToast(`${doctor.name} marked unavailable. ${result.affectedCount} appointment(s) notified.`, 'warning');
      if (onDone) onDone(result);
    } catch (err) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Confirm & Notify Affected Patients';
      showToast(err.message, 'error');
    }
  });
}

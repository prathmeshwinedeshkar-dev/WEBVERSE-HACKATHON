/**
 * MEDORA — Task 2.4 & 2.5: Public Verified Doctor Profile & Transaction-Safe Booking
 */

import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';
import { DataService } from '../services/data-service.js';
import { getCurrentUser } from '../services/auth-service.js';
import {
  el, clear, createAvatar, formatCurrency, formatTime12h,
  getUrlParams, showToast, openModal, renderEmptyState
} from '../utils/dom.js';

mountNavbar('doctors');
mountFooter();

const root = document.getElementById('doctor-profile-root');
let currentDoctor = null;
let selectedDate = new Date().toISOString().split('T')[0];
let selectedSlot = '';
let selectedMode = 'in-person';

function generateDaySlots(doctor, dateStr, bookedSlots = []) {
  if ((doctor.leaveDates || []).includes(dateStr)) return [];
  const startStr = doctor.schedule?.start || '09:30';
  const endStr = doctor.schedule?.end || '17:00';
  const step = Number(doctor.schedule?.slotMinutes || 20);
  const [sh, sm] = startStr.split(':').map(Number);
  const [eh, em] = endStr.split(':').map(Number);
  let cur = sh * 60 + sm;
  const end = eh * 60 + em;
  const now = new Date();
  const isToday = dateStr === now.toISOString().split('T')[0];
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const slots = [];
  while (cur + step <= end) {
    const hh = String(Math.floor(cur / 60)).padStart(2, '0');
    const mm = String(cur % 60).padStart(2, '0');
    const timeSlot = `${hh}:${mm}`;
    const isPast = isToday && cur <= nowMins;
    const isBooked = bookedSlots.includes(timeSlot);
    slots.push({ timeSlot, disabled: isPast || isBooked, reason: isBooked ? 'Booked' : isPast ? 'Past' : '' });
    cur += step;
  }
  return slots;
}

async function refreshSlots() {
  const slotContainer = document.getElementById('booking-slot-grid');
  if (!slotContainer || !currentDoctor) return;
  clear(slotContainer);
  selectedSlot = '';

  const booked = await DataService.getBookedSlotsForDoctor(currentDoctor.id, selectedDate);
  const slots = generateDaySlots(currentDoctor, selectedDate, booked);

  if (!slots.length) {
    slotContainer.appendChild(el('p', { className: 'text-sm text-muted', text: 'No slots available on this date. Please choose another date.' }));
    return;
  }

  slots.forEach((s) => {
    const btn = el('button', {
      type: 'button',
      className: 'slot-btn',
      disabled: s.disabled,
      title: s.reason || `Book ${formatTime12h(s.timeSlot)}`,
      text: formatTime12h(s.timeSlot),
      onClick: () => {
        slotContainer.querySelectorAll('.slot-btn').forEach((b) => b.classList.remove('is-selected'));
        btn.classList.add('is-selected');
        selectedSlot = s.timeSlot;
      }
    });
    slotContainer.appendChild(btn);
  });
}

function openConfirmBookingModal() {
  const user = getCurrentUser();
  if (!user) {
    showToast('Please log in so we can save your appointment.', 'info');
    window.location.href = `auth/login.html?redirect=${encodeURIComponent(window.location.href)}`;
    return;
  }
  if (!selectedSlot) {
    showToast('Please choose an available time slot first.', 'warning');
    return;
  }

  const reasonIn = el('textarea', {
    className: 'form-control',
    rows: '2',
    placeholder: 'Optional: Briefly share what you want to discuss'
  });
  const consentBox = el('input', { type: 'checkbox', checked: true });

  const body = el('div', {}, [
    el('div', { className: 'card mb-4', style: 'background:var(--bg-surface);' }, [
      el('strong', { text: currentDoctor.name }),
      el('div', { className: 'text-sm text-muted', text: `${currentDoctor.specialization} • ${currentDoctor.hospitalName}` }),
      el('div', { className: 'mt-2 text-sm', text: `Date: ${selectedDate} at ${formatTime12h(selectedSlot)} (${selectedMode})` }),
      el('div', { className: 'text-sm', style: 'font-weight:600;', text: `Consultation Fee: ${formatCurrency(currentDoctor.consultationFee, currentDoctor.currency)}` })
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { className: 'form-label', text: 'Reason for visit (optional)' }),
      reasonIn
    ]),
    el('label', { style: 'display:flex;gap:8px;align-items:flex-start;cursor:pointer;' }, [
      consentBox,
      el('span', { className: 'text-xs text-muted', text: 'Share my appointment details with the doctor and hospital.' })
    ])
  ]);

  const confirmBtn = el('button', { type: 'button', className: 'btn btn--primary', text: 'Confirm Booking' });
  const { close } = openModal({ title: 'Confirm Appointment', body, footer: [confirmBtn] });

  confirmBtn.addEventListener('click', async () => {
    if (!consentBox.checked) return showToast('Please confirm sharing appointment details with your doctor.', 'warning');
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Reserving slot…';
    try {
      await DataService.bookAppointment({
        doctorId: currentDoctor.id,
        date: selectedDate,
        timeSlot: selectedSlot,
        reason: reasonIn.value.trim(),
        mode: selectedMode
      });
      close();
      showToast('Appointment booked! Taking you to your dashboard…', 'success');
      setTimeout(() => { window.location.href = 'patient/dashboard.html#appointments'; }, 900);
    } catch (err) {
      close();
      showToast(err.message || 'Sorry, someone just booked that time. Please pick another slot.', 'error');
      refreshSlots();
    }
  });
}

async function init() {
  const id = getUrlParams().get('id') || 'doc-gadkari';
  const docItem = await DataService.getDoctorById(id);

  if (!docItem || !docItem.isVerified || docItem.status !== 'active') {
    renderEmptyState(root, {
      icon: 'fa-user-shield',
      title: 'This profile isn’t available',
      message: 'Only verified, active MEDORA doctors are publicly listed for appointments.',
      actionLabel: 'Browse Verified Doctors',
      onAction: () => { window.location.href = 'index.html#doctors-section'; }
    });
    return;
  }

  currentDoctor = docItem;
  clear(root);

  const dateInput = el('input', {
    type: 'date',
    className: 'form-control',
    value: selectedDate,
    min: new Date().toISOString().split('T')[0],
    onChange: (e) => { selectedDate = e.target.value; refreshSlots(); }
  });

  const modeSelect = el('select', {
    className: 'form-control',
    onChange: (e) => { selectedMode = e.target.value; }
  }, [
    el('option', { value: 'in-person', text: 'In-person clinic visit' }),
    ...(docItem.videoConsultation ? [el('option', { value: 'video', text: 'Video consultation' })] : [])
  ]);

  const layout = el('div', { className: 'grid grid--2', style: 'align-items:start;' }, [
    // Left Column: Verified Public Profile
    el('section', { className: 'card' }, [
      el('div', { style: 'display:flex;gap:16px;align-items:center;margin-bottom:16px;flex-wrap:wrap;' }, [
        createAvatar(docItem.photoURL, docItem.name, 'avatar--lg'),
        el('div', {}, [
          el('div', { className: 'badge badge--success mb-2' }, [
            el('i', { className: 'fa-solid fa-shield-check', 'aria-hidden': 'true' }), 'Verified by MEDORA'
          ]),
          el('h1', { text: docItem.name, style: 'font-size:1.65rem;margin-bottom:4px;' }),
          el('div', { text: `${docItem.specialization} • ${(docItem.qualifications || []).join(', ')}`, style: 'font-weight:600;color:var(--primary-dark);' }),
          el('div', { className: 'text-sm text-muted', text: `${docItem.experienceYears} years experience` })
        ])
      ]),
      el('p', { text: docItem.bio }),
      el('div', { className: 'card', style: 'background:var(--bg-surface);margin-bottom:16px;' }, [
        el('div', { className: 'text-sm mb-2' }, [el('strong', { text: 'Hospital: ' }), el('a', { href: 'index.html#hospitals-section', text: docItem.hospitalName })]),
        el('div', { className: 'text-sm mb-2' }, [el('strong', { text: 'Languages: ' }), (docItem.languages || ['English']).join(', ')]),
        el('div', { className: 'text-sm mb-2' }, [el('strong', { text: 'Available Days: ' }), (docItem.availability?.days || ['Mon–Sat']).join(', ')]),
        el('div', { className: 'text-sm' }, [el('strong', { text: 'Consultation Fee: ' }), formatCurrency(docItem.consultationFee, docItem.currency)])
      ]),
      el('div', { className: 'banner banner--info' }, [
        el('div', { className: 'banner__content' }, [
          el('i', { className: 'fa-solid fa-circle-info banner__icon', 'aria-hidden': 'true' }),
          el('div', { className: 'text-sm', text: 'What to bring: Previous prescriptions, recent lab reports, and a photo ID for hospital check-in. Doctor phone & registration documents remain private.' })
        ])
      ])
    ]),

    // Right Column: Live Transaction-Safe Slot Picker
    el('section', { className: 'card', id: 'book' }, [
      el('h2', { text: 'Book an Appointment', style: 'font-size:1.35rem;' }),
      el('p', { className: 'text-sm text-muted', text: 'Pick a date and live slot. Slots lock immediately on confirmation to prevent double booking.' }),
      el('div', { className: 'form-row form-row--2 mb-4' }, [
        el('div', { className: 'form-group mb-0' }, [el('label', { className: 'form-label', text: 'Select date' }), dateInput]),
        el('div', { className: 'form-group mb-0' }, [el('label', { className: 'form-label', text: 'Consultation mode' }), modeSelect])
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { className: 'form-label', text: 'Available time slots' }),
        el('div', { id: 'booking-slot-grid', className: 'slot-grid' })
      ]),
      el('button', { type: 'button', className: 'btn btn--primary btn--block mt-4', text: 'Continue to Confirm', onClick: openConfirmBookingModal })
    ])
  ]);

  root.appendChild(layout);
  await refreshSlots();
}

init();

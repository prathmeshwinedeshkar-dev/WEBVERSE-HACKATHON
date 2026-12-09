/**
 * MEDORA — Task 2.2, 2.6, 2.7, 2.8: Citizen & Patient Dashboard
 * Covers Home, Appointments, Doctors, Records, Prescriptions, Assistance History,
 * Real-time Chat, Health Insurance, Notifications & Profile.
 */

import { mountNavbar } from '../components/navbar.js';
import { createDisclaimerNote } from '../components/disclaimers.js';
import { createDisruptionCard, appointmentStatusBadge } from '../components/disruption-card.js';
import { enforceRouteGuard, getCurrentUser } from '../services/auth-service.js';
import { DataService, subscribeRealtimeSync } from '../services/data-service.js';
import {
  el, clear, formatDateHuman, formatDateTimeHuman, formatTime12h, formatCurrency,
  maskValue, buildDirectionsUrl, downloadCalendarEvent, showToast,
  confirmDialog, openModal, renderEmptyState
} from '../utils/dom.js';

mountNavbar('');

const SECTIONS = [
  { id: 'home', label: 'Home', icon: 'fa-house', mobile: true },
  { id: 'appointments', label: 'Appointments', icon: 'fa-calendar-check', mobile: true },
  { id: 'records', label: 'Records', icon: 'fa-file-medical', mobile: true },
  { id: 'prescriptions', label: 'Prescriptions', icon: 'fa-prescription' },
  { id: 'assistance', label: 'Assistance History', icon: 'fa-hand-holding-heart' },
  { id: 'messages', label: 'Messages', icon: 'fa-comments', mobile: true },
  { id: 'insurance', label: 'Insurance', icon: 'fa-shield-heart' },
  { id: 'notifications', label: 'Notifications', icon: 'fa-bell' },
  { id: 'profile', label: 'Profile', icon: 'fa-user-gear', mobile: true }
];

const state = {
  user: null,
  activeSection: 'home',
  appointments: [],
  notifications: [],
  bundle: { records: [], prescriptions: [], insurance: [] },
  requests: [],
  doctors: [],
  activeChatDocId: null,
  chatUnsub: null,
  showFullPolicy: false
};

function getInsuranceStatus(expiryDate) {
  if (!expiryDate) return { label: 'Active', cls: 'badge--success', icon: 'fa-circle-check' };
  const daysLeft = Math.ceil((new Date(expiryDate) - new Date()) / 86400000);
  if (daysLeft < 0) return { label: 'Expired', cls: 'badge--danger', icon: 'fa-circle-xmark' };
  if (daysLeft <= 30) return { label: `Expiring in ${daysLeft} days`, cls: 'badge--warning', icon: 'fa-triangle-exclamation' };
  return { label: 'Active', cls: 'badge--success', icon: 'fa-circle-check' };
}

function renderSidebarAndNav() {
  const side = document.getElementById('patient-sidebar');
  const bot = document.getElementById('patient-bottom-nav');
  clear(side);
  clear(bot);

  side.appendChild(el('div', { className: 'sidebar-group-title', text: 'My Care' }));
  SECTIONS.forEach((s) => {
    side.appendChild(el('button', {
      type: 'button',
      className: `sidebar-btn ${state.activeSection === s.id ? 'is-active' : ''}`.trim(),
      onClick: () => switchSection(s.id)
    }, [
      el('span', { style: 'display:inline-flex;align-items:center;gap:10px;' }, [
        el('i', { className: `fa-solid ${s.icon}`, 'aria-hidden': 'true' }),
        s.label
      ])
    ]));

    if (s.mobile) {
      bot.appendChild(el('button', {
        type: 'button',
        className: `mobile-bottom-nav__btn ${state.activeSection === s.id ? 'is-active' : ''}`.trim(),
        onClick: () => switchSection(s.id)
      }, [
        el('i', { className: `fa-solid ${s.icon}`, 'aria-hidden': 'true' }),
        el('span', { text: s.label })
      ]));
    }
  });

  side.appendChild(el('div', { className: 'sidebar-group-title mt-4', text: 'Shortcuts' }));
  side.appendChild(el('a', { href: '../index.html#doctors-section', className: 'sidebar-btn' }, [
    el('span', {}, [el('i', { className: 'fa-solid fa-magnifying-glass', 'aria-hidden': 'true', style: 'margin-right:10px;' }), 'Find Doctors'])
  ]));
  side.appendChild(el('a', { href: '../veterinary/index.html', className: 'sidebar-btn' }, [
    el('span', {}, [el('i', { className: 'fa-solid fa-paw', 'aria-hidden': 'true', style: 'margin-right:10px;' }), 'Veterinary Care'])
  ]));
}

function renderHome(root) {
  const disruptedApts = state.appointments.filter((a) => a.status === 'needs_rescheduling');
  const nextApt = state.appointments.find((a) => ['Pending', 'Confirmed'].includes(a.status));
  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const completeness = [state.user.name, state.user.phone, state.user.city, state.bundle.insurance.length > 0].filter(Boolean).length * 25;

  if (disruptedApts.length) {
    root.appendChild(el('div', { className: 'banner banner--warning mb-6', role: 'alert' }, [
      el('div', { className: 'banner__content' }, [
        el('i', { className: 'fa-solid fa-triangle-exclamation banner__icon', 'aria-hidden': 'true' }),
        el('div', {}, [
          el('strong', { text: `Action needed: ${disruptedApts.length} appointment${disruptedApts.length > 1 ? 's' : ''} paused due to doctor unavailability` }),
          el('p', { className: 'mb-0 text-sm', text: 'Nothing is cancelled automatically. Please pick another doctor or slot, or cancel with no penalty.' })
        ])
      ]),
      el('button', { type: 'button', className: 'btn btn--primary btn--sm', text: 'Choose New Time', onClick: () => switchSection('appointments') })
    ]));
  }

  root.append(
    el('div', { className: 'card mb-6' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;' }, [
        el('div', {}, [
          el('h1', { text: `Welcome, ${state.user.name}`, style: 'font-size:1.55rem;margin-bottom:4px;' }),
          el('p', { className: 'text-sm text-muted mb-0', text: `Profile completeness: ${completeness}% • ${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}.` })
        ]),
        el('a', { href: '../index.html#doctors-section', className: 'btn btn--primary' }, [
          el('i', { className: 'fa-solid fa-calendar-plus', 'aria-hidden': 'true' }), 'Book an Appointment'
        ])
      ])
    ]),

    // Quick Tiles
    el('div', { className: 'grid grid--4 mb-6' }, [
      { label: 'Book Appointment', icon: 'fa-user-doctor', go: () => { window.location.href = '../index.html#doctors-section'; } },
      { label: 'Upload Report', icon: 'fa-file-arrow-up', go: () => switchSection('records') },
      { label: 'View Prescriptions', icon: 'fa-prescription', go: () => switchSection('prescriptions') },
      { label: 'Message Doctor', icon: 'fa-comments', go: () => switchSection('messages') }
    ].map((t) => el('button', {
      type: 'button',
      className: 'card card--interactive text-center',
      style: 'cursor:pointer;',
      onClick: t.go
    }, [
      el('i', { className: `fa-solid ${t.icon} fa-xl mb-2`, style: 'color:var(--primary);', 'aria-hidden': 'true' }),
      el('div', { text: t.label, style: 'font-weight:600;' })
    ]))),

    nextApt
      ? el('div', { className: 'card mb-6', style: 'border-left:4px solid var(--primary);' }, [
          el('div', { className: 'badge badge--info mb-2', text: `Next Appointment • ${nextApt.status}` }),
          el('h3', { text: `${nextApt.doctorName} — ${nextApt.hospitalName}` }),
          el('p', { className: 'text-sm text-muted', text: `${formatDateHuman(nextApt.date)} at ${formatTime12h(nextApt.timeSlot)} (${nextApt.mode})` }),
          el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' }, [
            el('button', {
              type: 'button',
              className: 'btn btn--secondary btn--sm',
              text: 'Add to Calendar',
              onClick: () => downloadCalendarEvent({
                title: `MEDORA Appointment: ${nextApt.doctorName}`,
                description: nextApt.reason,
                location: nextApt.hospitalName,
                startDateStr: nextApt.date,
                timeSlot: nextApt.timeSlot
              })
            }),
            el('a', { href: buildDirectionsUrl({ lat: 18.5146, lng: 73.8359 }), target: '_blank', rel: 'noopener noreferrer', className: 'btn btn--outline btn--sm', text: 'Get Directions' }),
            el('button', { type: 'button', className: 'btn btn--ghost btn--sm', text: 'Message Doctor', onClick: () => { state.activeChatDocId = nextApt.doctorId; switchSection('messages'); } })
          ])
        ])
      : el('div', { className: 'empty-state mb-6' }, [
          el('h3', { text: 'You have no upcoming appointments' }),
          el('p', { className: 'text-muted', text: 'Find a verified doctor and book your first visit in under a minute.' }),
          el('a', { href: '../index.html#doctors-section', className: 'btn btn--primary', text: 'Find a Doctor' })
        ])
  );
}

function renderAppointments(root) {
  root.appendChild(el('h2', { text: 'My Appointments' }));
  if (!state.appointments.length) {
    renderEmptyState(root, {
      icon: 'fa-calendar-xmark',
      title: 'No appointments yet',
      message: 'Find a doctor and book your first visit.',
      actionLabel: 'Browse Doctors',
      onAction: () => { window.location.href = '../index.html#doctors-section'; }
    });
    return;
  }

  const disrupted = state.appointments.filter((a) => a.status === 'needs_rescheduling');
  if (disrupted.length) {
    root.appendChild(el('h3', { text: `Action Needed (${disrupted.length})`, className: 'mb-2', style: 'font-size:1.1rem;color:var(--warning);' }));
    const dGrid = el('div', { className: 'grid grid--2 mb-6' });
    disrupted.forEach((a) => dGrid.appendChild(createDisruptionCard({ appointment: a, onChanged: reloadAll })));
    root.appendChild(dGrid);
  }

  const list = el('div', { className: 'grid grid--2' });
  state.appointments.filter((a) => a.status !== 'needs_rescheduling').forEach((a) => {
    const canCancel = ['Pending', 'Confirmed'].includes(a.status);
    list.appendChild(el('article', { className: 'card' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:8px;' }, [
        el('strong', { text: a.doctorName }),
        appointmentStatusBadge(a.status)
      ]),
      el('div', { className: 'text-sm text-muted mb-2', text: a.hospitalName }),
      el('div', { className: 'text-sm mb-2', text: `${formatDateHuman(a.date)}, ${formatTime12h(a.timeSlot)} • ${formatCurrency(a.fee)}` }),
      a.rescheduledTo ? el('div', { className: 'text-xs text-muted mb-2', text: `Closed after rescheduling → New booking #${a.rescheduledTo}` }) : null,
      a.rescheduledFrom ? el('div', { className: 'text-xs mb-2', style: 'color:var(--primary-dark);', text: `Rescheduled from previous booking #${a.rescheduledFrom}` }) : null,
      el('div', { className: 'text-xs text-muted mb-3', text: a.reason || 'Consultation visit' }),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        canCancel ? el('button', {
          type: 'button',
          className: 'btn btn--danger btn--sm',
          text: 'Cancel Appointment',
          onClick: async () => {
            const res = await confirmDialog({
              title: 'Cancel this appointment?',
              message: `This will release your ${formatTime12h(a.timeSlot)} slot with ${a.doctorName}.`,
              confirmLabel: 'Yes, cancel it',
              requireReason: true,
              reasonLabel: 'Optional reason for cancelling'
            });
            if (!res.confirmed) return;
            await DataService.cancelAppointment(a.id, res.reason);
            showToast('Appointment cancelled and slot released.', 'info');
            await reloadAll();
          }
        }) : el('a', { href: `../doctor.html?id=${encodeURIComponent(a.doctorId)}`, className: 'btn btn--secondary btn--sm', text: 'Book Again' }),
        el('button', {
          type: 'button',
          className: 'btn btn--outline btn--sm',
          text: 'Chat',
          onClick: () => { state.activeChatDocId = a.doctorId; switchSection('messages'); }
        })
      ])
    ]));
  });
  root.appendChild(list);
}

function renderRecords(root) {
  const titleIn = el('input', { type: 'text', className: 'form-control', placeholder: 'e.g. Blood Sugar Fasting Report' });
  const typeSel = el('select', { className: 'form-control' }, ['Lab Report', 'Scan / X-Ray', 'Discharge Summary', 'Other'].map((t) => el('option', { value: t, text: t })));
  const dateIn = el('input', { type: 'date', className: 'form-control', value: new Date().toISOString().split('T')[0] });
  const fileIn = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png', className: 'form-control' });
  const shareSel = el('select', { className: 'form-control' }, [
    el('option', { value: '', text: 'Private (Only me)' }),
    ...state.doctors.map((d) => el('option', { value: d.id, text: `Share with ${d.name}` }))
  ]);

  const uploadForm = el('form', { className: 'card mb-6' }, [
    el('h3', { text: 'Upload a Medical Report' }),
    el('p', { className: 'text-xs text-muted', text: 'PDF, JPG or PNG up to 10 MB. Stored privately — never public.' }),
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Report title' }), titleIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Report type' }), typeSel])
    ]),
    el('div', { className: 'form-row form-row--3' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Report date' }), dateIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'File' }), fileIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Who can view?' }), shareSel])
    ]),
    el('button', { type: 'submit', className: 'btn btn--primary', text: 'Upload Securely' })
  ]);

  uploadForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!titleIn.value.trim()) return showToast('Please enter a report title.', 'warning');
    try {
      await DataService.uploadPatientRecord(state.user.uid, {
        title: titleIn.value.trim(),
        type: typeSel.value,
        date: dateIn.value,
        file: fileIn.files?.[0] || null,
        sharedWith: shareSel.value ? [shareSel.value] : []
      });
      showToast('Medical report uploaded privately.', 'success');
      await reloadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  root.appendChild(el('h2', { text: 'Medical Records' }));
  root.appendChild(uploadForm);

  const list = el('div', { className: 'grid grid--2' });
  state.bundle.records.forEach((rec) => {
    list.appendChild(el('article', { className: 'card' }, [
      el('div', { style: 'display:flex;justify-content:space-between;gap:8px;' }, [
        el('strong', { text: rec.title }),
        el('span', { className: 'badge badge--neutral', text: rec.type })
      ]),
      el('div', { className: 'text-xs text-muted mb-2', text: `Date: ${formatDateHuman(rec.date)} • Shared with: ${(rec.sharedWith || []).length ? rec.sharedWith.join(', ') : 'Only you'}` }),
      el('button', {
        type: 'button',
        className: 'btn btn--danger btn--sm',
        text: 'Delete',
        onClick: async () => {
          const { confirmed } = await confirmDialog({
            title: 'Delete medical report?',
            message: `Are you sure you want to permanently delete "${rec.title}"?`
          });
          if (!confirmed) return;
          await DataService.deletePatientRecord(state.user.uid, rec.id, rec.storagePath);
          showToast('Report deleted.', 'info');
          await reloadAll();
        }
      })
    ]));
  });
  root.appendChild(list);
}

function renderPrescriptions(root) {
  root.appendChild(el('h2', { text: 'My Prescriptions' }));
  if (!state.bundle.prescriptions.length) {
    renderEmptyState(root, { icon: 'fa-prescription', title: 'No prescriptions yet', message: 'Prescriptions issued by your verified doctors will appear here.' });
    return;
  }
  state.bundle.prescriptions.forEach((rx) => {
    root.appendChild(el('article', { className: 'card mb-4' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;' }, [
        el('strong', { text: `${rx.doctorName} • ${formatDateHuman(rx.date)}` }),
        el('button', { type: 'button', className: 'btn btn--outline btn--sm', text: 'Print / Save PDF', onClick: () => window.print() })
      ]),
      el('p', { className: 'mt-2 mb-1', text: `Medicines: ${rx.medicines}` }),
      el('p', { className: 'text-sm text-muted mb-1', text: `Advice: ${rx.advice}` }),
      el('div', { className: 'text-xs text-muted', text: `Follow-up: ${rx.followUp || 'As needed'}` })
    ]));
  });
}

function renderAssistanceHistory(root) {
  root.appendChild(el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px;' }, [
    el('h2', { text: 'My Assistance History', className: 'mb-0' }),
    el('a', { href: '../emergency/index.html', className: 'btn btn--primary btn--sm', text: 'New Assistance Request' })
  ]));

  const mine = state.requests.filter((r) => r.requesterId === state.user.uid || r.isDemo);
  if (!mine.length) {
    renderEmptyState(root, { icon: 'fa-hand-holding-heart', title: 'No assistance requests', message: 'Your blood, medicine, ambulance, and volunteer requests appear here.' });
    return;
  }
  mine.forEach((req) => {
    root.appendChild(el('article', { className: 'card mb-4' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:6px;' }, [
        el('strong', { text: `${req.type.toUpperCase()} • ${req.title}` }),
        el('span', { className: 'badge badge--info', text: req.status })
      ]),
      el('p', { className: 'text-sm text-muted mb-2', text: `${req.approxLocation?.area || 'Pune'} • ${formatDateTimeHuman(req.createdAt)}` }),
      el('div', { className: 'timeline' }, (req.statusHistory || []).map((st) =>
        el('div', { className: 'timeline__item text-xs' }, [
          el('strong', { text: st.status }),
          ` (${st.actorRole}) — ${formatDateTimeHuman(st.timestamp)}${st.note ? ': ' + st.note : ''}`
        ])
      ))
    ]));
  });
}

function renderMessages(root) {
  if (state.chatUnsub) { state.chatUnsub(); state.chatUnsub = null; }

  root.appendChild(el('h2', { text: 'Doctor Consultation Chat' }));
  root.appendChild(createDisclaimerNote('chat'));

  const bookedDocIds = [...new Set(state.appointments.map((a) => a.doctorId))];
  const chatDoctors = state.doctors.filter((d) => bookedDocIds.includes(d.id));
  if (!chatDoctors.length) {
    renderEmptyState(root, {
      icon: 'fa-comments',
      title: 'Book an appointment to start chatting',
      message: 'Consultation chat opens automatically once you have a booked or completed appointment with a doctor.',
      actionLabel: 'Find a Doctor',
      onAction: () => { window.location.href = '../index.html#doctors-section'; }
    });
    return;
  }

  if (!state.activeChatDocId || !chatDoctors.some((d) => d.id === state.activeChatDocId)) {
    state.activeChatDocId = chatDoctors[0].id;
  }

  const docSelect = el('select', {
    className: 'form-control mb-4',
    onChange: (e) => { state.activeChatDocId = e.target.value; switchSection('messages'); }
  }, chatDoctors.map((d) => el('option', { value: d.id, text: `${d.name} (${d.specialization})`, selected: d.id === state.activeChatDocId })));

  const msgBox = el('div', { className: 'chat-messages', 'aria-live': 'polite' });
  const msgInput = el('input', { type: 'text', className: 'form-control', placeholder: 'Write a message to your doctor…', maxLength: '1000' });
  const sendForm = el('form', { className: 'chat-composer' }, [
    msgInput,
    el('button', { type: 'submit', className: 'btn btn--primary', text: 'Send' })
  ]);

  sendForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!msgInput.value.trim()) return;
    await DataService.sendChatMessage(state.user.uid, state.activeChatDocId, msgInput.value);
    msgInput.value = '';
  });

  root.append(docSelect, el('div', { className: 'chat-panel' }, [msgBox, sendForm]));

  state.chatUnsub = DataService.subscribeChat(state.user.uid, state.activeChatDocId, (msgs) => {
    clear(msgBox);
    if (!msgs.length) {
      msgBox.appendChild(el('p', { className: 'text-sm text-muted text-center', text: 'No messages yet. Say hello to coordinate your visit.' }));
      return;
    }
    msgs.forEach((m) => {
      const mine = m.senderId === state.user.uid;
      msgBox.appendChild(el('div', { className: `chat-bubble ${mine ? 'chat-bubble--mine' : ''}`.trim() }, [
        el('div', { text: m.text }),
        el('div', { className: 'chat-bubble__meta' }, [
          el('span', { text: formatDateTimeHuman(m.createdAt) }),
          mine ? el('span', { text: (m.readBy || []).length > 1 ? '✓✓ Read' : '✓ Sent' }) : null
        ])
      ]));
    });
    msgBox.scrollTop = msgBox.scrollHeight;
  });
}

function renderInsurance(root) {
  root.appendChild(el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px;' }, [
    el('h2', { text: 'Health Insurance', className: 'mb-0' }),
    el('button', {
      type: 'button', className: 'btn btn--primary btn--sm', text: 'Add Policy',
      onClick: () => openAddInsuranceModal()
    })
  ]));

  state.bundle.insurance.forEach((ins) => {
    const st = getInsuranceStatus(ins.expiryDate);
    root.appendChild(el('article', { className: 'card mb-4' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;' }, [
        el('strong', { text: `${ins.provider} (${ins.type})` }),
        el('span', { className: `badge ${st.cls}` }, [el('i', { className: `fa-solid ${st.icon}`, 'aria-hidden': 'true' }), st.label])
      ]),
      el('div', { className: 'text-sm mb-2' }, [
        'Policy Number: ',
        el('strong', { text: state.showFullPolicy ? ins.policyNumber : maskValue(ins.policyNumber, 4) }),
        ' ',
        el('button', {
          type: 'button', className: 'btn btn--ghost btn--sm',
          text: state.showFullPolicy ? 'Hide' : 'Show',
          onClick: () => { state.showFullPolicy = !state.showFullPolicy; switchSection('insurance'); }
        })
      ]),
      el('div', { className: 'text-xs text-muted mb-2', text: `Sum Insured: ${ins.sumInsured} • Holder: ${ins.holder} • Expires: ${formatDateHuman(ins.expiryDate)}` }),
      el('div', { className: 'text-xs text-muted' }, [
        'Shared with: ',
        (ins.sharedWith || []).length
          ? el('span', {}, [
              ins.sharedWith.join(', '),
              ' ',
              el('button', {
                type: 'button', className: 'btn btn--ghost btn--sm', text: 'Revoke sharing',
                onClick: async () => {
                  ins.sharedWith = [];
                  await DataService.saveInsurancePolicy(state.user.uid, ins);
                  showToast('Sharing access revoked.', 'info');
                  await reloadAll();
                }
              })
            ])
          : 'Only you'
      ])
    ]));
  });
}

function openAddInsuranceModal() {
  const providerIn = el('select', { className: 'form-control' }, ['Star Health & Allied Insurance', 'HDFC ERGO', 'ICICI Lombard', 'Niva Bupa', 'Other'].map((p) => el('option', { value: p, text: p })));
  const numIn = el('input', { type: 'text', className: 'form-control', placeholder: 'Policy number' });
  const sumIn = el('input', { type: 'text', className: 'form-control', value: '₹5,00,000' });
  const expIn = el('input', { type: 'date', className: 'form-control' });
  const saveBtn = el('button', { type: 'button', className: 'btn btn--primary', text: 'Save Policy' });

  const { close } = openModal({
    title: 'Add Health Insurance Policy',
    body: el('div', {}, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Insurance Provider' }), providerIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Policy Number' }), numIn]),
      el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Sum Insured' }), sumIn]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Expiry Date' }), expIn])
      ])
    ]),
    footer: [saveBtn]
  });

  saveBtn.addEventListener('click', async () => {
    if (!numIn.value.trim()) return showToast('Please enter a policy number.', 'warning');
    await DataService.saveInsurancePolicy(state.user.uid, {
      provider: providerIn.value,
      policyNumber: numIn.value.trim(),
      type: 'Family Floater',
      sumInsured: sumIn.value,
      holder: state.user.name,
      expiryDate: expIn.value,
      sharedWith: []
    });
    close();
    showToast('Insurance details saved privately.', 'success');
    await reloadAll();
  });
}

function renderNotifications(root) {
  root.appendChild(el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px;' }, [
    el('h2', { text: 'Notifications', className: 'mb-0' }),
    el('button', {
      type: 'button',
      className: 'btn btn--outline btn--sm',
      text: 'Mark all read',
      onClick: async () => {
        await DataService.markNotificationsRead(state.user.uid);
        await reloadAll();
      }
    })
  ]));

  if (!state.notifications.length) {
    renderEmptyState(root, { icon: 'fa-bell', title: 'No notifications yet', message: 'Appointment confirmations, rescheduling alerts, and updates appear here.' });
    return;
  }

  state.notifications.forEach((n) => {
    root.appendChild(el('article', {
      className: 'card mb-3',
      style: n.read ? '' : 'border-left:4px solid var(--primary);'
    }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:8px;' }, [
        el('strong', { text: n.title }),
        n.read
          ? el('span', { className: 'badge badge--neutral', text: 'Read' })
          : el('button', {
              type: 'button', className: 'btn btn--ghost btn--sm', text: 'Mark read',
              onClick: async () => { await DataService.markNotificationsRead(state.user.uid, n.id); await reloadAll(); }
            })
      ]),
      el('p', { className: 'text-sm text-muted mb-2', text: n.body }),
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;' }, [
        el('span', { className: 'text-xs text-muted', text: formatDateTimeHuman(n.createdAt) }),
        n.type === 'doctor_unavailable' ? el('button', { type: 'button', className: 'btn btn--primary btn--sm', text: 'Choose New Time', onClick: () => switchSection('appointments') }) : null
      ])
    ]));
  });
}

function renderProfile(root) {
  root.appendChild(el('h2', { text: 'My Profile' }));
  root.appendChild(el('div', { className: 'card' }, [
    el('p', { text: `Name: ${state.user.name}` }),
    el('p', { text: `Email: ${state.user.email}` }),
    el('p', { text: `Phone: ${state.user.phone || 'Not added'}` }),
    el('p', { className: 'mb-0', text: `Role: ${state.user.role}` })
  ]));
}

function switchSection(id) {
  state.activeSection = id;
  window.location.hash = id;
  renderSidebarAndNav();
  const root = document.getElementById('patient-content');
  clear(root);

  if (id === 'home') renderHome(root);
  else if (id === 'appointments') renderAppointments(root);
  else if (id === 'records') renderRecords(root);
  else if (id === 'prescriptions') renderPrescriptions(root);
  else if (id === 'assistance') renderAssistanceHistory(root);
  else if (id === 'messages') renderMessages(root);
  else if (id === 'insurance') renderInsurance(root);
  else if (id === 'notifications') renderNotifications(root);
  else renderProfile(root);
}

async function reloadAll() {
  const [apts, bundle, reqRes, docRes, notifs] = await Promise.all([
    DataService.getUserAppointments('patient', state.user.uid),
    DataService.getPatientBundle(state.user.uid),
    DataService.getPublicRequests(),
    DataService.getVerifiedDoctors(),
    DataService.getUserNotifications(state.user.uid)
  ]);
  state.appointments = apts;
  state.bundle = bundle;
  state.requests = reqRes.items;
  state.doctors = docRes.items;
  state.notifications = notifs;
  switchSection(state.activeSection);
}

async function init() {
  const guard = await enforceRouteGuard({ allowedRoles: ['patient', 'animal_owner', 'admin'] });
  if (!guard.allowed) {
    const root = document.getElementById('patient-content');
    renderEmptyState(root, { icon: 'fa-lock', title: 'Access restricted', message: guard.reason });
    return;
  }
  state.user = getCurrentUser();
  const hash = window.location.hash.replace('#', '');
  if (SECTIONS.some((s) => s.id === hash)) state.activeSection = hash;
  await reloadAll();
  if (state.notifications.some((n) => !n.read && n.type === 'doctor_unavailable')) {
    showToast('One of your appointments needs rescheduling due to doctor unavailability.', 'warning', 6000);
  }
  subscribeRealtimeSync(() => reloadAll());
}

init();

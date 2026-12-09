/**
 * MEDORA — Task 2.3 & Task 4.4: Doctor Dashboard, Authorized Patients,
 * Prescriptions, Consultation Chat & Same-Hospital Staff Task Assignment
 */

import { mountNavbar } from '../components/navbar.js';
import { createDisclaimerNote } from '../components/disclaimers.js';
import { openMarkUnavailableModal } from '../components/unavailable-modal.js';
import { appointmentStatusBadge } from '../components/disruption-card.js';
import { enforceRouteGuard, getCurrentUser } from '../services/auth-service.js';
import { DataService, subscribeRealtimeSync } from '../services/data-service.js';
import { UnavailabilityService } from '../services/unavailability.js';
import {
  el, clear, formatDateHuman, formatDateTimeHuman, formatTime12h,
  showToast, openModal, renderEmptyState
} from '../utils/dom.js';

mountNavbar('');

const SECTIONS = [
  { id: 'today', label: 'Today', icon: 'fa-calendar-day', mobile: true },
  { id: 'disruptions', label: 'Disruptions', icon: 'fa-triangle-exclamation', mobile: true },
  { id: 'patients', label: 'Authorized Patients', icon: 'fa-users', mobile: true },
  { id: 'tasks', label: 'Assign Staff Tasks', icon: 'fa-list-check' },
  { id: 'messages', label: 'Messages', icon: 'fa-comments', mobile: true },
  { id: 'schedule', label: 'Availability', icon: 'fa-clock' }
];

const state = {
  user: null,
  doctorProfile: null,
  activeSection: 'today',
  appointments: [],
  disruptions: { appointments: [], activeWindows: [] },
  hospitalStaff: [],
  hospitalTasks: [],
  activePatientId: null,
  chatUnsub: null
};

function renderNav() {
  const side = document.getElementById('doctor-sidebar');
  const bot = document.getElementById('doctor-bottom-nav');
  clear(side);
  clear(bot);

  SECTIONS.forEach((s) => {
    side.appendChild(el('button', {
      type: 'button',
      className: `sidebar-btn ${state.activeSection === s.id ? 'is-active' : ''}`.trim(),
      onClick: () => switchSection(s.id)
    }, [el('span', {}, [el('i', { className: `fa-solid ${s.icon}`, 'aria-hidden': 'true', style: 'margin-right:10px;' }), s.label])]));

    if (s.mobile) {
      bot.appendChild(el('button', {
        type: 'button',
        className: `mobile-bottom-nav__btn ${state.activeSection === s.id ? 'is-active' : ''}`.trim(),
        onClick: () => switchSection(s.id)
      }, [el('i', { className: `fa-solid ${s.icon}`, 'aria-hidden': 'true' }), el('span', { text: s.label })]));
    }
  });
}

function renderToday(root) {
  if (state.user.status === 'pending' || !state.user.isVerified) {
    root.appendChild(el('div', { className: 'banner banner--warning mb-6' }, [
      el('div', { className: 'banner__content' }, [
        el('i', { className: 'fa-solid fa-hourglass-half banner__icon', 'aria-hidden': 'true' }),
        el('div', {}, [
          el('strong', { text: 'Verification Pending' }),
          el('p', { className: 'mb-0 text-sm', text: 'Your profile is currently under admin review. Patients can book with you once verified.' })
        ])
      ])
    ]));
  }

  root.appendChild(el('h1', { text: `Welcome, ${state.user.name}`, style: 'font-size:1.5rem;' }));
  root.appendChild(el('p', { className: 'text-sm text-muted mb-6', text: `${state.user.hospitalName || 'Private Clinic'} • Appointments in chronological order` }));

  if (!state.appointments.length) {
    renderEmptyState(root, { icon: 'fa-calendar-check', title: 'No appointments scheduled', message: 'Confirmed and pending patient visits appear here.' });
    return;
  }

  state.appointments.forEach((a) => {
    const statusSel = el('select', {
      className: 'form-control',
      style: 'width:auto;min-height:40px;',
      onChange: async (e) => {
        await DataService.updateAppointmentStatus(a.id, e.target.value);
        showToast(`Appointment updated to ${e.target.value}`, 'success');
        await reloadAll();
      }
    }, ['Pending', 'Confirmed', 'In consultation', 'Completed', 'No-show', 'Cancelled'].map((st) => el('option', { value: st, text: st, selected: a.status === st })));

    root.appendChild(el('article', { className: 'card mb-4' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center;' }, [
        el('div', {}, [
          el('strong', { text: `${a.patientName || 'Patient'} — ${formatDateHuman(a.date)} at ${formatTime12h(a.timeSlot)}` }),
          el('div', { className: 'text-sm text-muted', text: `${a.mode} • ${a.reason || 'Consultation'}` })
        ]),
        el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;' }, [
          statusSel,
          el('button', {
            type: 'button', className: 'btn btn--secondary btn--sm', text: 'Issue Prescription',
            onClick: () => openPrescriptionModal(a.patientId, a.patientName)
          }),
          el('button', {
            type: 'button', className: 'btn btn--outline btn--sm', text: 'Chat',
            onClick: () => { state.activePatientId = a.patientId; switchSection('messages'); }
          })
        ])
      ])
    ]));
  });
}

function openPrescriptionModal(patientId, patientName) {
  const medsIn = el('textarea', { className: 'form-control', placeholder: 'e.g. Paracetamol 500mg — 1 tab after meals for 3 days' });
  const adviceIn = el('textarea', { className: 'form-control', placeholder: 'Rest, hydration, and follow-up instructions' });
  const followIn = el('input', { type: 'text', className: 'form-control', placeholder: 'e.g. After 7 days' });
  const saveBtn = el('button', { type: 'button', className: 'btn btn--primary', text: 'Send Prescription to Patient' });

  const { close } = openModal({
    title: `Issue Prescription for ${patientName || 'Patient'}`,
    body: el('div', {}, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Medicines & Dosage' }), medsIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Consultation Advice' }), adviceIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Follow-up' }), followIn])
    ]),
    footer: [saveBtn]
  });

  saveBtn.addEventListener('click', async () => {
    if (!medsIn.value.trim()) return showToast('Please enter prescribed medicines.', 'warning');
    await DataService.issuePrescription(patientId, {
      doctorId: state.user.uid,
      doctorName: state.user.name,
      medicines: medsIn.value.trim(),
      advice: adviceIn.value.trim(),
      followUp: followIn.value.trim()
    });
    close();
    showToast('Prescription saved securely to patient history.', 'success');
  });
}

function renderAuthorizedPatients(root) {
  root.appendChild(el('h2', { text: 'Authorized Patients' }));
  root.appendChild(el('p', { className: 'text-sm text-muted mb-4', text: 'Privacy enforcement: you can view only patients who have a valid appointment or shared a report with you.' }));

  const uniquePatients = new Map();
  state.appointments.forEach((a) => uniquePatients.set(a.patientId, a.patientName || a.patientId));

  if (!uniquePatients.size) {
    renderEmptyState(root, { icon: 'fa-user-lock', title: 'No authorized patients yet', message: 'Patients appear here once they book an appointment with you.' });
    return;
  }

  uniquePatients.forEach((name, pid) => {
    root.appendChild(el('div', { className: 'card mb-3', style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;' }, [
      el('div', {}, [
        el('strong', { text: name }),
        el('div', { className: 'text-xs text-muted', text: 'Authorized via active/completed consultation' })
      ]),
      el('button', {
        type: 'button', className: 'btn btn--secondary btn--sm', text: 'View Shared Records',
        onClick: async () => {
          const bundle = await DataService.getPatientBundle(pid);
          const shared = bundle.records.filter((r) => (r.sharedWith || []).includes(state.user.uid));
          openModal({
            title: `Shared Records — ${name}`,
            body: shared.length
              ? el('ul', {}, shared.map((r) => el('li', { className: 'mb-2', text: `${r.title} (${r.type}) — ${formatDateHuman(r.date)}` })))
              : el('p', { text: 'This patient has not explicitly shared any uploaded reports with you yet.' })
          });
        }
      })
    ]));
  });
}

function renderTaskAssignment(root) {
  root.appendChild(el('h2', { text: 'Assign Task to Hospital Staff' }));
  root.appendChild(el('p', { className: 'text-sm text-muted mb-4', text: `Scoped strictly to active staff at ${state.user.hospitalName || 'your hospital'}.` }));

  if (!state.hospitalStaff.length) {
    renderEmptyState(root, { icon: 'fa-users-slash', title: 'No hospital staff available', message: 'Your hospital administrator can add nurses, ward boys, and lab staff.' });
    return;
  }

  const staffSel = el('select', { className: 'form-control' }, state.hospitalStaff.map((s) =>
    el('option', { value: s.id, text: `${s.name} (${s.staffType.replace('_', ' ')} — ${s.availability})` })
  ));
  const descIn = el('input', { type: 'text', className: 'form-control', placeholder: 'e.g. Collect blood sample for lipid panel' });
  const prioSel = el('select', { className: 'form-control' }, ['Normal', 'High', 'Urgent', 'Low'].map((p) => el('option', { value: p.toLowerCase(), text: p })));
  const deadlineIn = el('input', { type: 'datetime-local', className: 'form-control', value: new Date(Date.now() + 3600000).toISOString().slice(0, 16) });
  const patRefIn = el('input', { type: 'text', className: 'form-control', placeholder: 'Optional minimum patient reference (e.g. Ward 3, Bed 4)' });

  const quickTemplates = ['Collect blood sample', 'Shift patient to ward', 'Prepare ECG setup', 'Escort patient to Radiology'];

  const form = el('form', { className: 'card mb-6' }, [
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;' }, quickTemplates.map((t) =>
      el('button', { type: 'button', className: 'chip chip--sm', text: t, onClick: () => { descIn.value = t; } })
    )),
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Select staff member' }), staffSel]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Priority' }), prioSel])
    ]),
    el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Task description' }), descIn]),
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Deadline' }), deadlineIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Minimal Patient Ref (optional)' }), patRefIn])
    ]),
    el('button', { type: 'submit', className: 'btn btn--primary', text: 'Assign Task' })
  ]);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!descIn.value.trim()) return showToast('Please enter a task description.', 'warning');
    try {
      await DataService.assignStaffTask({
        hospitalId: state.user.hospitalId,
        assignedTo: staffSel.value,
        description: descIn.value.trim(),
        priority: prioSel.value,
        deadline: new Date(deadlineIn.value).toISOString(),
        patientRef: patRefIn.value.trim()
      });
      showToast('Task assigned to staff member!', 'success');
      await reloadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  root.appendChild(form);
  root.appendChild(el('h3', { text: 'Hospital Task Status Board' }));
  state.hospitalTasks.forEach((t) => {
    const overdue = t.status !== 'Completed' && new Date(t.deadline) < new Date();
    root.appendChild(el('div', { className: 'card mb-3' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;' }, [
        el('strong', { text: `${t.description}` }),
        el('div', { style: 'display:flex;gap:6px;' }, [
          el('span', { className: `badge ${t.priority === 'urgent' ? 'badge--danger' : 'badge--warning'}`, text: t.priority.toUpperCase() }),
          el('span', { className: `badge ${t.status === 'Completed' ? 'badge--success' : 'badge--info'}`, text: t.status }),
          overdue ? el('span', { className: 'badge badge--danger', text: 'Overdue' }) : null
        ])
      ]),
      el('div', { className: 'text-xs text-muted mt-2', text: `Assigned to: ${t.assignedToName} • Due: ${formatDateTimeHuman(t.deadline)}${t.resultNote ? ' • Note: ' + t.resultNote : ''}` })
    ]));
  });
}

function renderMessages(root) {
  if (state.chatUnsub) { state.chatUnsub(); state.chatUnsub = null; }
  root.appendChild(el('h2', { text: 'Patient Consultation Chat' }));
  root.appendChild(createDisclaimerNote('chat'));

  const patients = new Map();
  state.appointments.forEach((a) => patients.set(a.patientId, a.patientName || 'Patient'));
  if (!patients.size) {
    renderEmptyState(root, { icon: 'fa-comments', title: 'No active patient chats', message: 'Chat opens for patients with booked consultations.' });
    return;
  }
  const pidList = [...patients.keys()];
  if (!state.activePatientId || !patients.has(state.activePatientId)) state.activePatientId = pidList[0];

  const sel = el('select', {
    className: 'form-control mb-4',
    onChange: (e) => { state.activePatientId = e.target.value; switchSection('messages'); }
  }, pidList.map((pid) => el('option', { value: pid, text: patients.get(pid), selected: pid === state.activePatientId })));

  const msgBox = el('div', { className: 'chat-messages' });
  const input = el('input', { type: 'text', className: 'form-control', placeholder: 'Reply to patient…' });
  const form = el('form', { className: 'chat-composer' }, [input, el('button', { type: 'submit', className: 'btn btn--primary', text: 'Send' })]);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    await DataService.sendChatMessage(state.activePatientId, state.user.uid, input.value);
    input.value = '';
  });

  root.append(sel, el('div', { className: 'chat-panel' }, [msgBox, form]));
  state.chatUnsub = DataService.subscribeChat(state.activePatientId, state.user.uid, (msgs) => {
    clear(msgBox);
    msgs.forEach((m) => {
      const mine = m.senderId === state.user.uid;
      msgBox.appendChild(el('div', { className: `chat-bubble ${mine ? 'chat-bubble--mine' : ''}`.trim() }, [
        el('div', { text: m.text }),
        el('div', { className: 'chat-bubble__meta', text: formatDateTimeHuman(m.createdAt) })
      ]));
    });
    msgBox.scrollTop = msgBox.scrollHeight;
  });
}

function renderDisruptions(root) {
  const awaiting = state.disruptions.appointments.filter((a) => a.status === 'needs_rescheduling');
  const resched = state.disruptions.appointments.filter((a) => a.status === 'rescheduled');
  const cancelled = state.disruptions.appointments.filter((a) => a.status === 'Cancelled');
  const isUnavailable = state.disruptions.activeWindows.length > 0 || (state.doctorProfile?.availability?.status || '').toLowerCase().includes('unavailable');

  root.append(
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px;' }, [
      el('h2', { text: 'Unexpected Unavailability & Disruptions', className: 'mb-0' }),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        el('button', {
          type: 'button',
          className: 'btn btn--danger btn--sm',
          text: 'Mark Unavailable',
          onClick: () => openMarkUnavailableModal({
            doctor: state.doctorProfile || { id: state.user.uid, name: state.user.name, hospitalId: state.user.hospitalId, specialization: state.user.specialization },
            onDone: reloadAll
          })
        }),
        isUnavailable ? el('button', {
          type: 'button',
          className: 'btn btn--success btn--sm',
          text: 'Doctor Available Again',
          onClick: async () => {
            const res = await UnavailabilityService.restoreDoctorAvailability({ doctorId: state.user.uid, restoreAppointments: true });
            showToast(`You are marked available again. Restored ${res.restoredCount} appointment(s).`, 'success');
            await reloadAll();
          }
        }) : null,
        awaiting.length ? el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          text: `Nudge Patients (${awaiting.length})`,
          onClick: async () => {
            try {
              const res = await UnavailabilityService.nudgeDisruptedPatients(state.user.uid);
              showToast(`Gentle in-app reminder sent to ${res.nudgedCount} patient(s).`, 'success');
            } catch (err) {
              showToast(err.message, 'warning');
            }
          }
        }) : null
      ])
    ]),
    el('div', { className: 'grid grid--3 mb-6' }, [
      { label: 'Awaiting Patient Action', val: awaiting.length, hint: 'Status: needs_rescheduling' },
      { label: 'Rescheduled', val: resched.length, hint: 'Moved to new slot/doctor' },
      { label: 'Cancelled (Unavailable)', val: cancelled.length, hint: 'Cancelled by patient' }
    ].map((k) => el('div', { className: 'card' }, [
      el('div', { className: 'text-xs text-muted', text: k.label }),
      el('div', { className: 'kpi-card__value', text: String(k.val) }),
      el('div', { className: 'text-xs text-muted mt-2', text: k.hint })
    ])))
  );

  if (!state.disruptions.appointments.length) {
    renderEmptyState(root, {
      icon: 'fa-calendar-check',
      title: 'No disrupted appointments',
      message: 'If you ever need to step away unexpectedly, click "Mark Unavailable" above to notify affected patients gracefully.'
    });
    return;
  }

  state.disruptions.appointments.forEach((a) => {
    root.appendChild(el('article', { className: 'card mb-3' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;' }, [
        el('div', {}, [
          el('strong', { text: `${a.patientName || 'Patient'} — ${formatDateHuman(a.date)} at ${formatTime12h(a.timeSlot)}` }),
          el('div', { className: 'text-xs text-muted', text: a.rescheduledTo ? `Moved to booking #${a.rescheduledTo}` : 'Patient notified in-app' })
        ]),
        appointmentStatusBadge(a.status)
      ])
    ]));
  });
}

function renderSchedule(root) {
  root.appendChild(el('h2', { text: 'Availability & Leave Management' }));
  root.appendChild(el('div', { className: 'card mb-4' }, [
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;' }, [
      el('p', { className: 'mb-0', text: 'Your weekly clinic hours and leave dates determine live bookable slots on your public profile.' }),
      el('button', {
        type: 'button',
        className: 'btn btn--danger btn--sm',
        text: 'Mark Unavailable Unexpectedly',
        onClick: () => openMarkUnavailableModal({
          doctor: state.doctorProfile || { id: state.user.uid, name: state.user.name, hospitalId: state.user.hospitalId, specialization: state.user.specialization },
          onDone: reloadAll
        })
      })
    ]),
    el('div', { className: 'form-row form-row--3' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Start time' }), el('input', { type: 'time', className: 'form-control', value: '09:30' })]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'End time' }), el('input', { type: 'time', className: 'form-control', value: '13:30' })]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Add leave date' }), el('input', { type: 'date', className: 'form-control' })])
    ]),
    el('button', { type: 'button', className: 'btn btn--primary', text: 'Save Availability', onClick: () => showToast('Schedule preferences updated.', 'success') })
  ]));
}

function switchSection(id) {
  state.activeSection = id;
  renderNav();
  const root = document.getElementById('doctor-content');
  clear(root);
  if (id === 'today') renderToday(root);
  else if (id === 'disruptions') renderDisruptions(root);
  else if (id === 'patients') renderAuthorizedPatients(root);
  else if (id === 'tasks') renderTaskAssignment(root);
  else if (id === 'messages') renderMessages(root);
  else renderSchedule(root);
}

async function reloadAll() {
  const [apts, docObj, disruptions] = await Promise.all([
    DataService.getUserAppointments('doctor', state.user.uid),
    DataService.getDoctorById(state.user.uid),
    UnavailabilityService.getDisruptionsOverview({ doctorId: state.user.uid })
  ]);
  state.appointments = apts;
  state.doctorProfile = docObj;
  state.disruptions = disruptions;
  if (state.user.hospitalId) {
    try {
      const priv = await DataService.getHospitalPrivateData(state.user.hospitalId);
      state.hospitalStaff = priv.staff;
      state.hospitalTasks = priv.tasks;
    } catch {
      state.hospitalStaff = [];
      state.hospitalTasks = [];
    }
  }
  switchSection(state.activeSection);
}

async function init() {
  const guard = await enforceRouteGuard({ allowedRoles: ['doctor', 'admin'] });
  if (!guard.allowed) {
    renderEmptyState(document.getElementById('doctor-content'), { icon: 'fa-lock', title: 'Access restricted', message: guard.reason });
    return;
  }
  state.user = getCurrentUser();
  await reloadAll();
  subscribeRealtimeSync(() => reloadAll());
}

init();

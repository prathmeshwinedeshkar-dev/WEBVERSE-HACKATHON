/**
 * MEDORA — Task 4.2, 4.3, 4.5: Hospital Admin Dashboard
 * Scoped strictly to `user.hospitalId` with Hospital A vs Hospital B isolation check.
 */

import { mountNavbar } from '../components/navbar.js';
import { openMarkUnavailableModal } from '../components/unavailable-modal.js';
import { appointmentStatusBadge } from '../components/disruption-card.js';
import { openReschedulePicker } from '../components/reschedule-picker.js';
import { enforceRouteGuard, getCurrentUser } from '../services/auth-service.js';
import { DataService, subscribeRealtimeSync } from '../services/data-service.js';
import { UnavailabilityService } from '../services/unavailability.js';
import {
  el, clear, formatDateHuman, formatDateTimeHuman, formatTime12h,
  showToast, openModal, renderEmptyState
} from '../utils/dom.js';

mountNavbar('');

const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: 'fa-chart-line', mobile: true },
  { id: 'disruptions', label: 'Affected Appointments', icon: 'fa-triangle-exclamation', mobile: true },
  { id: 'doctors', label: 'Doctors & Depts', icon: 'fa-user-doctor', mobile: true },
  { id: 'staff', label: 'Staff Management', icon: 'fa-users-gear', mobile: true },
  { id: 'appointments', label: 'Appointments', icon: 'fa-calendar-check' },
  { id: 'patients', label: 'Authorized Patients', icon: 'fa-file-medical' },
  { id: 'tasks', label: 'Staff Task Board', icon: 'fa-list-check' },
  { id: 'activity', label: 'Hospital Activity', icon: 'fa-shield-halved' }
];

const state = {
  user: null,
  hospitalId: null,
  activeSection: 'overview',
  priv: { staff: [], tasks: [], doctors: [], audit: [] },
  appointments: [],
  disruptions: { appointments: [], activeWindows: [] },
  disruptFilterDoc: '',
  disruptFilterStatus: '',
  charts: []
};

function destroyCharts() {
  state.charts.forEach((c) => c.destroy());
  state.charts = [];
}

function renderNav() {
  const side = document.getElementById('hosp-sidebar');
  const bot = document.getElementById('hosp-bottom-nav');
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
  side.appendChild(el('div', { className: 'sidebar-group-title mt-4', text: 'Operations' }));
  side.appendChild(el('a', { href: '../admin/command-centre.html', className: 'sidebar-btn' }, [
    el('span', {}, [el('i', { className: 'fa-solid fa-heart-pulse', 'aria-hidden': 'true', style: 'margin-right:10px;' }), 'Command Centre (Scoped)'])
  ]));
}

function renderOverview(root) {
  const pendingApts = state.appointments.filter((a) => a.status === 'Pending').length;
  const activeTasks = state.priv.tasks.filter((t) => t.status !== 'Completed').length;
  const unresolvedDisrupted = state.disruptions.appointments.filter((a) => a.status === 'needs_rescheduling').length;

  root.append(
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px;' }, [
      el('div', {}, [
        el('div', { className: 'badge badge--success mb-2' }, [el('i', { className: 'fa-solid fa-shield-check', 'aria-hidden': 'true' }), `Verified Hospital (${state.hospitalId})`]),
        el('h1', { text: state.user.hospitalName || 'Hospital Administration', style: 'font-size:1.55rem;margin:0;' })
      ]),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        el('a', { href: '../admin/command-centre.html', className: 'btn btn--secondary btn--sm', text: 'Open Hospital Command Centre' }),
        el('button', {
          type: 'button',
          className: 'btn btn--outline btn--sm',
          text: 'Test Hospital B Isolation Rule',
          onClick: async () => {
            const otherHosp = state.hospitalId === 'hosp-sahyadri' ? 'hosp-ruby' : 'hosp-sahyadri';
            try {
              await DataService.getHospitalPrivateData(otherHosp);
              showToast('Admin override allowed reading other hospital.', 'info');
            } catch (err) {
              openModal({
                title: 'Security Isolation Verified',
                body: el('div', {}, [
                  el('div', { className: 'badge badge--success mb-3', text: 'Cross-Hospital Access Denied' }),
                  el('p', { text: `Attempted to read private staff/tasks of ${otherHosp} while scoped to ${state.hospitalId}.` }),
                  el('code', { style: 'display:block;padding:10px;background:var(--bg-surface);border-radius:8px;font-size:12px;', text: err.message })
                ])
              });
            }
          }
        })
      ])
    ]),

    el('div', { className: 'grid grid--4 mb-6' }, [
      { label: 'Doctors', val: state.priv.doctors.length, hint: 'Verified in this hospital' },
      { label: 'Affected Appointments', val: unresolvedDisrupted, hint: 'Doctor unavailable — view queue →', go: () => switchSection('disruptions') },
      { label: 'Pending Appointments', val: pendingApts, hint: 'Awaiting confirmation' },
      { label: 'Open Staff Tasks', val: activeTasks, hint: 'To do or in progress' }
    ].map((k) => el('div', {
      className: `card ${k.go ? 'card--interactive' : ''}`.trim(),
      style: k.go ? 'cursor:pointer;' : '',
      onClick: k.go || undefined
    }, [
      el('div', { className: 'text-xs text-muted', text: k.label }),
      el('div', { className: 'kpi-card__value', text: String(k.val) }),
      el('div', { className: 'text-xs text-muted mt-2', text: k.hint })
    ]))),

    el('div', { className: 'grid grid--2' }, [
      el('div', { className: 'card' }, [
        el('h3', { text: 'Appointments by Status' }),
        el('div', { className: 'chart-box' }, [el('canvas', { id: 'hosp-chart-apts', 'aria-label': 'Hospital appointments by status chart' })])
      ]),
      el('div', { className: 'card' }, [
        el('h3', { text: 'Staff Tasks by Status' }),
        el('div', { className: 'chart-box' }, [el('canvas', { id: 'hosp-chart-tasks', 'aria-label': 'Hospital staff tasks by status chart' })])
      ])
    ])
  );

  if (typeof Chart !== 'undefined') {
    const aptCounts = ['Pending', 'Confirmed', 'Completed', 'Cancelled'].map((s) => state.appointments.filter((a) => a.status === s).length);
    const taskCounts = ['To do', 'In progress', 'Completed'].map((s) => state.priv.tasks.filter((t) => t.status === s).length);

    state.charts.push(new Chart(document.getElementById('hosp-chart-apts'), {
      type: 'bar',
      data: { labels: ['Pending', 'Confirmed', 'Completed', 'Cancelled'], datasets: [{ label: 'Appointments', data: aptCounts, backgroundColor: ['#FFD166', '#3B82C4', '#15803D', '#DC2626'] }] },
      options: { responsive: true, maintainAspectRatio: false }
    }));

    state.charts.push(new Chart(document.getElementById('hosp-chart-tasks'), {
      type: 'doughnut',
      data: { labels: ['To do', 'In progress', 'Completed'], datasets: [{ data: taskCounts, backgroundColor: ['#D97706', '#3B82C4', '#15803D'] }] },
      options: { responsive: true, maintainAspectRatio: false }
    }));
  }
}

function renderDoctors(root) {
  root.appendChild(el('h2', { text: 'Hospital Doctors & Departments' }));
  state.priv.doctors.forEach((d) => {
    const isUnavail = (d.availability?.status || '').toLowerCase().includes('unavailable');
    root.appendChild(el('div', { className: 'card mb-3', style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;' }, [
      el('div', {}, [
        el('strong', { text: d.name }),
        el('div', { className: 'text-sm text-muted', text: `${d.specialization} • ${(d.qualifications || []).join(', ')}` })
      ]),
      el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;' }, [
        el('span', { className: `badge ${isUnavail ? 'badge--danger' : 'badge--success'}`, text: isUnavail ? 'Unavailable' : 'Available' }),
        isUnavail ? el('button', {
          type: 'button', className: 'btn btn--success btn--sm', text: 'Doctor Available Again',
          onClick: async () => {
            const res = await UnavailabilityService.restoreDoctorAvailability({ doctorId: d.id, restoreAppointments: true });
            showToast(`${d.name} available again (${res.restoredCount} appointment(s) restored).`, 'success');
            await reloadAll();
          }
        }) : el('button', {
          type: 'button', className: 'btn btn--danger btn--sm', text: 'Mark Unavailable',
          onClick: () => openMarkUnavailableModal({ doctor: d, onDone: reloadAll })
        })
      ])
    ]));
  });
}

function renderAffectedAppointments(root) {
  root.appendChild(el('h2', { text: 'Affected Appointments (Doctor Unavailability)' }));
  const docSel = el('select', { className: 'form-control', onChange: (e) => { state.disruptFilterDoc = e.target.value; switchSection('disruptions'); } }, [
    el('option', { value: '', text: 'All hospital doctors' }),
    ...state.priv.doctors.map((d) => el('option', { value: d.id, text: d.name, selected: state.disruptFilterDoc === d.id }))
  ]);
  const stSel = el('select', { className: 'form-control', onChange: (e) => { state.disruptFilterStatus = e.target.value; switchSection('disruptions'); } }, [
    el('option', { value: '', text: 'All statuses' }),
    ...['needs_rescheduling', 'rescheduled', 'Cancelled'].map((s) => el('option', { value: s, text: s, selected: state.disruptFilterStatus === s }))
  ]);
  root.appendChild(el('div', { className: 'filter-bar' }, [docSel, stSel]));

  const filtered = state.disruptions.appointments.filter((a) =>
    (!state.disruptFilterDoc || a.doctorId === state.disruptFilterDoc) &&
    (!state.disruptFilterStatus || a.status === state.disruptFilterStatus)
  );

  if (!filtered.length) {
    renderEmptyState(root, { icon: 'fa-calendar-check', title: 'No affected appointments', message: 'Disrupted appointments at this hospital appear here.' });
    return;
  }

  filtered.forEach((a) => {
    root.appendChild(el('div', { className: 'card mb-3', style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center;' }, [
      el('div', {}, [
        el('strong', { text: `${a.patientName || 'Patient'} → ${a.doctorName}` }),
        el('div', { className: 'text-sm text-muted', text: `${formatDateHuman(a.date)} at ${formatTime12h(a.timeSlot)}${a.attentionReason ? ' • ' + a.attentionReason : ''}` })
      ]),
      el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;' }, [
        appointmentStatusBadge(a.status),
        a.status === 'needs_rescheduling' ? el('button', {
          type: 'button', className: 'btn btn--primary btn--sm', text: 'Assist Reschedule',
          onClick: () => openReschedulePicker({ appointment: a, onDone: reloadAll })
        }) : null
      ])
    ]));
  });
}

function renderStaff(root) {
  root.appendChild(el('h2', { text: 'Staff Management' }));
  const nameIn = el('input', { type: 'text', className: 'form-control', placeholder: 'Staff member name' });
  const emailIn = el('input', { type: 'email', className: 'form-control', placeholder: 'Staff email' });
  const phoneIn = el('input', { type: 'tel', className: 'form-control', placeholder: 'Mobile number' });
  const typeSel = el('select', { className: 'form-control' }, [
    ['nurse', 'Nurse'], ['ward_boy', 'Ward Boy'], ['receptionist', 'Receptionist'], ['lab_staff', 'Lab Staff'], ['other', 'Other']
  ].map(([val, lbl]) => el('option', { value: val, text: lbl })));
  const deptIn = el('input', { type: 'text', className: 'form-control', placeholder: 'Department (e.g. Cardiology Ward)' });
  const shiftIn = el('input', { type: 'text', className: 'form-control', value: 'Morning (7 AM - 3 PM)' });

  const form = el('form', { className: 'card mb-6' }, [
    el('h3', { text: 'Add Staff Member to This Hospital' }),
    el('div', { className: 'form-row form-row--3' }, [nameIn, emailIn, phoneIn]),
    el('div', { className: 'form-row form-row--3 mt-4' }, [typeSel, deptIn, shiftIn]),
    el('button', { type: 'submit', className: 'btn btn--primary mt-4', text: 'Create Staff Account' })
  ]);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!nameIn.value.trim() || !emailIn.value.includes('@')) return showToast('Please enter staff name and valid email.', 'warning');
    await DataService.createHospitalStaff({
      name: nameIn.value.trim(),
      email: emailIn.value.trim(),
      phone: phoneIn.value.trim(),
      staffType: typeSel.value,
      department: deptIn.value.trim() || 'General',
      shift: shiftIn.value.trim()
    });
    showToast('Staff member added to your hospital.', 'success');
    await reloadAll();
  });

  root.appendChild(form);

  const tableWrap = el('div', { className: 'table-wrap' });
  const table = el('table', { className: 'data-table data-table--responsive' }, [
    el('thead', {}, [el('tr', {}, ['Name', 'Role', 'Department', 'Shift', 'Availability'].map((h) => el('th', { text: h })))]),
    el('tbody', {}, state.priv.staff.map((s) => el('tr', {}, [
      el('td', { dataset: { label: 'Name' }, text: s.name }),
      el('td', { dataset: { label: 'Role' }, text: s.staffType.replace('_', ' ') }),
      el('td', { dataset: { label: 'Department' }, text: s.department }),
      el('td', { dataset: { label: 'Shift' }, text: s.shift }),
      el('td', { dataset: { label: 'Availability' } }, [el('span', { className: 'badge badge--success', text: s.availability })])
    ])))
  ]);
  tableWrap.appendChild(table);
  root.appendChild(tableWrap);
}

function renderAppointments(root) {
  root.appendChild(el('h2', { text: 'Hospital Appointments' }));
  if (!state.appointments.length) {
    renderEmptyState(root, { icon: 'fa-calendar', title: 'No appointments yet', message: 'Patient bookings for your hospital doctors appear here.' });
    return;
  }
  state.appointments.forEach((a) => {
    root.appendChild(el('div', { className: 'card mb-3', style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center;' }, [
      el('div', {}, [
        el('strong', { text: `${a.patientName} → ${a.doctorName}` }),
        el('div', { className: 'text-sm text-muted', text: `${formatDateHuman(a.date)} at ${formatTime12h(a.timeSlot)} • Status: ${a.status}` })
      ]),
      el('div', { style: 'display:flex;gap:8px;' }, [
        a.status === 'Pending' ? el('button', { type: 'button', className: 'btn btn--success btn--sm', text: 'Confirm', onClick: async () => { await DataService.updateAppointmentStatus(a.id, 'Confirmed'); await reloadAll(); } }) : null,
        a.status === 'Pending' ? el('button', { type: 'button', className: 'btn btn--danger btn--sm', text: 'Reject', onClick: async () => { await DataService.updateAppointmentStatus(a.id, 'Rejected'); await reloadAll(); } }) : null
      ])
    ]));
  });
}

function renderAuthorizedPatients(root) {
  root.appendChild(el('h2', { text: 'Authorized Patient Records' }));
  root.appendChild(el('p', { className: 'text-sm text-muted mb-4', text: 'Privacy enforcement: only patients with an appointment or explicit share with this hospital are listed.' }));
  const seen = new Map();
  state.appointments.forEach((a) => seen.set(a.patientId, a));
  seen.forEach((a) => {
    root.appendChild(el('div', { className: 'card mb-3' }, [
      el('strong', { text: a.patientName || 'Patient' }),
      el('div', { className: 'text-xs text-muted', text: `Authorized via appointment with ${a.doctorName} on ${formatDateHuman(a.date)}` })
    ]));
  });
}

function renderTasks(root) {
  root.appendChild(el('h2', { text: 'Hospital Staff Task Board' }));
  state.priv.tasks.forEach((t) => {
    root.appendChild(el('div', { className: 'card mb-3' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;' }, [
        el('strong', { text: t.description }),
        el('span', { className: `badge ${t.status === 'Completed' ? 'badge--success' : 'badge--info'}`, text: t.status })
      ]),
      el('div', { className: 'text-xs text-muted mt-2', text: `Assigned by ${t.assignedByName} → ${t.assignedToName} • Priority: ${t.priority}` })
    ]));
  });
}

function renderActivity(root) {
  root.appendChild(el('h2', { text: 'Hospital Scoped Activity Feed' }));
  state.priv.audit.forEach((log) => {
    root.appendChild(el('div', { className: 'card mb-3' }, [
      el('strong', { text: log.action }),
      el('p', { className: 'text-sm text-muted mb-1', text: log.summary }),
      el('div', { className: 'text-xs text-muted', text: formatDateTimeHuman(log.timestamp) })
    ]));
  });
}

function switchSection(id) {
  state.activeSection = id;
  destroyCharts();
  renderNav();
  const root = document.getElementById('hosp-content');
  clear(root);
  if (id === 'overview') renderOverview(root);
  else if (id === 'disruptions') renderAffectedAppointments(root);
  else if (id === 'doctors') renderDoctors(root);
  else if (id === 'staff') renderStaff(root);
  else if (id === 'appointments') renderAppointments(root);
  else if (id === 'patients') renderAuthorizedPatients(root);
  else if (id === 'tasks') renderTasks(root);
  else renderActivity(root);
}

async function reloadAll() {
  const [priv, apts, disruptions] = await Promise.all([
    DataService.getHospitalPrivateData(state.hospitalId),
    DataService.getUserAppointments('hospital_admin', state.user.uid, state.hospitalId),
    UnavailabilityService.getDisruptionsOverview({ hospitalId: state.hospitalId })
  ]);
  state.priv = priv;
  state.appointments = apts;
  state.disruptions = disruptions;
  switchSection(state.activeSection);
}

async function init() {
  const guard = await enforceRouteGuard({ allowedRoles: ['hospital_admin', 'admin'] });
  if (!guard.allowed) {
    renderEmptyState(document.getElementById('hosp-content'), { icon: 'fa-lock', title: 'You don’t have access to this page.', message: guard.reason });
    return;
  }
  state.user = getCurrentUser();
  state.hospitalId = state.user.hospitalId || 'hosp-sahyadri';
  await reloadAll();
  subscribeRealtimeSync(() => reloadAll());
}

init();

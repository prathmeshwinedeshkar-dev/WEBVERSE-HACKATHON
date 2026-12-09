/**
 * MEDORA — Task 4.3: Phone-First Hospital Staff Shift & Task Dashboard
 * Supports Nurse, Ward Boy, Receptionist, Lab Staff, Other with strict task-only scope.
 */

import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';
import { openMarkUnavailableModal } from '../components/unavailable-modal.js';
import { openReschedulePicker } from '../components/reschedule-picker.js';
import { appointmentStatusBadge } from '../components/disruption-card.js';
import { enforceRouteGuard, getCurrentUser } from '../services/auth-service.js';
import { DataService, subscribeRealtimeSync } from '../services/data-service.js';
import { UnavailabilityService } from '../services/unavailability.js';
import { el, clear, formatDateTimeHuman, formatTime12h, showToast, renderEmptyState } from '../utils/dom.js';

mountNavbar('');
mountFooter();

const state = {
  user: null,
  tab: 'active',
  availability: 'On duty',
  tasks: [],
  hospitalDoctors: [],
  disruptedApts: []
};

function priorityWeight(p) {
  return p === 'urgent' ? 0 : p === 'high' ? 1 : p === 'normal' ? 2 : 3;
}

function render() {
  const root = document.getElementById('staff-content');
  clear(root);

  const staffTypeLabel = (state.user.staffType || 'nurse').replace('_', ' ');

  root.append(
    el('div', { className: 'card mb-4' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;' }, [
        el('div', {}, [
          el('span', { className: 'badge badge--info mb-2', text: `${staffTypeLabel.toUpperCase()} • ${state.user.hospitalName || state.user.hospitalId}` }),
          el('h1', { text: `Shift Tasks — ${state.user.name}`, style: 'font-size:1.45rem;margin:0;' })
        ]),
        el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, ['On duty', 'Off duty', 'On leave'].map((av) =>
          el('button', {
            type: 'button',
            className: `chip ${state.availability === av ? 'is-active' : ''}`.trim(),
            text: av,
            onClick: () => { state.availability = av; showToast(`Shift status set to ${av}`, 'success'); render(); }
          })
        ))
      ])
    ]),

    el('div', { className: 'tabs' }, [
      el('button', { type: 'button', className: `chip ${state.tab === 'active' ? 'is-active' : ''}`.trim(), text: 'Active Tasks', onClick: () => { state.tab = 'active'; render(); } }),
      el('button', { type: 'button', className: `chip ${state.tab === 'completed' ? 'is-active' : ''}`.trim(), text: 'Completed History', onClick: () => { state.tab = 'completed'; render(); } }),
      state.user.staffType === 'receptionist' ? el('button', {
        type: 'button',
        className: `chip ${state.tab === 'reception' ? 'is-active' : ''}`.trim(),
        text: `Receptionist Reschedule (${state.disruptedApts.length})`,
        onClick: () => { state.tab = 'reception'; render(); }
      }) : null
    ])
  );

  if (state.tab === 'reception' && state.user.staffType === 'receptionist') {
    root.appendChild(el('h3', { text: 'Hospital Doctors — Unavailability Control' }));
    state.hospitalDoctors.forEach((d) => {
      root.appendChild(el('div', { className: 'card mb-3', style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;' }, [
        el('div', {}, [el('strong', { text: d.name }), el('div', { className: 'text-xs text-muted', text: d.specialization })]),
        el('button', {
          type: 'button', className: 'btn btn--danger btn--sm', text: 'Mark Unavailable',
          onClick: () => openMarkUnavailableModal({ doctor: d, onDone: loadTasks })
        })
      ]));
    });
    root.appendChild(el('h3', { text: 'Assist Disrupted Patients', className: 'mt-6' }));
    state.disruptedApts.forEach((a) => {
      root.appendChild(el('div', { className: 'card mb-3', style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;' }, [
        el('div', {}, [
          el('strong', { text: `${a.patientName} — ${a.doctorName}` }),
          el('div', { className: 'text-xs text-muted', text: `${a.date} ${formatTime12h(a.timeSlot)}` })
        ]),
        el('div', { style: 'display:flex;gap:8px;align-items:center;' }, [
          appointmentStatusBadge(a.status),
          el('button', {
            type: 'button', className: 'btn btn--primary btn--sm', text: 'Assist Reschedule',
            onClick: () => openReschedulePicker({ appointment: a, onDone: loadTasks })
          })
        ])
      ]));
    });
    return;
  }

  const myTasks = state.tasks
    .filter((t) => t.assignedTo === state.user.uid || state.user.role === 'admin')
    .filter((t) => state.tab === 'active' ? t.status !== 'Completed' && t.status !== 'Cancelled' : t.status === 'Completed')
    .sort((a, b) => priorityWeight(a.priority) - priorityWeight(b.priority));

  if (!myTasks.length) {
    renderEmptyState(root, {
      icon: 'fa-clipboard-check',
      title: state.tab === 'active' ? 'All caught up!' : 'No completed tasks yet',
      message: state.tab === 'active' ? 'You have no pending shift tasks right now.' : 'Tasks you finish will appear here with completion timestamps.'
    });
    return;
  }

  myTasks.forEach((t) => {
    const noteIn = el('input', { type: 'text', className: 'form-control mt-2', placeholder: state.user.staffType === 'lab_staff' ? 'Optional lab result note…' : 'Optional progress note…' });
    const prioCls = t.priority === 'urgent' ? 'badge--danger' : t.priority === 'high' ? 'badge--warning' : 'badge--info';

    root.appendChild(el('article', { className: 'card mb-4' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;' }, [
        el('span', { className: `badge ${prioCls}`, text: t.priority.toUpperCase() }),
        el('span', { className: 'badge badge--neutral', text: t.status })
      ]),
      el('h3', { text: t.description, style: 'font-size:1.1rem;' }),
      el('div', { className: 'text-xs text-muted mb-2', text: `Assigned by: ${t.assignedByName} • Due: ${formatDateTimeHuman(t.deadline)}` }),
      t.patientRef ? el('div', { className: 'text-xs mb-3', style: 'color:var(--primary-dark);', text: `Task context: ${t.patientRef}` }) : null,
      state.tab === 'active' ? el('div', {}, [
        noteIn,
        el('div', { style: 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;' }, [
          t.status === 'To do' ? el('button', {
            type: 'button', className: 'btn btn--primary btn--sm', style: 'flex:1;', text: 'Start Task (In Progress)',
            onClick: async () => {
              await DataService.updateStaffTaskStatus(t.hospitalId, t.id, 'In progress', noteIn.value.trim());
              showToast('Marked In progress — doctor notified live.', 'info');
              await loadTasks();
            }
          }) : null,
          el('button', {
            type: 'button', className: 'btn btn--success btn--sm', style: 'flex:1;', text: 'Mark Done',
            onClick: async () => {
              await DataService.updateStaffTaskStatus(t.hospitalId, t.id, 'Completed', noteIn.value.trim());
              showToast('Great work! Task marked Done.', 'success');
              await loadTasks();
            }
          })
        ])
      ]) : el('div', { className: 'text-xs text-muted', text: `Completed: ${formatDateTimeHuman(t.completedAt || t.updatedAt)}${t.resultNote ? ' • Note: ' + t.resultNote : ''}` })
    ]));
  });
}

async function loadTasks() {
  const hospId = state.user.hospitalId || 'hosp-sahyadri';
  const priv = await DataService.getHospitalPrivateData(hospId);
  state.tasks = priv.tasks;
  state.hospitalDoctors = priv.doctors || [];
  if (state.user.staffType === 'receptionist') {
    const dis = await UnavailabilityService.getDisruptionsOverview({ hospitalId: hospId });
    state.disruptedApts = dis.appointments.filter((a) => a.status === 'needs_rescheduling');
  }
  render();
}

async function init() {
  const guard = await enforceRouteGuard({ allowedRoles: ['hospital_staff', 'hospital_admin', 'admin'] });
  if (!guard.allowed) {
    renderEmptyState(document.getElementById('staff-content'), { icon: 'fa-lock', title: 'You don’t have access to this page.', message: guard.reason });
    return;
  }
  state.user = getCurrentUser();
  await loadTasks();
  subscribeRealtimeSync(() => loadTasks());
}

init();

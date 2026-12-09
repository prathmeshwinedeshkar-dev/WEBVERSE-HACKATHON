/**
 * MEDORA — Feature B: Wakanda Medical Response System (Command Centre Page)
 * Built with existing admin layout, stat cards, tables, badges, Chart.js,
 * real-time live synchronization, and Simulation Mode controls.
 */

import { mountNavbar } from '../components/navbar.js';
import { enforceRouteGuard, getCurrentUser } from '../services/auth-service.js';
import { CommandCentreService, COMMAND_CENTRE_RULES } from '../services/command-centre.js';
import { UnavailabilityService } from '../services/unavailability.js';
import { DataService } from '../services/data-service.js';
import { renderAttentionQueue } from '../components/attention-queue.js';
import { el, clear, formatDateTimeHuman, formatTime12h, showToast, renderEmptyState, rootPath } from '../utils/dom.js';

mountNavbar('');

const state = {
  user: null,
  hospitalId: null,
  snapshot: null,
  showTableFallback: false,
  chart: null
};

function renderSidebar() {
  const side = document.getElementById('cc-sidebar');
  const bot = document.getElementById('cc-bottom-nav');
  clear(side);
  clear(bot);

  const items = [
    { label: 'Command Centre', icon: 'fa-heart-pulse', href: 'command-centre.html', active: true },
    { label: 'Admin Analytics', icon: 'fa-chart-pie', href: state.user?.role === 'hospital_admin' ? '../hospital/dashboard.html' : 'dashboard.html' },
    { label: 'Emergency Hub', icon: 'fa-kit-medical', href: '../emergency/index.html' },
    { label: 'Public Discovery', icon: 'fa-house', href: '../index.html' }
  ];

  side.appendChild(el('div', { className: 'sidebar-group-title', text: 'Operations' }));
  items.forEach((it) => {
    side.appendChild(el('a', { href: it.href, className: `sidebar-btn ${it.active ? 'is-active' : ''}`.trim() }, [
      el('span', {}, [el('i', { className: `fa-solid ${it.icon}`, 'aria-hidden': 'true', style: 'margin-right:10px;' }), it.label])
    ]));
    bot.appendChild(el('a', { href: it.href, className: `mobile-bottom-nav__btn ${it.active ? 'is-active' : ''}`.trim() }, [
      el('i', { className: `fa-solid ${it.icon}`, 'aria-hidden': 'true' }),
      el('span', { text: it.label.split(' ')[0] })
    ]));
  });
}

function renderSnapshot(snap) {
  state.snapshot = snap;
  if (state.chart) { state.chart.destroy(); state.chart = null; }
  const root = document.getElementById('cc-root');
  clear(root);

  const todayStr = new Date().toISOString().split('T')[0];

  // Header + Deterministic System Status Badge
  root.append(
    el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;margin-bottom:20px;' }, [
      el('div', {}, [
        el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px;' }, [
          el('span', { className: `badge ${snap.systemStatus.badgeClass}` }, [
            el('i', { className: `fa-solid ${snap.systemStatus.icon}`, 'aria-hidden': 'true' }),
            `System status: ${snap.systemStatus.level}`
          ]),
          el('span', { className: 'badge badge--neutral', text: state.hospitalId ? `Scoped: ${state.hospitalId}` : 'Platform-Wide View' }),
          el('span', { className: 'text-xs text-muted', text: `Live synced • ${formatDateTimeHuman(snap.updatedAt)}` })
        ]),
        el('h1', { text: 'Wakanda Medical Response System', style: 'font-size:1.6rem;margin-bottom:4px;' }),
        el('p', { className: 'text-sm text-muted mb-0', text: snap.systemStatus.explanation })
      ]),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        el('button', {
          type: 'button',
          className: 'btn btn--outline btn--sm',
          text: state.showTableFallback ? 'View Disruption Chart' : 'View as Table',
          onClick: () => { state.showTableFallback = !state.showTableFallback; renderSnapshot(state.snapshot); }
        })
      ])
    ]),

    // Simulation Mode Banner (Admin / Provider only, uses real UnavailabilityService code path)
    el('div', { className: 'banner banner--warning mb-6', role: 'region', 'aria-label': 'Simulation mode controls' }, [
      el('div', { className: 'banner__content' }, [
        el('i', { className: 'fa-solid fa-flask banner__icon', 'aria-hidden': 'true' }),
        el('div', {}, [
          el('strong', { text: 'Simulation Mode (Real Transaction Path)' }),
          el('p', { className: 'text-xs mb-0', text: 'Trigger real unavailability flows for demo without external services. Changes sync live across Patient, Doctor, Hospital, and Command Centre tabs.' })
        ])
      ]),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        el('button', {
          type: 'button',
          className: 'btn btn--danger btn--sm',
          text: 'Simulate: Dr. Milind Gadkari unavailable today',
          onClick: async () => {
            const res = await UnavailabilityService.markDoctorUnavailable({
              doctorId: 'doc-gadkari',
              scope: 'range',
              startDate: todayStr,
              endDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
              reasonCode: 'emergency_duty'
            });
            showToast(`Simulated unavailability: ${res.affectedCount} appointment(s) marked "Doctor unavailable, action needed".`, 'warning');
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          text: 'Simulate: Dr. Bende (Neurology uncovered)',
          onClick: async () => {
            const res = await UnavailabilityService.markDoctorUnavailable({
              doctorId: 'doc-bende',
              scope: 'range',
              startDate: todayStr,
              endDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
              reasonCode: 'unexpected_unavailability'
            });
            showToast(`Neurology specialty uncovered! ${res.affectedCount} booking(s) flagged for admin attention.`, 'warning');
          }
        }),
        el('button', {
          type: 'button',
          className: 'btn btn--outline btn--sm',
          text: 'Reset demo scenario',
          onClick: async () => {
            await DataService.seedLiveFirestore();
            showToast('Demo scenario restored to baseline.', 'success');
          }
        })
      ])
    ]),

    // 4 Required KPI Stat Cards
    el('div', { className: 'grid grid--4 mb-6' }, [
      { label: 'Available Professionals', val: snap.availableDoctors.length, hint: `${snap.unavailableDoctors.length} currently unavailable` },
      { label: 'Disrupted Appointments', val: snap.disrupted.unresolvedCount, hint: `${snap.disrupted.rescheduled.length} rescheduled • ${snap.disrupted.cancelledDisrupted.length} cancelled` },
      { label: 'Pending Assistance Requests', val: snap.pendingRequests.length, hint: `${snap.pendingRequests.filter((r) => r.priority === 'critical').length} critical priority` },
      { label: 'Available Volunteers', val: snap.availableVolunteers.length, hint: `${snap.allVolunteers.length} registered volunteers` }
    ].map((k) => el('div', { className: 'card' }, [
      el('div', { className: 'text-xs text-muted', text: k.label }),
      el('div', { className: 'kpi-card__value', text: String(k.val) }),
      el('div', { className: 'text-xs text-muted mt-2', text: k.hint })
    ])))
  );

  // Panel 5: Highlighted Administrative Attention Queue
  const attSection = el('section', { className: 'mb-6' }, [
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;' }, [
      el('h2', { text: `Situations Requiring Administrative Attention (${snap.attentionQueue.length})`, className: 'mb-0', style: 'font-size:1.25rem;' }),
      el('span', { className: 'text-xs text-muted', text: `Rules: <${COMMAND_CENTRE_RULES.imminentHoursThreshold}h unresolved • >=${COMMAND_CENTRE_RULES.urgentRequestWaitMinutes}m urgent wait • >=${COMMAND_CENTRE_RULES.largeDisruptionThreshold} affected` })
    ])
  ]);
  const queueBox = el('div');
  attSection.appendChild(queueBox);
  root.appendChild(attSection);
  renderAttentionQueue(queueBox, snap.attentionQueue);

  // Disrupted Appointments Chart or Table + Live Lists
  const midGrid = el('div', { className: 'grid grid--2 mb-6' });

  if (state.showTableFallback) {
    midGrid.appendChild(el('div', { className: 'card' }, [
      el('h3', { text: 'Disrupted Appointments Breakdown (Table)' }),
      el('table', { className: 'data-table' }, [
        el('thead', {}, [el('tr', {}, [el('th', { text: 'Status' }), el('th', { text: 'Count' })])]),
        el('tbody', {}, [
          el('tr', {}, [el('td', { text: 'Doctor unavailable, action needed' }), el('td', { text: String(snap.disrupted.needsRescheduling.length) })]),
          el('tr', {}, [el('td', { text: 'Rescheduled' }), el('td', { text: String(snap.disrupted.rescheduled.length) })]),
          el('tr', {}, [el('td', { text: 'Cancelled (doctor unavailable)' }), el('td', { text: String(snap.disrupted.cancelledDisrupted.length) })])
        ])
      ])
    ]));
  } else {
    midGrid.appendChild(el('div', { className: 'card' }, [
      el('h3', { text: 'Disrupted Appointments by Status' }),
      el('div', { className: 'chart-box' }, [el('canvas', { id: 'cc-disruption-chart', 'aria-label': 'Disrupted appointments by status chart' })])
    ]));
  }

  // Available Healthcare Professionals Table
  midGrid.appendChild(el('div', { className: 'card' }, [
    el('h3', { text: 'Healthcare Professionals Availability' }),
    el('div', { className: 'table-wrap', style: 'max-height:270px;overflow-y:auto;' }, [
      el('table', { className: 'data-table data-table--responsive' }, [
        el('thead', {}, [el('tr', {}, ['Doctor', 'Specialty', 'Status', 'Action'].map((h) => el('th', { text: h })))]),
        el('tbody', {}, [...snap.unavailableDoctors, ...snap.availableDoctors].map((d) => {
          const isUnavail = snap.unavailableDoctors.some((u) => u.id === d.id);
          return el('tr', {}, [
            el('td', { dataset: { label: 'Doctor' }, text: d.name }),
            el('td', { dataset: { label: 'Specialty' }, text: d.specialization }),
            el('td', { dataset: { label: 'Status' } }, [el('span', { className: `badge ${isUnavail ? 'badge--danger' : 'badge--success'}`, text: isUnavail ? 'Unavailable' : 'Available' })]),
            el('td', { dataset: { label: 'Action' } }, [
              isUnavail ? el('button', {
                type: 'button', className: 'btn btn--secondary btn--sm', text: 'Available again',
                onClick: async () => {
                  const res = await UnavailabilityService.restoreDoctorAvailability({ doctorId: d.id, restoreAppointments: true });
                  showToast(`${d.name} restored (${res.restoredCount} appointment(s) restored).`, 'success');
                }
              }) : el('span', { className: 'text-xs text-muted', text: d.hospitalName.split(',')[0] })
            ])
          ]);
        }))
      ])
    ])
  ]));

  root.appendChild(midGrid);

  if (!state.showTableFallback && typeof Chart !== 'undefined') {
    const canvas = document.getElementById('cc-disruption-chart');
    if (canvas) {
      state.chart = new Chart(canvas, {
        type: 'bar',
        data: {
          labels: ['Action Needed', 'Rescheduled', 'Cancelled'],
          datasets: [{
            label: 'Appointments',
            data: [snap.disrupted.needsRescheduling.length, snap.disrupted.rescheduled.length, snap.disrupted.cancelledDisrupted.length],
            backgroundColor: ['#D97706', '#3B82C4', '#DC2626']
          }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });
    }
  }

  // Bottom Grid: Pending Assistance Requests & Available Volunteers (Privacy-Safe)
  const botGrid = el('div', { className: 'grid grid--2' }, [
    el('div', { className: 'card' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;' }, [
        el('h3', { text: 'Pending Medical Assistance Requests', className: 'mb-0' }),
        el('a', { href: rootPath('emergency/index.html'), className: 'text-sm', text: 'Open Hub →' })
      ]),
      ...(snap.pendingRequests.slice(0, 6).map((r) => el('div', { style: 'padding:8px 0;border-bottom:1px solid var(--border-color);' }, [
        el('div', { style: 'display:flex;justify-content:space-between;gap:8px;' }, [
          el('strong', { className: 'text-sm', text: `${r.type.toUpperCase()}: ${r.title}` }),
          el('span', { className: `badge ${r.priority === 'critical' ? 'badge--danger' : 'badge--warning'}`, text: r.priority })
        ]),
        el('div', { className: 'text-xs text-muted', text: `${r.approxLocation?.area || 'Pune'} • ${r.status}` })
      ])))
    ]),
    el('div', { className: 'card' }, [
      el('h3', { text: 'Available Community Volunteers (Approximate Areas)' }),
      ...(snap.availableVolunteers.map((v) => el('div', { style: 'padding:8px 0;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;' }, [
        el('div', {}, [
          el('strong', { className: 'text-sm', text: v.maskedName }),
          el('div', { className: 'text-xs text-muted', text: `${v.area} • ${(v.categories || []).join(', ')}` })
        ]),
        el('span', { className: 'badge badge--success', text: v.availability })
      ])))
    ])
  ]);
  root.appendChild(botGrid);

  // Disrupted Appointments Detail List
  if (snap.disrupted.needsRescheduling.length) {
    root.appendChild(el('div', { className: 'card mt-6' }, [
      el('h3', { text: `Unresolved Disrupted Appointments (${snap.disrupted.needsRescheduling.length})` }),
      el('div', { className: 'table-wrap' }, [
        el('table', { className: 'data-table data-table--responsive' }, [
          el('thead', {}, [el('tr', {}, ['Doctor', 'Original Time', 'Patient / Scope', 'Status'].map((h) => el('th', { text: h })))]),
          el('tbody', {}, snap.disrupted.needsRescheduling.map((a) => el('tr', {}, [
            el('td', { dataset: { label: 'Doctor' }, text: a.doctorName }),
            el('td', { dataset: { label: 'Original Time' }, text: `${a.date} ${formatTime12h(a.timeSlot)}` }),
            el('td', { dataset: { label: 'Patient' }, text: state.hospitalId ? (a.patientName || 'Patient') : 'Protected (Hospital View)' }),
            el('td', { dataset: { label: 'Status' } }, [el('span', { className: 'badge badge--warning', text: 'Doctor unavailable, action needed' })])
          ])))
        ])
      ])
    ]));
  }
}

async function init() {
  const guard = await enforceRouteGuard({ allowedRoles: ['admin', 'hospital_admin'] });
  if (!guard.allowed) {
    renderEmptyState(document.getElementById('cc-root'), {
      icon: 'fa-lock',
      title: 'You don’t have access to this page.',
      message: 'Only authorized MEDORA administrators and hospital administrators can view the Command Centre.'
    });
    return;
  }
  state.user = getCurrentUser();
  state.hospitalId = state.user.role === 'hospital_admin' ? state.user.hospitalId : null;
  renderSidebar();

  CommandCentreService.subscribe({
    hospitalId: state.hospitalId,
    onUpdate: (snap) => renderSnapshot(snap),
    onError: (err) => showToast(err.message || 'Could not sync command centre.', 'error')
  });
}

init();

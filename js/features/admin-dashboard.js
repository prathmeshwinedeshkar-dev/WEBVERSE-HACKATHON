/**
 * MEDORA — Task 4.7, 4.8, 4.9: Website Admin Dashboard
 * Analytics (Chart.js from live data + table toggle), Hospital & Doctor Verification,
 * User Lifecycle Management, Sanitized Request Monitoring & Append-Only Audit Logs
 */

import { mountNavbar } from '../components/navbar.js';
import { enforceRouteGuard } from '../services/auth-service.js';
import { DataService, subscribeRealtimeSync } from '../services/data-service.js';
import {
  el, clear, formatDateTimeHuman, showToast, confirmDialog, renderEmptyState
} from '../utils/dom.js';

mountNavbar('');

const SECTIONS = [
  { id: 'analytics', label: 'Analytics & KPIs', icon: 'fa-chart-pie', mobile: true },
  { id: 'hospitals', label: 'Hospital Approvals', icon: 'fa-hospital-user', mobile: true },
  { id: 'doctors', label: 'Doctor Verification', icon: 'fa-user-check', mobile: true },
  { id: 'users', label: 'User Management', icon: 'fa-users-gear', mobile: true },
  { id: 'platform', label: 'Requests & Reports', icon: 'fa-shield-heart' },
  { id: 'audit', label: 'Audit Logs', icon: 'fa-clipboard-list' }
];

const state = {
  activeSection: 'analytics',
  data: { users: [], pendingHospitals: [], hospitals: [], doctors: [], appointments: [], requests: [], auditLogs: [], reports: [] },
  charts: [],
  showAsTables: false,
  userSearch: '',
  userRoleFilter: '',
  auditSearch: '',
  auditActionFilter: ''
};

function destroyCharts() {
  state.charts.forEach((c) => c.destroy());
  state.charts = [];
}

function renderNav() {
  const side = document.getElementById('admin-sidebar');
  const bot = document.getElementById('admin-bottom-nav');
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

  side.appendChild(el('div', { className: 'sidebar-group-title mt-4', text: 'Response Operations' }));
  side.appendChild(el('a', { href: 'command-centre.html', className: 'sidebar-btn' }, [
    el('span', {}, [el('i', { className: 'fa-solid fa-heart-pulse', 'aria-hidden': 'true', style: 'margin-right:10px;' }), 'Wakanda Command Centre'])
  ]));
}

function renderAnalytics(root) {
  const d = state.data;
  const pendingDocs = d.users.filter((u) => (u.role === 'doctor' || u.role === 'vet_doctor') && u.status === 'pending').length;
  const bloodReqs = d.requests.filter((r) => r.type === 'blood').length;
  const completedVol = d.requests.filter((r) => r.type === 'volunteer' && r.status === 'Completed').length;

  root.append(
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px;' }, [
      el('div', {}, [
        el('span', { className: 'badge badge--info mb-2', text: 'Platform Administrator (Privacy-Safe Aggregated View)' }),
        el('h1', { text: 'MEDORA Admin & Analytics', style: 'font-size:1.55rem;margin:0;' })
      ]),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        el('a', { href: 'command-centre.html', className: 'btn btn--primary btn--sm', text: 'Open Wakanda Command Centre' }),
        el('button', {
          type: 'button', className: 'btn btn--outline btn--sm',
          text: state.showAsTables ? 'View as Charts' : 'View as Table',
          onClick: () => { state.showAsTables = !state.showAsTables; switchSection('analytics'); }
        }),
        el('button', {
          type: 'button', className: 'btn btn--secondary btn--sm',
          text: 'Seed / Backfill Demo Data',
          onClick: async () => {
            const res = await DataService.seedLiveFirestore();
            showToast(`Data seeded (${res.mode} mode).`, 'success');
            await reloadAll();
          }
        })
      ])
    ]),

    // KPI Cards
    el('div', { className: 'grid grid--4 mb-6' }, [
      { label: 'Total Registered Users', val: d.users.length, hint: 'Across all roles' },
      { label: 'Pending Hospital Approvals', val: d.pendingHospitals.length, hint: 'Review queue →', go: () => switchSection('hospitals') },
      { label: 'Blood Requests', val: bloodReqs, hint: `Pending doctor reviews: ${pendingDocs}` },
      { label: 'Completed Volunteer Tasks', val: completedVol, hint: `Total appointments: ${d.appointments.length}` }
    ].map((k) => el('div', {
      className: `card ${k.go ? 'card--interactive' : ''}`.trim(),
      style: k.go ? 'cursor:pointer;' : '',
      onClick: k.go || undefined
    }, [
      el('div', { className: 'text-xs text-muted', text: k.label }),
      el('div', { className: 'kpi-card__value', text: String(k.val) }),
      el('div', { className: 'text-xs text-muted mt-2', text: k.hint })
    ])))
  );

  // Compute real counts for charts
  const roles = ['patient', 'doctor', 'hospital_admin', 'hospital_staff', 'ambulance_provider', 'volunteer'];
  const roleCounts = roles.map((r) => d.users.filter((u) => u.role === r).length);

  const hospSplit = [
    d.hospitals.length,
    d.pendingHospitals.length,
    d.pendingHospitals.filter((h) => h.status === 'rejected').length
  ];

  const docSplit = [
    d.doctors.length,
    pendingDocs
  ];

  // 12-month registration trend computed from users[].createdAt
  const monthLabels = [];
  const monthCounts = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    monthLabels.push(dt.toLocaleDateString('en-IN', { month: 'short' }));
    monthCounts.push(d.users.filter((u) => String(u.createdAt || '').startsWith(key)).length);
  }

  if (state.showAsTables) {
    root.appendChild(el('div', { className: 'card' }, [
      el('h3', { text: 'Accessible Analytics Summary Table' }),
      el('div', { className: 'table-wrap' }, [
        el('table', { className: 'data-table' }, [
          el('thead', {}, [el('tr', {}, [el('th', { text: 'Metric' }), el('th', { text: 'Count' })])]),
          el('tbody', {}, [
            ...roles.map((r, i) => el('tr', {}, [el('td', { text: `Users (${r})` }), el('td', { text: String(roleCounts[i]) })])),
            el('tr', {}, [el('td', { text: 'Approved Hospitals' }), el('td', { text: String(hospSplit[0]) })]),
            el('tr', {}, [el('td', { text: 'Pending Hospitals' }), el('td', { text: String(hospSplit[1]) })]),
            el('tr', {}, [el('td', { text: 'Verified Doctors' }), el('td', { text: String(docSplit[0]) })]),
            el('tr', {}, [el('td', { text: 'Pending Doctors' }), el('td', { text: String(docSplit[1]) })])
          ])
        ])
      ])
    ]));
    return;
  }

  root.appendChild(el('div', { className: 'grid grid--2' }, [
    el('div', { className: 'card' }, [
      el('h3', { text: 'Registered Users by Role' }),
      el('div', { className: 'chart-box' }, [el('canvas', { id: 'adm-chart-roles', 'aria-label': 'Users by role chart' })])
    ]),
    el('div', { className: 'card' }, [
      el('h3', { text: 'Monthly Registrations (Last 12 Months)' }),
      el('div', { className: 'chart-box' }, [el('canvas', { id: 'adm-chart-monthly', 'aria-label': 'Monthly user registrations chart' })])
    ]),
    el('div', { className: 'card' }, [
      el('h3', { text: 'Hospitals Status Split' }),
      el('div', { className: 'chart-box' }, [el('canvas', { id: 'adm-chart-hosp', 'aria-label': 'Hospitals approval split chart' })])
    ]),
    el('div', { className: 'card' }, [
      el('h3', { text: 'Doctors Verification Status' }),
      el('div', { className: 'chart-box' }, [el('canvas', { id: 'adm-chart-docs', 'aria-label': 'Doctors verification split chart' })])
    ])
  ]));

  if (typeof Chart !== 'undefined') {
    state.charts.push(new Chart(document.getElementById('adm-chart-roles'), {
      type: 'doughnut',
      data: { labels: roles, datasets: [{ data: roleCounts, backgroundColor: ['#3B82C4', '#15803D', '#FFD166', '#0F766E', '#DC2626', '#64748B'] }] },
      options: { responsive: true, maintainAspectRatio: false }
    }));

    state.charts.push(new Chart(document.getElementById('adm-chart-monthly'), {
      type: 'line',
      data: { labels: monthLabels, datasets: [{ label: 'New Users', data: monthCounts, borderColor: '#3B82C4', backgroundColor: 'rgba(59,130,196,0.14)', fill: true, tension: 0.3 }] },
      options: { responsive: true, maintainAspectRatio: false }
    }));

    state.charts.push(new Chart(document.getElementById('adm-chart-hosp'), {
      type: 'bar',
      data: { labels: ['Approved', 'Pending', 'Rejected'], datasets: [{ label: 'Hospitals', data: hospSplit, backgroundColor: ['#15803D', '#FFD166', '#DC2626'] }] },
      options: { responsive: true, maintainAspectRatio: false }
    }));

    state.charts.push(new Chart(document.getElementById('adm-chart-docs'), {
      type: 'bar',
      data: { labels: ['Verified Doctors', 'Pending Verification'], datasets: [{ label: 'Doctors', data: docSplit, backgroundColor: ['#3B82C4', '#D97706'] }] },
      options: { responsive: true, maintainAspectRatio: false }
    }));
  }
}

function renderHospitalApprovals(root) {
  root.appendChild(el('h2', { text: 'Hospital Verification Queue' }));
  if (!state.data.pendingHospitals.length) {
    renderEmptyState(root, { icon: 'fa-hospital-user', title: 'No pending hospitals', message: 'All hospital applications have been reviewed.' });
    return;
  }

  state.data.pendingHospitals.forEach((h) => {
    root.appendChild(el('article', { className: 'card mb-4' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;' }, [
        el('div', {}, [
          el('strong', { text: `${h.name} (${h.type})` }),
          el('div', { className: 'text-sm text-muted', text: `${h.address}, ${h.city} • License: ${h.licenseNumber}` }),
          el('div', { className: 'text-xs text-muted', text: `Applicant: ${h.adminName} (${h.adminEmail})` })
        ]),
        el('div', { style: 'display:flex;gap:8px;align-items:center;' }, [
          el('span', { className: `badge ${h.status === 'rejected' ? 'badge--danger' : 'badge--warning'}`, text: h.status }),
          el('button', {
            type: 'button', className: 'btn btn--success btn--sm', text: 'Approve Hospital',
            onClick: async () => {
              await DataService.reviewHospitalAdmin(h.id, true);
              showToast(`${h.name} approved and published!`, 'success');
              await reloadAll();
            }
          }),
          el('button', {
            type: 'button', className: 'btn btn--danger btn--sm', text: 'Reject',
            onClick: async () => {
              const res = await confirmDialog({
                title: 'Reject Hospital Application?',
                message: `Tell ${h.name} why their application could not be approved so they can resubmit.`,
                confirmLabel: 'Reject Application',
                requireReason: true
              });
              if (!res.confirmed) return;
              await DataService.reviewHospitalAdmin(h.id, false, res.reason);
              showToast('Hospital rejected and audit entry recorded.', 'info');
              await reloadAll();
            }
          })
        ])
      ])
    ]));
  });
}

function renderDoctorVerifications(root) {
  root.appendChild(el('h2', { text: 'Doctor & Veterinary Verification Queue' }));
  const pending = state.data.users.filter((u) => (u.role === 'doctor' || u.role === 'vet_doctor') && u.status === 'pending');

  if (!pending.length) {
    renderEmptyState(root, { icon: 'fa-user-check', title: 'No pending doctor applications', message: 'All submitted doctor credentials have been reviewed.' });
    return;
  }

  pending.forEach((docUser) => {
    root.appendChild(el('article', { className: 'card mb-4' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;' }, [
        el('div', {}, [
          el('strong', { text: docUser.name }),
          el('div', { className: 'text-sm text-muted', text: `${docUser.specialization || 'General'} • ${(docUser.qualifications || []).join(', ')}` }),
          el('div', { className: 'text-xs text-muted', text: `Reg No: ${docUser.regNumber || 'Submitted'} • Council: ${docUser.council || 'State Council'}` })
        ]),
        el('div', { style: 'display:flex;gap:8px;align-items:center;' }, [
          el('button', {
            type: 'button', className: 'btn btn--success btn--sm', text: 'Verify & Publish',
            onClick: async () => {
              await DataService.verifyDoctorAdmin(docUser.uid, true);
              showToast(`${docUser.name} verified and added to public directory!`, 'success');
              await reloadAll();
            }
          }),
          el('button', {
            type: 'button', className: 'btn btn--danger btn--sm', text: 'Reject',
            onClick: async () => {
              const res = await confirmDialog({
                title: 'Reject Doctor Verification?',
                message: 'A clear reason is required so the doctor knows what to fix.',
                confirmLabel: 'Reject Profile',
                requireReason: true
              });
              if (!res.confirmed) return;
              await DataService.verifyDoctorAdmin(docUser.uid, false, res.reason);
              showToast('Doctor verification rejected.', 'info');
              await reloadAll();
            }
          })
        ])
      ])
    ]));
  });
}

function renderUsers(root) {
  root.appendChild(el('h2', { text: 'User Management' }));
  const sIn = el('input', {
    type: 'search', className: 'form-control', value: state.userSearch, placeholder: 'Search users by name or email…',
    onInput: (e) => { state.userSearch = e.target.value; switchSection('users'); }
  });
  const roleSel = el('select', { className: 'form-control', onChange: (e) => { state.userRoleFilter = e.target.value; switchSection('users'); } }, [
    el('option', { value: '', text: 'All roles' }),
    ...['patient', 'doctor', 'hospital_admin', 'hospital_staff', 'ambulance_provider', 'volunteer'].map((r) => el('option', { value: r, text: r, selected: state.userRoleFilter === r }))
  ]);

  root.appendChild(el('div', { className: 'filter-bar' }, [sIn, roleSel]));

  const filtered = state.data.users.filter((u) => {
    if (state.userRoleFilter && u.role !== state.userRoleFilter) return false;
    if (state.userSearch && !`${u.name} ${u.email}`.toLowerCase().includes(state.userSearch.toLowerCase())) return false;
    return true;
  });

  const tableWrap = el('div', { className: 'table-wrap' });
  tableWrap.appendChild(el('table', { className: 'data-table data-table--responsive' }, [
    el('thead', {}, [el('tr', {}, ['Name', 'Email', 'Role', 'Status', 'Action'].map((h) => el('th', { text: h })))]),
    el('tbody', {}, filtered.map((u) => {
      const isDeactivated = u.status === 'deactivated' || u.status === 'suspended';
      return el('tr', {}, [
        el('td', { dataset: { label: 'Name' }, text: u.name }),
        el('td', { dataset: { label: 'Email' }, text: u.email }),
        el('td', { dataset: { label: 'Role' }, text: u.role }),
        el('td', { dataset: { label: 'Status' } }, [el('span', { className: `badge ${u.status === 'active' ? 'badge--success' : u.status === 'pending' ? 'badge--warning' : 'badge--danger'}`, text: u.status })]),
        el('td', { dataset: { label: 'Action' } }, [
          el('button', {
            type: 'button',
            className: `btn ${isDeactivated ? 'btn--success' : 'btn--danger'} btn--sm`,
            text: isDeactivated ? 'Activate' : 'Deactivate',
            onClick: async () => {
              const nextStatus = isDeactivated ? 'active' : 'deactivated';
              const res = await confirmDialog({
                title: `${isDeactivated ? 'Activate' : 'Deactivate'} ${u.name}?`,
                message: isDeactivated
                  ? 'Restores access and allows login again.'
                  : 'Immediately suspends access, revokes refresh tokens, and records an audit log entry.',
                confirmLabel: isDeactivated ? 'Activate Account' : 'Deactivate Account',
                confirmVariant: isDeactivated ? 'btn--success' : 'btn--danger',
                requireReason: !isDeactivated
              });
              if (!res.confirmed) return;
              await DataService.setAccountStatusAdmin(u.uid, nextStatus, res.reason);
              showToast(`Account set to ${nextStatus}.`, 'info');
              await reloadAll();
            }
          })
        ])
      ]);
    }))
  ]));
  root.appendChild(tableWrap);
}

function renderPlatformMonitoring(root) {
  root.appendChild(el('h2', { text: 'Sanitized Requests & Moderation Queue' }));
  root.appendChild(el('p', { className: 'text-sm text-muted mb-4', text: 'Admin monitoring shows sanitized metadata only — private donor phones and patient clinical files remain protected.' }));

  state.data.requests.forEach((r) => {
    root.appendChild(el('div', { className: 'card mb-3', style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;' }, [
      el('div', {}, [
        el('strong', { text: `${r.type.toUpperCase()} • ${r.title}` }),
        el('div', { className: 'text-xs text-muted', text: `Area: ${r.approxLocation?.area || 'Pune'} • Priority: ${r.priority} • Status: ${r.status}` })
      ]),
      el('span', { className: 'badge badge--neutral', text: formatDateTimeHuman(r.createdAt) })
    ]));
  });

  if (state.data.reports.length) {
    root.appendChild(el('h3', { text: 'Moderation Reports', className: 'mt-6' }));
    state.data.reports.forEach((rep) => {
      root.appendChild(el('div', { className: 'card mb-2' }, [
        el('strong', { text: `Report on ${rep.targetType} (${rep.targetId})` }),
        el('p', { className: 'text-sm mb-0', text: rep.reason })
      ]));
    });
  }
}

function renderAuditLogs(root) {
  root.appendChild(el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px;' }, [
    el('h2', { text: 'Append-Only Audit Logs', className: 'mb-0' }),
    el('button', {
      type: 'button', className: 'btn btn--outline btn--sm', text: 'Export CSV',
      onClick: () => {
        const rows = [['Timestamp', 'ActorRole', 'Action', 'Collection', 'RecordId', 'Summary']];
        state.data.auditLogs.forEach((l) => rows.push([l.timestamp, l.actorRole, l.action, l.collection, l.recordId, `"${(l.summary || '').replace(/"/g, '""')}"`]));
        const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
        const a = el('a', { href: URL.createObjectURL(blob), download: 'medora-audit-logs.csv' });
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    })
  ]));

  const filtered = state.data.auditLogs.filter((l) =>
    !state.auditSearch || `${l.action} ${l.summary} ${l.actorRole}`.toLowerCase().includes(state.auditSearch.toLowerCase())
  );

  const tableWrap = el('div', { className: 'table-wrap' });
  tableWrap.appendChild(el('table', { className: 'data-table data-table--responsive' }, [
    el('thead', {}, [el('tr', {}, ['Time', 'Actor Role', 'Action', 'Record', 'Summary'].map((h) => el('th', { text: h })))]),
    el('tbody', {}, filtered.map((l) => el('tr', {}, [
      el('td', { dataset: { label: 'Time' }, text: formatDateTimeHuman(l.timestamp) }),
      el('td', { dataset: { label: 'Actor' }, text: l.actorRole }),
      el('td', { dataset: { label: 'Action' } }, [el('span', { className: 'badge badge--info', text: l.action })]),
      el('td', { dataset: { label: 'Record' }, text: `${l.collection}/${l.recordId}` }),
      el('td', { dataset: { label: 'Summary' }, text: l.summary })
    ])))
  ]));
  root.appendChild(tableWrap);
}

function switchSection(id) {
  state.activeSection = id;
  destroyCharts();
  renderNav();
  const root = document.getElementById('admin-content');
  clear(root);
  if (id === 'analytics') renderAnalytics(root);
  else if (id === 'hospitals') renderHospitalApprovals(root);
  else if (id === 'doctors') renderDoctorVerifications(root);
  else if (id === 'users') renderUsers(root);
  else if (id === 'platform') renderPlatformMonitoring(root);
  else renderAuditLogs(root);
}

async function reloadAll() {
  state.data = await DataService.getAdminOverview();
  switchSection(state.activeSection);
}

async function init() {
  const guard = await enforceRouteGuard({ allowedRoles: ['admin'] });
  if (!guard.allowed) {
    renderEmptyState(document.getElementById('admin-content'), {
      icon: 'fa-lock',
      title: 'You don’t have access to this page.',
      message: 'Only authorized MEDORA platform administrators can view this console.'
    });
    return;
  }
  await reloadAll();
  subscribeRealtimeSync(() => reloadAll());
}

init();

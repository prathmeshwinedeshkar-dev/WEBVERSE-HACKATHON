/**
 * MEDORA — Feature B: Reusable Administrative Attention Queue Component
 */

import { UnavailabilityService } from '../services/unavailability.js';
import { DataService } from '../services/data-service.js';
import { el, clear, formatDateTimeHuman, showToast, renderEmptyState, rootPath } from '../utils/dom.js';

export function renderAttentionQueue(container, attentionItems, { onActionDone } = {}) {
  clear(container);
  if (!attentionItems.length) {
    renderEmptyState(container, {
      icon: 'fa-circle-check',
      title: 'No situations requiring attention',
      message: 'All specialties are covered and no urgent requests or disruptions are waiting beyond thresholds.'
    });
    return;
  }

  attentionItems.forEach((item) => {
    const sevBadge = item.severity === 'high'
      ? el('span', { className: 'badge badge--danger' }, [el('i', { className: 'fa-solid fa-circle-exclamation', 'aria-hidden': 'true' }), `High: ${item.flag}`])
      : el('span', { className: 'badge badge--warning' }, [el('i', { className: 'fa-solid fa-triangle-exclamation', 'aria-hidden': 'true' }), `Medium: ${item.flag}`]);

    const actionBtn = el('button', {
      type: 'button',
      className: 'btn btn--primary btn--sm',
      text: item.actionLabel,
      onClick: async () => {
        try {
          if (item.actionType === 'nudge' && item.doctorId) {
            const res = await UnavailabilityService.nudgeDisruptedPatients(item.doctorId);
            showToast(`Sent gentle in-app reminder to ${res.nudgedCount} patient(s).`, 'success');
          } else if (item.actionType === 'restore' && item.doctorId) {
            const res = await UnavailabilityService.restoreDoctorAvailability({ doctorId: item.doctorId, restoreAppointments: true });
            showToast(`Doctor marked available again. Restored ${res.restoredCount} appointment(s).`, 'success');
          } else if (item.actionType === 'assign_volunteer' && item.requestId && item.requestType === 'volunteer') {
            await DataService.claimVolunteerTask(item.requestId);
            showToast('Volunteer assigned to request!', 'success');
          } else if (item.actionType === 'waitlist') {
            window.location.href = rootPath('hospital/dashboard.html');
          } else {
            window.location.href = rootPath('emergency/index.html');
          }
          if (onActionDone) onActionDone();
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    });

    container.appendChild(el('article', {
      className: `card mb-3 ${item.severity === 'high' ? 'card--emergency' : ''}`.trim()
    }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;' }, [
        el('div', { style: 'flex:1;min-width:220px;' }, [
          el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px;' }, [
            sevBadge,
            el('span', { className: 'text-xs text-muted', text: `Since: ${formatDateTimeHuman(item.since)}` })
          ]),
          el('strong', { text: item.summary }),
          el('div', { className: 'text-xs text-muted mt-2' }, [
            el('strong', { text: 'Why is this flagged? ' }),
            item.whyFlagged
          ])
        ]),
        el('div', { style: 'display:flex;align-items:center;' }, [actionBtn])
      ])
    ]));
  });
}

/**
 * MEDORA — Safe DOM, Formatting, Geo, UI Feedback & Accessibility Utilities
 */

/** Determine the relative base path to the site root from any subfolder page. */
export function rootPath(subpath = '') {
  const path = window.location.pathname;
  const nestedFolders = ['/auth/', '/patient/', '/doctor/', '/emergency/', '/hospital/', '/staff/', '/veterinary/', '/admin/'];
  const isNested = nestedFolders.some((f) => path.includes(f));
  const prefix = isNested ? '../' : './';
  return prefix + subpath.replace(/^\.?\//, '');
}

/** Create an element safely with attributes and text/child nodes (no raw HTML injection). */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'dataset' && typeof v === 'object') {
      Object.entries(v).forEach(([dk, dv]) => { node.dataset[dk] = String(dv); });
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v === true) {
      node.setAttribute(k, '');
    } else {
      node.setAttribute(k, String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === undefined || child === null || child === false) continue;
    node.appendChild(typeof child === 'string' || typeof child === 'number'
      ? document.createTextNode(String(child))
      : child);
  }
  return node;
}

export function clear(node) {
  while (node && node.firstChild) node.removeChild(node.firstChild);
}

export function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function getTimeGreeting(name = '') {
  const hour = new Date().getHours();
  const base = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${base}, ${name}. How can we help today?` : `${base}. How can we help today?`;
}

export function initials(name = 'M') {
  const parts = String(name).replace(/^Dr\.\s+/i, '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'M';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function createAvatar(photoURL, name, sizeClass = '') {
  const wrap = el('div', { className: `avatar ${sizeClass}`.trim(), 'aria-hidden': 'true' });
  if (photoURL) {
    const img = el('img', {
      src: photoURL,
      alt: name || 'Profile photo',
      loading: 'lazy',
      style: 'width:100%;height:100%;object-fit:cover;'
    });
    img.addEventListener('error', () => {
      clear(wrap);
      wrap.textContent = initials(name);
    });
    wrap.appendChild(img);
  } else {
    wrap.textContent = initials(name);
  }
  return wrap;
}

export function maskValue(value = '', visibleChars = 4) {
  const s = String(value);
  if (s.length <= visibleChars) return s;
  return '•••• •••• ' + s.slice(-visibleChars);
}

export function formatCurrency(amount, currency = 'INR') {
  if (amount === undefined || amount === null || amount === '') return 'Fee on inquiry';
  const symbol = currency === 'USD' ? '$' : '₹';
  return `${symbol}${Number(amount).toLocaleString('en-IN')}`;
}

export function formatTime12h(hhmm = '09:00') {
  if (!hhmm || !hhmm.includes(':')) return hhmm;
  const [hStr, mStr] = hhmm.split(':');
  let h = parseInt(hStr, 10);
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${suffix}`;
}

export function formatDateHuman(dateInput) {
  if (!dateInput) return 'Not specified';
  const d = typeof dateInput === 'string' || typeof dateInput === 'number'
    ? new Date(dateInput)
    : dateInput?.toDate ? dateInput.toDate() : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);

  const now = new Date();
  const todayStr = now.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (d.toDateString() === todayStr) return 'Today';
  if (d.toDateString() === tomorrow.toDateString()) return 'Tomorrow';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTimeHuman(dateInput) {
  if (!dateInput) return '';
  const d = typeof dateInput === 'string' || typeof dateInput === 'number'
    ? new Date(dateInput)
    : dateInput?.toDate ? dateInput.toDate() : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return `${formatDateHuman(d)}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
}

/** Haversine distance in kilometers between two {lat, lng} points. */
export function haversineKm(a, b) {
  if (!a || !b || typeof a.lat !== 'number' || typeof b.lat !== 'number') return null;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return +(2 * R * Math.asin(Math.sqrt(h))).toFixed(1);
}

/** Check if an entity with openingTime/closingTime ("HH:MM") or is24x7 is currently open. */
export function getOpenStatus(entity) {
  if (entity?.is24x7) return { isOpen: true, label: 'Open 24 hours', badgeClass: 'badge--success' };
  const open = entity?.openingTime;
  const close = entity?.closingTime;
  if (!open || !close) return { isOpen: false, label: 'Hours unavailable', badgeClass: 'badge--neutral' };
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const [oh, om] = open.split(':').map(Number);
  const [ch, cm] = close.split(':').map(Number);
  const oMin = oh * 60 + om;
  const cMin = ch * 60 + cm;
  const isOpen = cMin > oMin ? (mins >= oMin && mins <= cMin) : (mins >= oMin || mins <= cMin);
  return isOpen
    ? { isOpen: true, label: 'Open now', badgeClass: 'badge--success' }
    : { isOpen: false, label: 'Closed', badgeClass: 'badge--danger' };
}

export function buildDirectionsUrl(dest, origin = null) {
  if (!dest || typeof dest.lat !== 'number') return 'https://www.openstreetmap.org/';
  const base = `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}`;
  if (origin && typeof origin.lat === 'number') {
    return `${base}&origin=${origin.lat},${origin.lng}`;
  }
  return base;
}

/** Toast notifications (accessible aria-live) */
export function showToast(message, type = 'info', duration = 4000) {
  let container = document.getElementById('medora-toast-container');
  if (!container) {
    container = el('div', {
      id: 'medora-toast-container',
      className: 'toast-container',
      role: 'status',
      'aria-live': 'polite'
    });
    document.body.appendChild(container);
  }
  const iconClass = type === 'success' ? 'fa-circle-check'
    : type === 'error' ? 'fa-circle-exclamation'
    : type === 'warning' ? 'fa-triangle-exclamation'
    : 'fa-circle-info';
  const toast = el('div', { className: `toast toast--${type}` }, [
    el('i', { className: `fa-solid ${iconClass}`, 'aria-hidden': 'true', style: 'margin-top:2px;' }),
    el('span', { text: message })
  ]);
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 220);
  }, duration);
}

/** Accessible Modal Dialog */
export function openModal({ title, body, footer = null, large = false }) {
  const existing = document.getElementById('medora-active-modal');
  if (existing) existing.remove();

  const closeBtn = el('button', {
    type: 'button',
    className: 'modal__close',
    'aria-label': 'Close dialog'
  }, [el('i', { className: 'fa-solid fa-xmark', 'aria-hidden': 'true' })]);

  const modal = el('div', {
    className: `modal ${large ? 'modal--lg' : ''}`.trim(),
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'medora-modal-title'
  }, [
    el('div', { className: 'modal__header' }, [
      el('h3', { id: 'medora-modal-title', className: 'mb-0', text: title }),
      closeBtn
    ]),
    el('div', { className: 'modal__body' }, typeof body === 'string' ? el('p', { text: body }) : body)
  ]);

  if (footer) {
    modal.appendChild(el('div', { className: 'modal__footer' }, footer));
  }

  const backdrop = el('div', { id: 'medora-active-modal', className: 'modal-backdrop' }, [modal]);
  document.body.appendChild(backdrop);
  document.body.classList.add('modal-open');

  const close = () => {
    backdrop.classList.remove('is-open');
    document.body.classList.remove('modal-open');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => backdrop.remove(), 200);
  };

  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  document.addEventListener('keydown', onKey);

  requestAnimationFrame(() => {
    backdrop.classList.add('is-open');
    closeBtn.focus();
  });

  return { close, modal, backdrop };
}

/** Plain-language confirmation dialog with optional reason input */
export function confirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  confirmVariant = 'btn--danger',
  requireReason = false,
  reasonLabel = 'Please share a brief reason'
}) {
  return new Promise((resolve) => {
    let reasonInput = null;
    let errorEl = null;
    const content = el('div', {}, [el('p', { text: message })]);

    if (requireReason) {
      reasonInput = el('textarea', {
        className: 'form-control',
        rows: '3',
        placeholder: 'Write your reason here...'
      });
      errorEl = el('div', { className: 'form-error hidden', text: 'Please enter a reason before continuing.' });
      content.appendChild(el('div', { className: 'form-group mb-0' }, [
        el('label', { className: 'form-label', text: reasonLabel }),
        reasonInput,
        errorEl
      ]));
    }

    const cancelBtn = el('button', { type: 'button', className: 'btn btn--outline', text: 'Cancel' });
    const okBtn = el('button', { type: 'button', className: `btn ${confirmVariant}`, text: confirmLabel });

    const { close } = openModal({
      title,
      body: content,
      footer: [cancelBtn, okBtn]
    });

    cancelBtn.addEventListener('click', () => { close(); resolve({ confirmed: false, reason: '' }); });
    okBtn.addEventListener('click', () => {
      const reason = reasonInput ? reasonInput.value.trim() : '';
      if (requireReason && !reason) {
        errorEl.classList.remove('hidden');
        reasonInput.focus();
        return;
      }
      close();
      resolve({ confirmed: true, reason });
    });
  });
}

/** Standard Skeleton, Empty and Error State Builders */
export function renderSkeletons(container, count = 3) {
  clear(container);
  for (let i = 0; i < count; i++) {
    container.appendChild(el('div', { className: 'skeleton skeleton-card', 'aria-hidden': 'true' }));
  }
}

export function renderEmptyState(container, { icon = 'fa-magnifying-glass', title = 'Nothing here yet', message, actionLabel, onAction }) {
  clear(container);
  const children = [
    el('div', { className: 'empty-state__icon' }, [el('i', { className: `fa-solid ${icon}`, 'aria-hidden': 'true' })]),
    el('h3', { text: title }),
    el('p', { className: 'text-muted', text: message })
  ];
  if (actionLabel && onAction) {
    children.push(el('button', { type: 'button', className: 'btn btn--primary', text: actionLabel, onClick: onAction }));
  }
  container.appendChild(el('div', { className: 'empty-state' }, children));
}

export function renderErrorState(container, { message = 'Something went wrong on our side. Please try again in a moment.', onRetry }) {
  clear(container);
  const children = [
    el('div', { className: 'error-state__icon' }, [el('i', { className: 'fa-solid fa-circle-exclamation', 'aria-hidden': 'true' })]),
    el('h3', { text: 'Could not load this section' }),
    el('p', { className: 'text-muted', text: message })
  ];
  if (onRetry) {
    children.push(el('button', { type: 'button', className: 'btn btn--outline', text: 'Try again', onClick: onRetry }));
  }
  container.appendChild(el('div', { className: 'error-state' }, children));
}

/** Generate and download a .ics calendar invite for an appointment */
export function downloadCalendarEvent({ title, description, location, startDateStr, timeSlot }) {
  const start = new Date(`${startDateStr}T${timeSlot || '10:00'}:00`);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MEDORA Healthcare//EN',
    'BEGIN:VEVENT',
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${(description || '').replace(/\n/g, ' ')}`,
    `LOCATION:${location || ''}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: 'medora-appointment.ics' });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** URL Search Params helpers */
export function getUrlParams() {
  return new URLSearchParams(window.location.search);
}

export function setUrlParams(updates = {}) {
  const params = new URLSearchParams(window.location.search);
  Object.entries(updates).forEach(([k, v]) => {
    if (v === '' || v === null || v === undefined) params.delete(k);
    else params.set(k, String(v));
  });
  const qs = params.toString();
  const next = window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash;
  window.history.replaceState({}, '', next);
}

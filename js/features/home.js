/**
 * MEDORA — Task 1: Homepage & Healthcare Discovery Controller
 */

import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';
import { createMedoraMap } from '../components/map-helper.js';
import { DataService } from '../services/data-service.js';
import { getCurrentUser } from '../services/auth-service.js';
import { SPECIALTIES, CONDITION_TO_SPECIALTY } from '../utils/seed-data.js';
import {
  el, clear, debounce, getTimeGreeting, createAvatar, formatCurrency,
  getOpenStatus, haversineKm, buildDirectionsUrl, openModal, showToast,
  renderSkeletons, renderEmptyState, renderErrorState, getUrlParams, setUrlParams
} from '../utils/dom.js';

mountNavbar('home');
mountFooter();

const RECENT_LOCS_KEY = 'medora_recent_locations';

const state = {
  doctors: [],
  hospitals: [],
  stores: [],
  userCoords: null,
  selectedId: null,
  filters: {
    q: '',
    loc: '',
    hospitalQ: '',
    specialty: '',
    radiusKm: '',
    maxFee: '',
    minExp: '',
    openNow: false,
    videoOnly: false,
    facility: '',
    sort: 'recommended'
  }
};

let mapApi = null;

function initGreeting() {
  const greetEl = document.getElementById('hero-greeting');
  if (!greetEl) return;
  const user = getCurrentUser();
  const textSpan = greetEl.querySelector('span');
  if (textSpan) textSpan.textContent = getTimeGreeting(user?.name?.split(' ')[0] || '');
}

function renderServiceCards() {
  const grid = document.getElementById('service-cards-grid');
  if (!grid) return;
  clear(grid);

  const cards = [
    { title: 'Find Doctors', desc: 'Verified specialists by condition, language & fee.', icon: 'fa-user-doctor', href: '#doctors-section', cta: 'Browse Doctors' },
    { title: 'Nearby Hospitals', desc: 'Live open hours, facilities & instant directions.', icon: 'fa-hospital', href: '#hospitals-section', cta: 'View Hospitals' },
    { title: 'Book Appointments', desc: 'Real-time slots with zero double booking.', icon: 'fa-calendar-check', href: '#doctors-section', cta: 'Book a Visit' },
    { title: 'Video Consultation', desc: 'Consult trusted doctors calmly from home.', icon: 'fa-video', action: () => { state.filters.videoOnly = true; applyFilters(); document.getElementById('doctors-section')?.scrollIntoView({ behavior: 'smooth' }); }, cta: 'Find Video Care' },
    { title: 'Medical Stores', desc: 'Check stock, prices & request prescription medicines.', icon: 'fa-pills', href: 'emergency/index.html?tab=medicines', cta: 'Browse Medicines' },
    { title: 'Blood Donation', desc: 'Request urgent blood or register as a donor.', icon: 'fa-droplet', href: 'emergency/index.html?tab=blood', cta: 'Open Blood Hub' },
    { title: 'Emergency Assistance', desc: 'One-tap 112 call, ambulances & community help.', icon: 'fa-kit-medical', href: 'emergency/index.html', cta: 'Get Urgent Help', emergency: true },
    { title: 'Veterinary Healthcare', desc: 'Care for pets, cows, buffaloes, goats & poultry.', icon: 'fa-paw', href: 'veterinary/index.html', cta: 'Open Vet Care' }
  ];

  cards.forEach((c) => {
    const card = el('article', { className: `card card--interactive ${c.emergency ? 'card--emergency' : ''}`.trim() }, [
      el('div', { className: 'service-card__icon' }, [el('i', { className: `fa-solid ${c.icon}`, 'aria-hidden': 'true' })]),
      el('h3', { text: c.title, style: 'font-size:1.1rem;' }),
      el('p', { className: 'text-sm text-muted', text: c.desc }),
      c.action
        ? el('button', { type: 'button', className: 'btn btn--secondary btn--sm', text: c.cta, onClick: c.action })
        : el('a', { href: c.href, className: `btn ${c.emergency ? 'btn--emergency-soft' : 'btn--secondary'} btn--sm`, text: c.cta })
    ]);
    grid.appendChild(card);
  });
}

function renderSpecialties() {
  const grid = document.getElementById('specialties-grid');
  const select = document.getElementById('filter-specialty');
  if (!grid || !select) return;
  clear(grid);

  SPECIALTIES.forEach((sp) => {
    const count = state.doctors.filter((d) => d.specialization === sp.specialty).length;
    const tile = el('button', {
      type: 'button',
      className: `specialty-tile ${state.filters.specialty === sp.specialty ? 'is-active' : ''}`.trim(),
      onClick: () => {
        state.filters.specialty = state.filters.specialty === sp.specialty ? '' : sp.specialty;
        select.value = state.filters.specialty;
        applyFilters();
        renderSpecialties();
        document.getElementById('doctors-section')?.scrollIntoView({ behavior: 'smooth' });
      }
    }, [
      el('div', { className: 'specialty-tile__icon' }, [el('i', { className: `fa-solid ${sp.icon}`, 'aria-hidden': 'true' })]),
      el('div', {}, [
        el('div', { text: sp.name, style: 'font-weight:600;' }),
        el('div', { className: 'text-xs text-muted', text: `${sp.hint} (${count})` })
      ])
    ]);
    grid.appendChild(tile);

    if (!select.querySelector(`option[value="${sp.specialty}"]`)) {
      select.appendChild(el('option', { value: sp.specialty, text: sp.name }));
    }
  });
}

function openAllSpecialtiesModal() {
  const searchInput = el('input', {
    type: 'search',
    className: 'form-control mb-4',
    placeholder: 'Type a specialty or symptom (e.g., skin rash, heart)...',
    'aria-label': 'Filter specialties'
  });
  const listEl = el('div', { className: 'grid grid--2' });

  let modalRef = null;
  const drawList = (term = '') => {
    clear(listEl);
    const t = term.trim().toLowerCase();
    const mapped = CONDITION_TO_SPECIALTY[t];
    SPECIALTIES.filter((s) =>
      !t || s.name.toLowerCase().includes(t) || s.hint.toLowerCase().includes(t) || s.specialty === mapped
    ).forEach((s) => {
      const count = state.doctors.filter((d) => d.specialization === s.specialty).length;
      listEl.appendChild(el('button', {
        type: 'button',
        className: 'specialty-tile',
        onClick: () => {
          state.filters.specialty = s.specialty;
          document.getElementById('filter-specialty').value = s.specialty;
          applyFilters();
          renderSpecialties();
          modalRef?.close();
          document.getElementById('doctors-section')?.scrollIntoView({ behavior: 'smooth' });
        }
      }, [
        el('div', { className: 'specialty-tile__icon' }, [el('i', { className: `fa-solid ${s.icon}`, 'aria-hidden': 'true' })]),
        el('div', {}, [
          el('div', { text: s.name, style: 'font-weight:600;' }),
          el('div', { className: 'text-xs text-muted', text: `${s.hint} • ${count} doctors` })
        ])
      ]));
    });
  };

  drawList();
  searchInput.addEventListener('input', (e) => drawList(e.target.value));
  modalRef = openModal({
    title: 'All Medical Specialties',
    body: el('div', {}, [searchInput, listEl]),
    large: true
  });
  setTimeout(() => searchInput.focus(), 100);
}

function resolveMappedSpecialty(rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return '';
  for (const [cond, spec] of Object.entries(CONDITION_TO_SPECIALTY)) {
    if (q.includes(cond)) return spec;
  }
  return '';
}

function renderActiveFilterChips() {
  const wrap = document.getElementById('active-filter-chips');
  if (!wrap) return;
  clear(wrap);
  const f = state.filters;
  const active = [];
  if (f.q) active.push({ label: `Search: ${f.q}`, clear: () => { f.q = ''; document.getElementById('search-query').value = ''; } });
  if (f.loc) active.push({ label: `Location: ${f.loc}`, clear: () => { f.loc = ''; document.getElementById('search-location').value = ''; } });
  if (f.hospitalQ) active.push({ label: `Hospital: ${f.hospitalQ}`, clear: () => { f.hospitalQ = ''; document.getElementById('search-hospital').value = ''; } });
  if (f.specialty) active.push({ label: `Specialty: ${f.specialty}`, clear: () => { f.specialty = ''; document.getElementById('filter-specialty').value = ''; } });
  if (f.radiusKm) active.push({ label: `Within ${f.radiusKm} km`, clear: () => { f.radiusKm = ''; document.getElementById('filter-radius').value = ''; } });
  if (f.maxFee) active.push({ label: `Up to ₹${f.maxFee}`, clear: () => { f.maxFee = ''; document.getElementById('filter-fee').value = ''; } });
  if (f.minExp) active.push({ label: `${f.minExp}+ yrs exp`, clear: () => { f.minExp = ''; document.getElementById('filter-experience').value = ''; } });
  if (f.openNow) active.push({ label: 'Open now', clear: () => { f.openNow = false; } });
  if (f.videoOnly) active.push({ label: 'Video consultation', clear: () => { f.videoOnly = false; } });
  if (f.facility) active.push({ label: `Facility: ${f.facility}`, clear: () => { f.facility = ''; document.getElementById('filter-facility').value = ''; } });

  if (!active.length) {
    wrap.classList.add('hidden');
    return;
  }
  wrap.classList.remove('hidden');
  active.forEach((item) => {
    wrap.appendChild(el('button', {
      type: 'button',
      className: 'chip is-active',
      onClick: () => { item.clear(); applyFilters(); renderSpecialties(); }
    }, [
      el('span', { text: item.label }),
      el('i', { className: 'fa-solid fa-xmark', 'aria-hidden': 'true' })
    ]));
  });
  wrap.appendChild(el('button', {
    type: 'button',
    className: 'btn btn--ghost btn--sm',
    text: 'Clear all',
    onClick: () => {
      state.filters = { q: '', loc: '', hospitalQ: '', specialty: '', radiusKm: '', maxFee: '', minExp: '', openNow: false, videoOnly: false, facility: '', sort: 'recommended' };
      document.getElementById('search-query').value = '';
      document.getElementById('search-location').value = '';
      document.getElementById('search-hospital').value = '';
      document.getElementById('filter-specialty').value = '';
      document.getElementById('filter-radius').value = '';
      document.getElementById('filter-fee').value = '';
      document.getElementById('filter-experience').value = '';
      document.getElementById('filter-facility').value = '';
      document.getElementById('sort-doctors').value = 'recommended';
      applyFilters();
      renderSpecialties();
    }
  }));
}

function renderDoctors(list) {
  const grid = document.getElementById('doctors-grid');
  const countEl = document.getElementById('doctors-result-count');
  if (!grid || !countEl) return;
  countEl.textContent = `Showing ${list.length} verified doctor${list.length === 1 ? '' : 's'}`;
  clear(grid);

  if (!list.length) {
    renderEmptyState(grid, {
      icon: 'fa-user-doctor',
      title: 'No matching doctors found',
      message: 'We couldn’t find a match. Try a broader search or clear one of your filters.',
      actionLabel: 'Reset filters',
      onAction: () => {
        state.filters.q = '';
        state.filters.specialty = '';
        state.filters.maxFee = '';
        state.filters.videoOnly = false;
        applyFilters();
      }
    });
    return;
  }

  list.forEach((docItem) => {
    const dist = state.userCoords ? haversineKm(state.userCoords, docItem.location) : null;
    const availText = docItem.availability?.status || 'Available today';
    const isToday = availText.toLowerCase().includes('today');

    const card = el('article', { className: 'card card--interactive' }, [
      el('div', { style: 'display:flex;gap:14px;align-items:flex-start;margin-bottom:12px;' }, [
        createAvatar(docItem.photoURL, docItem.name),
        el('div', { style: 'min-width:0;flex:1;' }, [
          el('h3', { text: docItem.name, style: 'font-size:1.1rem;margin-bottom:2px;' }),
          el('div', { className: 'text-sm', style: 'color:var(--primary-dark);font-weight:600;', text: docItem.specialization }),
          el('div', { className: 'text-xs text-muted', text: (docItem.qualifications || []).join(', ') })
        ])
      ]),
      el('div', { className: 'text-sm text-muted mb-2' }, [
        el('i', { className: 'fa-solid fa-hospital', 'aria-hidden': 'true', style: 'margin-right:6px;' }),
        docItem.hospitalName || 'Private Clinic'
      ]),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;' }, [
        el('span', { className: `badge ${isToday ? 'badge--success' : 'badge--info'}` }, [
          el('i', { className: `fa-solid ${isToday ? 'fa-circle-check' : 'fa-clock'}`, 'aria-hidden': 'true' }),
          availText
        ]),
        el('span', { className: 'badge badge--neutral', text: `${docItem.experienceYears || 5} yrs exp` }),
        docItem.videoConsultation ? el('span', { className: 'badge badge--yellow' }, [el('i', { className: 'fa-solid fa-video', 'aria-hidden': 'true' }), 'Video']) : null,
        docItem.rating ? el('span', { className: 'badge badge--neutral' }, [el('i', { className: 'fa-solid fa-star', style: 'color:#D97706;', 'aria-hidden': 'true' }), `${docItem.rating}`]) : null,
        dist !== null ? el('span', { className: 'badge badge--info', text: `${dist} km away` }) : null
      ]),
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;padding-top:12px;border-top:1px solid var(--border-color);gap:8px;flex-wrap:wrap;' }, [
        el('div', {}, [
          el('div', { className: 'text-xs text-muted', text: 'Consultation Fee' }),
          el('strong', { text: formatCurrency(docItem.consultationFee, docItem.currency) })
        ]),
        el('div', { style: 'display:flex;gap:8px;' }, [
          el('a', { href: `doctor.html?id=${encodeURIComponent(docItem.id)}`, className: 'btn btn--outline btn--sm', text: 'View Profile' }),
          el('button', {
            type: 'button',
            className: 'btn btn--primary btn--sm',
            text: 'Book Appointment',
            onClick: () => {
              const user = getCurrentUser();
              const target = `doctor.html?id=${encodeURIComponent(docItem.id)}#book`;
              if (!user) {
                showToast('Please log in so we can save your appointment.', 'info');
                window.location.href = `auth/login.html?redirect=${encodeURIComponent(target)}`;
                return;
              }
              window.location.href = target;
            }
          })
        ])
      ])
    ]);
    grid.appendChild(card);
  });
}

function openHospitalDetailsModal(hosp) {
  const openInfo = getOpenStatus(hosp);
  const body = el('div', {}, [
    el('p', { className: 'text-muted', text: `${hosp.address}, ${hosp.city}` }),
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;' }, [
      el('span', { className: `badge ${openInfo.badgeClass}`, text: openInfo.label }),
      ...(hosp.facilities || []).map((f) => el('span', { className: 'chip chip--sm', text: f }))
    ]),
    el('p', { text: `Departments: ${(hosp.departments || []).join(', ') || 'Multi-specialty'}` }),
    el('p', { text: `Main Phone: ${hosp.phone} • Emergency: ${hosp.emergencyPhone || hosp.phone}` })
  ]);
  openModal({
    title: hosp.name,
    body,
    footer: [
      el('a', { href: `tel:${hosp.emergencyPhone || hosp.phone}`, className: 'btn btn--emergency-soft', text: 'Call Hospital' }),
      el('a', { href: buildDirectionsUrl(hosp.location, state.userCoords), target: '_blank', rel: 'noopener noreferrer', className: 'btn btn--primary', text: 'Get Directions' })
    ]
  });
}

function renderHospitals(list) {
  const grid = document.getElementById('hospitals-grid');
  if (!grid) return;
  clear(grid);

  if (!list.length) {
    renderEmptyState(grid, {
      icon: 'fa-hospital',
      title: 'No hospitals match this filter',
      message: 'Try clearing the hospital search or facility filter.'
    });
    return;
  }

  list.forEach((h) => {
    const openInfo = getOpenStatus(h);
    const dist = state.userCoords ? haversineKm(state.userCoords, h.location) : null;
    const card = el('article', {
      className: `card card--interactive ${state.selectedId === h.id ? 'card--highlight' : ''}`.trim(),
      dataset: { placeId: h.id }
    }, [
      el('img', {
        className: 'card-media',
        src: h.imageURL || 'https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=800&q=70',
        alt: h.name,
        loading: 'lazy'
      }),
      el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:6px;' }, [
        el('h3', { text: h.name, style: 'font-size:1.15rem;margin:0;' }),
        el('span', { className: `badge ${openInfo.badgeClass}` }, [
          el('i', { className: `fa-solid ${openInfo.isOpen ? 'fa-door-open' : 'fa-door-closed'}`, 'aria-hidden': 'true' }),
          openInfo.label
        ])
      ]),
      el('p', { className: 'text-sm text-muted mb-2', text: `${h.address}, ${h.area}` }),
      el('div', { className: 'text-xs text-muted mb-3' }, [
        el('span', { text: h.is24x7 ? 'Hours: Open 24 hours' : `Hours: ${h.openingTime} – ${h.closingTime}` }),
        ' • ',
        el('span', { text: dist !== null ? `${dist} km away` : 'Enable location to see distance' })
      ]),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;' },
        (h.facilities || []).slice(0, 5).map((f) => el('span', { className: 'chip chip--sm', text: f }))
      ),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' }, [
        el('a', { href: `tel:${h.emergencyPhone || h.phone}`, className: 'btn btn--emergency-soft btn--sm' }, [
          el('i', { className: 'fa-solid fa-phone', 'aria-hidden': 'true' }),
          h.phone
        ]),
        el('button', { type: 'button', className: 'btn btn--outline btn--sm', text: 'View Details', onClick: () => openHospitalDetailsModal(h) }),
        el('a', { href: buildDirectionsUrl(h.location, state.userCoords), target: '_blank', rel: 'noopener noreferrer', className: 'btn btn--primary btn--sm', text: 'Get Directions' }),
        el('button', {
          type: 'button',
          className: 'btn btn--ghost btn--sm',
          text: 'Locate on map',
          onClick: () => {
            state.selectedId = h.id;
            mapApi?.focusItem(h.id);
            document.getElementById('map-section')?.scrollIntoView({ behavior: 'smooth' });
          }
        })
      ])
    ]);
    grid.appendChild(card);
  });
}

function renderStores(list) {
  const grid = document.getElementById('stores-grid');
  if (!grid) return;
  clear(grid);

  list.forEach((s) => {
    const openInfo = getOpenStatus(s);
    const dist = state.userCoords ? haversineKm(state.userCoords, s.location) : null;
    const card = el('article', {
      className: `card card--interactive ${state.selectedId === s.id ? 'card--highlight' : ''}`.trim(),
      dataset: { placeId: s.id }
    }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:6px;' }, [
        el('h3', { text: s.name, style: 'font-size:1.05rem;margin:0;' }),
        el('span', { className: `badge ${openInfo.badgeClass}`, text: openInfo.label })
      ]),
      el('p', { className: 'text-sm text-muted mb-2', text: `${s.address}, ${s.area}` }),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;' }, [
        s.is24x7 ? el('span', { className: 'badge badge--info', text: '24x7 Open' }) : el('span', { className: 'badge badge--neutral', text: `${s.openingTime} – ${s.closingTime}` }),
        s.homeDelivery ? el('span', { className: 'badge badge--success', text: 'Home delivery' }) : null,
        el('span', { className: 'badge badge--neutral', text: dist !== null ? `${dist} km away` : 'Enable location for distance' })
      ]),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        el('a', { href: `tel:${s.phone}`, className: 'btn btn--secondary btn--sm' }, [
          el('i', { className: 'fa-solid fa-phone', 'aria-hidden': 'true' }), 'Call'
        ]),
        el('a', { href: buildDirectionsUrl(s.location, state.userCoords), target: '_blank', rel: 'noopener noreferrer', className: 'btn btn--outline btn--sm', text: 'Get Directions' }),
        el('a', { href: `emergency/index.html?tab=medicines&store=${encodeURIComponent(s.id)}`, className: 'btn btn--primary btn--sm', text: 'Request Medicine' })
      ])
    ]);
    grid.appendChild(card);
  });
}

function syncMapMarkers(hospitals, stores) {
  if (!mapApi) return;
  const onSelect = (id) => {
    state.selectedId = id;
    renderHospitals(filterHospitals());
    renderStores(filterStores());
  };
  mapApi.setLayerMarkers('hospitals', hospitals, { color: '#3B82C4', icon: 'fa-hospital', onMarkerSelect: onSelect });
  mapApi.setLayerMarkers('stores', stores, { color: '#15803D', icon: 'fa-pills', onMarkerSelect: onSelect });
}

function filterDoctors() {
  const f = state.filters;
  const qLower = f.q.trim().toLowerCase();
  const mappedSpec = resolveMappedSpecialty(qLower);

  let results = state.doctors.filter((d) => {
    if (f.specialty && d.specialization !== f.specialty) return false;
    if (f.videoOnly && !d.videoConsultation) return false;
    if (f.maxFee && Number(d.consultationFee) > Number(f.maxFee)) return false;
    if (f.minExp && Number(d.experienceYears) < Number(f.minExp)) return false;
    if (f.openNow && !(d.availability?.status || '').toLowerCase().includes('today')) return false;
    if (f.hospitalQ && !(d.hospitalName || '').toLowerCase().includes(f.hospitalQ.toLowerCase())) return false;
    if (f.loc && !`${d.location?.city || ''} ${d.location?.area || ''}`.toLowerCase().includes(f.loc.toLowerCase())) return false;
    if (f.radiusKm && state.userCoords) {
      const dist = haversineKm(state.userCoords, d.location);
      if (dist !== null && dist > Number(f.radiusKm)) return false;
    }
    if (qLower) {
      const haystack = `${d.name} ${d.specialization} ${d.hospitalName} ${(d.searchKeywords || []).join(' ')}`.toLowerCase();
      if (!haystack.includes(qLower) && (!mappedSpec || d.specialization !== mappedSpec)) return false;
    }
    return true;
  });

  if (f.sort === 'fee-asc') results.sort((a, b) => a.consultationFee - b.consultationFee);
  else if (f.sort === 'fee-desc') results.sort((a, b) => b.consultationFee - a.consultationFee);
  else if (f.sort === 'distance' && state.userCoords) {
    results.sort((a, b) => (haversineKm(state.userCoords, a.location) ?? 999) - (haversineKm(state.userCoords, b.location) ?? 999));
  }
  return results;
}

function filterHospitals() {
  const f = state.filters;
  return state.hospitals.filter((h) => {
    if (f.hospitalQ && !h.name.toLowerCase().includes(f.hospitalQ.toLowerCase())) return false;
    if (f.loc && !`${h.city} ${h.area} ${h.address}`.toLowerCase().includes(f.loc.toLowerCase())) return false;
    if (f.facility && !(h.facilities || []).includes(f.facility)) return false;
    if (f.openNow && !getOpenStatus(h).isOpen) return false;
    return true;
  });
}

function filterStores() {
  const f = state.filters;
  return state.stores.filter((s) => {
    if (f.loc && !`${s.city} ${s.area} ${s.address}`.toLowerCase().includes(f.loc.toLowerCase())) return false;
    if (f.openNow && !getOpenStatus(s).isOpen) return false;
    return true;
  });
}

function applyFilters() {
  setUrlParams({ q: state.filters.q, loc: state.filters.loc, spec: state.filters.specialty });
  renderActiveFilterChips();
  const docs = filterDoctors();
  const hosps = filterHospitals();
  const stores = filterStores();
  renderDoctors(docs);
  renderHospitals(hosps);
  renderStores(stores);
  syncMapMarkers(hosps, stores);
}

function saveRecentLocation(loc) {
  if (!loc) return;
  try {
    const arr = JSON.parse(localStorage.getItem(RECENT_LOCS_KEY) || '[]');
    const next = [loc, ...arr.filter((x) => x !== loc)].slice(0, 4);
    localStorage.setItem(RECENT_LOCS_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

function bindSearchAndControls() {
  const qInput = document.getElementById('search-query');
  const locInput = document.getElementById('search-location');
  const hospInput = document.getElementById('search-hospital');
  const autoBox = document.getElementById('search-autocomplete');
  const locBox = document.getElementById('location-suggestions');

  const debouncedFilter = debounce(() => applyFilters(), 300);

  qInput.addEventListener('input', (e) => {
    const val = e.target.value;
    state.filters.q = val;
    debouncedFilter();

    clear(autoBox);
    const q = val.trim().toLowerCase();
    if (!q) { autoBox.classList.add('hidden'); return; }
    const suggestions = [];
    SPECIALTIES.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 3).forEach((s) => suggestions.push({ label: s.name, meta: 'Specialty', val: s.name }));
    const condMatch = resolveMappedSpecialty(q);
    if (condMatch) suggestions.push({ label: `${val} → ${condMatch}`, meta: 'Condition match', val: condMatch });
    state.doctors.filter((d) => d.name.toLowerCase().includes(q)).slice(0, 3).forEach((d) => suggestions.push({ label: d.name, meta: d.specialization, val: d.name }));

    if (!suggestions.length) { autoBox.classList.add('hidden'); return; }
    suggestions.forEach((sg) => {
      autoBox.appendChild(el('button', {
        type: 'button',
        className: 'autocomplete-item',
        onClick: () => {
          qInput.value = sg.val;
          state.filters.q = sg.val;
          autoBox.classList.add('hidden');
          applyFilters();
        }
      }, [el('span', { text: sg.label }), el('span', { className: 'text-xs text-muted', text: sg.meta })]));
    });
    autoBox.classList.remove('hidden');
  });

  locInput.addEventListener('focus', () => {
    clear(locBox);
    let recent = [];
    try { recent = JSON.parse(localStorage.getItem(RECENT_LOCS_KEY) || '[]'); } catch { recent = []; }
    const presets = [...new Set([...recent, 'Deccan Gymkhana', 'Kothrud', 'Baner', 'Shivajinagar', 'Pune'])];
    presets.forEach((loc) => {
      locBox.appendChild(el('button', {
        type: 'button',
        className: 'autocomplete-item',
        onClick: () => {
          locInput.value = loc;
          state.filters.loc = loc;
          locBox.classList.add('hidden');
          applyFilters();
        }
      }, [el('span', { text: loc }), el('span', { className: 'text-xs text-muted', text: 'Area' })]));
    });
    locBox.classList.remove('hidden');
  });

  locInput.addEventListener('input', (e) => {
    state.filters.loc = e.target.value;
    debouncedFilter();
  });

  hospInput.addEventListener('input', (e) => {
    state.filters.hospitalQ = e.target.value;
    debouncedFilter();
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.hero-search__field')) {
      autoBox.classList.add('hidden');
      locBox.classList.add('hidden');
    }
  });

  document.getElementById('hero-search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveRecentLocation(locInput.value.trim());
    applyFilters();
    document.getElementById('doctors-section')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.querySelectorAll('[data-quick-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const val = chip.dataset.quickChip;
      if (val === 'openNow') state.filters.openNow = !state.filters.openNow;
      else if (val === 'video') state.filters.videoOnly = !state.filters.videoOnly;
      else state.filters.specialty = state.filters.specialty === val ? '' : val;
      chip.classList.toggle('is-active');
      document.getElementById('filter-specialty').value = state.filters.specialty;
      applyFilters();
      document.getElementById('doctors-section')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  document.getElementById('filter-specialty').addEventListener('change', (e) => { state.filters.specialty = e.target.value; applyFilters(); renderSpecialties(); });
  document.getElementById('filter-radius').addEventListener('change', (e) => { state.filters.radiusKm = e.target.value; applyFilters(); });
  document.getElementById('filter-fee').addEventListener('change', (e) => { state.filters.maxFee = e.target.value; applyFilters(); });
  document.getElementById('filter-experience').addEventListener('change', (e) => { state.filters.minExp = e.target.value; applyFilters(); });
  document.getElementById('filter-facility').addEventListener('change', (e) => { state.filters.facility = e.target.value; applyFilters(); });
  document.getElementById('sort-doctors').addEventListener('change', (e) => { state.filters.sort = e.target.value; applyFilters(); });
  document.getElementById('btn-all-specialties').addEventListener('click', openAllSpecialtiesModal);

  const handleLocate = async () => {
    if (!mapApi) return;
    try {
      const coords = await mapApi.requestUserLocation();
      state.userCoords = coords;
      showToast('Location updated! Showing distances from you.', 'success');
      applyFilters();
    } catch (err) {
      showToast(err.message || 'No problem. You can type your area instead.', 'info');
    }
  };
  document.getElementById('btn-hero-gps').addEventListener('click', handleLocate);
  document.getElementById('btn-enable-location').addEventListener('click', handleLocate);
  document.getElementById('btn-map-locate').addEventListener('click', handleLocate);

  document.getElementById('toggle-map-hospitals').addEventListener('change', (e) => mapApi?.toggleLayer('hospitals', e.target.checked));
  document.getElementById('toggle-map-stores').addEventListener('change', (e) => mapApi?.toggleLayer('stores', e.target.checked));
}

async function loadData() {
  const docGrid = document.getElementById('doctors-grid');
  const hospGrid = document.getElementById('hospitals-grid');
  const storeGrid = document.getElementById('stores-grid');
  renderSkeletons(docGrid, 3);
  renderSkeletons(hospGrid, 2);
  renderSkeletons(storeGrid, 3);

  try {
    const [docRes, hospRes, storeRes] = await Promise.all([
      DataService.getVerifiedDoctors(),
      DataService.getApprovedHospitals(),
      DataService.getMedicalStores()
    ]);
    state.doctors = docRes.items;
    state.hospitals = hospRes.items;
    state.stores = storeRes.items;

    // Trust strip with real counts
    const trust = document.getElementById('trust-strip');
    if (trust && (state.doctors.length || state.hospitals.length)) {
      clear(trust);
      trust.classList.remove('hidden');
      trust.append(
        el('div', { className: 'trust-stat' }, [el('strong', { text: `${state.doctors.length}+` }), 'Verified Doctors']),
        el('div', { className: 'trust-stat' }, [el('strong', { text: `${state.hospitals.length}+` }), 'Partner Hospitals']),
        el('div', { className: 'trust-stat' }, [el('strong', { text: `${state.stores.length}+` }), 'Medical Stores'])
      );
    }

    renderSpecialties();

    // Hydrate from URL query params if present
    const params = getUrlParams();
    if (params.get('q')) {
      state.filters.q = params.get('q');
      document.getElementById('search-query').value = state.filters.q;
    }
    if (params.get('loc')) {
      state.filters.loc = params.get('loc');
      document.getElementById('search-location').value = state.filters.loc;
    }
    if (params.get('spec')) {
      state.filters.specialty = params.get('spec');
      document.getElementById('filter-specialty').value = state.filters.specialty;
    }

    applyFilters();
  } catch (err) {
    console.error(err);
    renderErrorState(docGrid, { onRetry: loadData });
    renderErrorState(hospGrid, { onRetry: loadData });
    renderErrorState(storeGrid, { onRetry: loadData });
  }
}

initGreeting();
renderServiceCards();
mapApi = createMedoraMap('home-map');
bindSearchAndControls();
loadData();

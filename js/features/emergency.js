/**
 * MEDORA — Task 3: Emergency & Community Assistance Controller
 * Blood Matching & Consented Contact, Medicine Request Store, Ambulance,
 * Volunteer First-Accept-Wins, Privacy-Safe Map, Unified 7-Status Tracker & FCM Consent
 */

import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';
import { createEmergencyBanner, createDisclaimerNote } from '../components/disclaimers.js';
import { createMedoraMap } from '../components/map-helper.js';
import { getCurrentUser } from '../services/auth-service.js';
import { DataService } from '../services/data-service.js';
import { BLOOD_GROUPS, BLOOD_COMPATIBILITY, DEFAULT_CITY_CENTER } from '../utils/seed-data.js';
import { firebaseConfig, getMessagingSafe, isFirebaseConfigured } from '../firebase/firebase-config.js';
import { getToken } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js';
import {
  el, clear, formatDateTimeHuman, formatCurrency, haversineKm,
  buildDirectionsUrl, showToast, openModal, confirmDialog, getUrlParams, renderEmptyState
} from '../utils/dom.js';

mountNavbar('emergency');
mountFooter();

const state = {
  tab: 'urgent',
  requests: [],
  donors: [],
  medicines: [],
  stores: [],
  ambulances: [],
  hospitals: [],
  cart: [],
  userCoords: null,
  reqFilterType: '',
  reqFilterPriority: '',
  reqSearch: '',
  bloodSearchGroup: 'O-',
  medSearch: '',
  selectedStoreId: ''
};

document.getElementById('emergency-banner-slot').appendChild(createEmergencyBanner());

function requireLoginOrRedirect(actionLabel = 'continue') {
  const user = getCurrentUser();
  if (user) return user;
  showToast(`Please log in to ${actionLabel}.`, 'info');
  window.location.href = `../auth/login.html?redirect=${encodeURIComponent(window.location.href)}`;
  return null;
}

function priorityBadge(priority) {
  if (priority === 'critical') return el('span', { className: 'badge badge--danger' }, [el('i', { className: 'fa-solid fa-circle-exclamation', 'aria-hidden': 'true' }), 'Critical']);
  if (priority === 'urgent') return el('span', { className: 'badge badge--warning' }, [el('i', { className: 'fa-solid fa-bolt', 'aria-hidden': 'true' }), 'Urgent']);
  return el('span', { className: 'badge badge--info' }, [el('i', { className: 'fa-solid fa-circle-info', 'aria-hidden': 'true' }), 'Normal']);
}

function statusBadge(status) {
  const map = {
    Submitted: 'badge--info',
    'Under Review': 'badge--warning',
    Accepted: 'badge--info',
    'In Progress': 'badge--yellow',
    Completed: 'badge--success',
    Rejected: 'badge--danger',
    Cancelled: 'badge--neutral'
  };
  return el('span', { className: `badge ${map[status] || 'badge--neutral'}`, text: status });
}

function renderServiceCards() {
  const grid = document.getElementById('emergency-service-cards');
  clear(grid);
  const items = [
    { title: 'Request Blood', desc: 'Find exact & compatible blood donors safely.', icon: 'fa-droplet', tab: 'blood', emergency: true },
    { title: 'Request Medicines', desc: 'Check local store stock & upload prescriptions.', icon: 'fa-pills', tab: 'medicines' },
    { title: 'Find Ambulance', desc: 'Verified ALS/BLS helplines & availability.', icon: 'fa-truck-medical', tab: 'ambulance', emergency: true },
    { title: 'Volunteer Assistance', desc: 'Transport, elderly escort & community help.', icon: 'fa-hand-holding-heart', tab: 'volunteer' },
    { title: 'Find Nearby Hospital', desc: '24x7 emergency hospitals & directions.', icon: 'fa-hospital', href: '../index.html#hospitals-section' },
    { title: 'Citizen Emergency Help', desc: 'Direct 112 dial & live request tracker.', icon: 'fa-phone-volume', tab: 'urgent' }
  ];

  items.forEach((c) => {
    grid.appendChild(el('button', {
      type: 'button',
      className: `card card--interactive text-left ${c.emergency ? 'card--emergency' : ''}`.trim(),
      style: 'cursor:pointer;text-align:left;',
      onClick: () => {
        if (c.href) window.location.href = c.href;
        else switchTab(c.tab);
      }
    }, [
      el('div', { style: 'display:flex;align-items:center;gap:12px;' }, [
        el('div', { className: 'service-card__icon', style: 'margin:0;width:44px;height:44px;' }, [el('i', { className: `fa-solid ${c.icon}`, 'aria-hidden': 'true' })]),
        el('div', {}, [
          el('strong', { text: c.title }),
          el('div', { className: 'text-xs text-muted', text: c.desc })
        ])
      ])
    ]));
  });
}

/* ==================== TAB 1: UNIFIED URGENT FEED & TRACKER ==================== */
function renderUrgentFeed(root) {
  const typeSel = el('select', { className: 'form-control', onChange: (e) => { state.reqFilterType = e.target.value; renderTab(); } }, [
    el('option', { value: '', text: 'All categories' }),
    ...['blood', 'medicine', 'ambulance', 'volunteer'].map((t) => el('option', { value: t, text: t.toUpperCase(), selected: state.reqFilterType === t }))
  ]);
  const prioSel = el('select', { className: 'form-control', onChange: (e) => { state.reqFilterPriority = e.target.value; renderTab(); } }, [
    el('option', { value: '', text: 'All priorities' }),
    ...['critical', 'urgent', 'normal'].map((p) => el('option', { value: p, text: p.toUpperCase(), selected: state.reqFilterPriority === p }))
  ]);
  const searchIn = el('input', {
    type: 'search', className: 'form-control', value: state.reqSearch, placeholder: 'Search urgent requests…',
    onInput: (e) => { state.reqSearch = e.target.value; renderTab(); }
  });

  root.appendChild(el('div', { className: 'filter-bar' }, [searchIn, typeSel, prioSel]));

  const weight = { critical: 0, urgent: 1, normal: 2 };
  const filtered = state.requests
    .filter((r) => (!state.reqFilterType || r.type === state.reqFilterType))
    .filter((r) => (!state.reqFilterPriority || r.priority === state.reqFilterPriority))
    .filter((r) => (!state.reqSearch || `${r.title} ${r.details} ${r.approxLocation?.area || ''}`.toLowerCase().includes(state.reqSearch.toLowerCase())))
    .sort((a, b) => (weight[a.priority] ?? 3) - (weight[b.priority] ?? 3));

  if (!filtered.length) {
    renderEmptyState(root, { icon: 'fa-clipboard-check', title: 'No requests match your filters', message: 'Try clearing the category or priority filter.' });
    return;
  }

  const user = getCurrentUser();
  const grid = el('div', { className: 'grid grid--2' });
  filtered.forEach((req) => {
    const canCancel = user && req.requesterId === user.uid && ['Submitted', 'Under Review'].includes(req.status);
    grid.appendChild(el('article', { className: `card ${req.priority === 'critical' ? 'card--emergency' : ''}`.trim() }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;flex-wrap:wrap;' }, [
        el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, [
          el('span', { className: 'badge badge--neutral', text: req.type.toUpperCase() }),
          priorityBadge(req.priority),
          statusBadge(req.status),
          req.typeSpecific?.verifiedByHospital ? el('span', { className: 'badge badge--success', text: 'Hospital verified' }) : null
        ]),
        el('span', { className: 'text-xs text-muted', text: formatDateTimeHuman(req.createdAt) })
      ]),
      el('h3', { text: req.title, style: 'font-size:1.1rem;' }),
      el('p', { className: 'text-sm text-muted', text: req.details }),
      el('div', { className: 'text-xs text-muted mb-3' }, [
        el('i', { className: 'fa-solid fa-location-dot', 'aria-hidden': 'true', style: 'margin-right:4px;' }),
        `Approximate area: ${req.approxLocation?.area || 'Pune'}, ${req.approxLocation?.city || 'Pune'}`
      ]),
      el('div', { className: 'timeline mb-3' }, (req.statusHistory || []).map((st) =>
        el('div', { className: 'timeline__item text-xs' }, [
          el('strong', { text: st.status }),
          ` (${st.actorRole}) • ${formatDateTimeHuman(st.timestamp)}${st.note ? ' — ' + st.note : ''}`
        ])
      )),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        req.type === 'volunteer' && req.status === 'Submitted' ? el('button', {
          type: 'button', className: 'btn btn--primary btn--sm', text: 'Accept Volunteer Task',
          onClick: async () => {
            if (!requireLoginOrRedirect('accept volunteer tasks')) return;
            try {
              await DataService.claimVolunteerTask(req.id);
              showToast('Thank you! Task accepted.', 'success');
              await reloadData();
            } catch (err) {
              showToast(err.message, 'error');
            }
          }
        }) : null,
        canCancel ? el('button', {
          type: 'button', className: 'btn btn--danger btn--sm', text: 'Cancel Request',
          onClick: async () => {
            const res = await confirmDialog({ title: 'Cancel request?', message: 'This marks your assistance request as Cancelled.' });
            if (!res.confirmed) return;
            await DataService.updateRequestStatus(req.id, 'Cancelled', 'Cancelled by requester');
            showToast('Request cancelled.', 'info');
            await reloadData();
          }
        }) : null,
        el('button', {
          type: 'button', className: 'btn btn--ghost btn--sm', text: 'Report',
          onClick: async () => {
            const res = await confirmDialog({ title: 'Report concern', message: 'Let MEDORA moderators review this request.', confirmLabel: 'Submit Report', requireReason: true });
            if (!res.confirmed) return;
            await DataService.reportContent({ targetType: 'request', targetId: req.id, reason: res.reason });
            showToast('Thank you. Our team will review this report.', 'success');
          }
        })
      ])
    ]));
  });
  root.appendChild(grid);
}

/* ==================== TAB 2: BLOOD DONATION & MATCHING ==================== */
function renderBloodModule(root) {
  root.appendChild(createDisclaimerNote('blood'));
  const user = getCurrentUser();

  const layout = el('div', { className: 'grid grid--2 mb-6' });

  // A. Request Blood (under a minute)
  const reqGroupSel = el('select', { className: 'form-control', onChange: (e) => { state.bloodSearchGroup = e.target.value; renderTab(); } },
    BLOOD_GROUPS.map((g) => el('option', { value: g, text: g, selected: state.bloodSearchGroup === g }))
  );
  const reqHospIn = el('input', { type: 'text', className: 'form-control', placeholder: 'Hospital name', list: 'medora-hosp-datalist' });
  const reqAreaIn = el('input', { type: 'text', className: 'form-control', value: 'Deccan Gymkhana', placeholder: 'Area / Locality' });
  const reqUnitsIn = el('input', { type: 'number', min: '1', max: '6', className: 'form-control', value: '1' });
  const reqPrioSel = el('select', { className: 'form-control' }, [
    el('option', { value: 'critical', text: 'Critical (Needed immediately)' }),
    el('option', { value: 'urgent', text: 'Urgent (Today)' }),
    el('option', { value: 'normal', text: 'Normal (Planned)' })
  ]);

  const hospDataList = el('datalist', { id: 'medora-hosp-datalist' }, state.hospitals.map((h) => el('option', { value: h.name })));

  const requestForm = el('form', { className: 'card' }, [
    el('h2', { text: 'Request Blood (Under 1 Minute)', style: 'font-size:1.3rem;' }),
    hospDataList,
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Required Blood Group' }), reqGroupSel]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Units needed' }), reqUnitsIn])
    ]),
    el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Hospital name' }), reqHospIn]),
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Area' }), reqAreaIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Urgency' }), reqPrioSel])
    ]),
    el('button', { type: 'submit', className: 'btn btn--emergency btn--block', text: 'Post Blood Request & Match Donors' })
  ]);

  requestForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!requireLoginOrRedirect('post a blood request')) return;
    await DataService.createRequest({
      type: 'blood',
      title: `${reqPrioSel.value === 'critical' ? 'Critical' : 'Urgent'} ${reqGroupSel.value} Blood Needed (${reqUnitsIn.value} Unit${reqUnitsIn.value > 1 ? 's' : ''})`,
      details: `Hospital: ${reqHospIn.value || 'Local hospital'}. Please contact through MEDORA consent flow.`,
      priority: reqPrioSel.value,
      approxLocation: { lat: state.userCoords?.lat || 18.52, lng: state.userCoords?.lng || 73.85, area: reqAreaIn.value || 'Pune', city: 'Pune' },
      typeSpecific: { bloodGroup: reqGroupSel.value, units: Number(reqUnitsIn.value), hospitalName: reqHospIn.value }
    });
    showToast('Blood request posted! Matching donors shown below.', 'success');
    await reloadData();
  });

  // B. Register as Blood Donor
  const dNameIn = el('input', { type: 'text', className: 'form-control', value: user?.name || '', placeholder: 'Your full name' });
  const dGroupSel = el('select', { className: 'form-control' }, BLOOD_GROUPS.map((g) => el('option', { value: g, text: g })));
  const dPhoneIn = el('input', { type: 'tel', className: 'form-control', value: user?.phone || '', placeholder: '10-digit mobile (kept private)' });
  const dAreaIn = el('input', { type: 'text', className: 'form-control', value: 'Shivajinagar', placeholder: 'Approximate locality only' });
  const dAvailSel = el('select', { className: 'form-control' }, ['Available', 'Emergencies only', 'Not available right now'].map((a) => el('option', { value: a, text: a })));
  const dConsent = el('input', { type: 'checkbox', checked: true });

  const donorForm = el('form', { className: 'card' }, [
    el('h2', { text: 'Register as a Blood Donor', style: 'font-size:1.3rem;' }),
    el('p', { className: 'text-xs text-muted', text: 'Your phone number and exact address are NEVER listed publicly.' }),
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Full name' }), dNameIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Blood group' }), dGroupSel])
    ]),
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Private mobile' }), dPhoneIn]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Approximate area' }), dAreaIn])
    ]),
    el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Availability' }), dAvailSel]),
    el('label', { style: 'display:flex;gap:8px;align-items:flex-start;margin-bottom:12px;cursor:pointer;' }, [
      dConsent,
      el('span', { className: 'text-xs', text: 'Consent: My exact address will never be shown publicly. Contact is shared only when I accept.' })
    ]),
    el('button', { type: 'submit', className: 'btn btn--primary btn--block', text: 'Save Donor Profile' })
  ]);

  donorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!requireLoginOrRedirect('register as a blood donor')) return;
    if (!dConsent.checked) return showToast('Please accept the privacy consent.', 'warning');
    await DataService.registerBloodDonor({
      name: dNameIn.value,
      bloodGroup: dGroupSel.value,
      phone: dPhoneIn.value,
      area: dAreaIn.value,
      availability: dAvailSel.value
    });
    showToast('Thank you for registering as a donor!', 'success');
    await reloadData();
  });

  layout.append(requestForm, donorForm);
  root.appendChild(layout);

  // Donor Matching Results (Exact first, then compatible)
  const compatGroups = BLOOD_COMPATIBILITY[state.bloodSearchGroup] || [state.bloodSearchGroup];
  const matches = state.donors
    .filter((d) => compatGroups.includes(d.bloodGroup) && d.availability !== 'Not available right now')
    .sort((a, b) => (a.bloodGroup === state.bloodSearchGroup ? 0 : 1) - (b.bloodGroup === state.bloodSearchGroup ? 0 : 1));

  root.appendChild(el('h3', { text: `Matching Donors for ${state.bloodSearchGroup} (${matches.length})` }));
  const donorGrid = el('div', { className: 'grid grid--3 mb-6' });
  const contactReqs = DataService.getDonorContactRequests();

  matches.forEach((d) => {
    const isExact = d.bloodGroup === state.bloodSearchGroup;
    const dist = haversineKm(state.userCoords || DEFAULT_CITY_CENTER, d.approxLocation);
    const existingReq = contactReqs.find((c) => c.donorId === d.id && user && c.requesterId === user.uid);

    donorGrid.appendChild(el('article', { className: 'card' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;' }, [
        el('strong', { text: d.maskedName }),
        el('span', { className: 'badge badge--danger', text: d.bloodGroup })
      ]),
      el('div', { className: 'text-xs text-muted mb-2', text: `${d.area} • About ${dist ?? 2} km away` }),
      el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;' }, [
        el('span', { className: `badge ${isExact ? 'badge--success' : 'badge--yellow'}`, text: isExact ? 'Exact match' : 'Compatible group — verify with hospital' }),
        el('span', { className: 'badge badge--neutral', text: d.availability })
      ]),
      existingReq?.status === 'accepted'
        ? el('div', { className: 'banner banner--info text-xs' }, [
            el('strong', { text: `Consented contact: ${existingReq.revealedContact}` })
          ])
        : existingReq?.status === 'pending'
          ? el('span', { className: 'badge badge--warning', text: 'Contact request sent — waiting for donor consent' })
          : el('button', {
              type: 'button', className: 'btn btn--secondary btn--sm btn--block', text: 'Request Contact (Consent Required)',
              onClick: async () => {
                if (!requireLoginOrRedirect('send a donor contact request')) return;
                await DataService.requestDonorContact(d.id, `Urgent ${state.bloodSearchGroup} blood request`);
                showToast('In-app contact request sent! Contact details stay hidden until donor accepts.', 'success');
                renderTab();
              }
            })
    ]));
  });
  root.appendChild(donorGrid);

  // Donor Inbox (if signed in as a blood donor, or demo preview)
  const incoming = contactReqs.filter((c) => !user || c.donorId === user.uid || user.role === 'blood_donor');
  if (incoming.length) {
    root.appendChild(el('h3', { text: 'Donor Contact Requests (Consent Control)' }));
    incoming.forEach((c) => {
      root.appendChild(el('div', { className: 'card mb-3', style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;' }, [
        el('div', {}, [
          el('strong', { text: `Request from ${c.requesterName}` }),
          el('div', { className: 'text-xs text-muted', text: `${c.message} • Status: ${c.status}` })
        ]),
        c.status === 'pending' ? el('div', { style: 'display:flex;gap:8px;' }, [
          el('button', { type: 'button', className: 'btn btn--success btn--sm', text: 'Accept & Share My Contact', onClick: async () => { await DataService.respondDonorContact(c.id, true); showToast('Contact shared with requester only.', 'success'); renderTab(); } }),
          el('button', { type: 'button', className: 'btn btn--outline btn--sm', text: 'Decline', onClick: async () => { await DataService.respondDonorContact(c.id, false); showToast('Request declined.', 'info'); renderTab(); } })
        ]) : el('span', { className: 'badge badge--neutral', text: c.status })
      ]));
    });
  }
}

/* ==================== TAB 3: MEDICINE REQUESTS (AMAZON-STYLE BROWSING + RX SAFEGUARD) ==================== */
function renderMedicineModule(root) {
  root.appendChild(createDisclaimerNote('medicine'));
  const user = getCurrentUser();

  // Pharmacy Portal section when logged in as pharmacy
  if (user?.role === 'pharmacy') {
    const addName = el('input', { type: 'text', className: 'form-control', placeholder: 'Medicine name & strength' });
    const addPrice = el('input', { type: 'number', className: 'form-control', placeholder: 'Price (INR)' });
    const addStock = el('input', { type: 'number', className: 'form-control', placeholder: 'Stock qty' });
    const addRx = el('input', { type: 'checkbox' });
    const pForm = el('form', { className: 'card mb-6' }, [
      el('h3', { text: 'Pharmacy Inventory & Request Portal' }),
      el('div', { className: 'form-row form-row--3' }, [addName, addPrice, addStock]),
      el('label', { style: 'display:flex;gap:8px;align-items:center;margin:10px 0;' }, [addRx, el('span', { className: 'text-sm', text: 'Requires valid prescription' })]),
      el('button', { type: 'submit', className: 'btn btn--primary btn--sm', text: 'Add / Update Medicine' })
    ]);
    pForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!addName.value.trim()) return;
      await DataService.saveMedicine({
        storeId: user.storeId || 'store-noble',
        storeName: user.name,
        name: addName.value.trim(),
        genericName: addName.value.trim(),
        strength: '',
        form: 'Pack',
        price: Number(addPrice.value || 50),
        stock: Number(addStock.value || 10),
        availability: Number(addStock.value) > 10 ? 'In stock' : Number(addStock.value) > 0 ? 'Low stock' : 'Out of stock',
        requiresPrescription: addRx.checked
      });
      showToast('Medicine inventory updated.', 'success');
      await reloadData();
    });
    root.appendChild(pForm);
  }

  // Search & Store Filter
  const searchIn = el('input', {
    type: 'search', className: 'form-control', value: state.medSearch,
    placeholder: 'Search medicines by brand or generic name (e.g. Paracetamol, Dolo, Insulin)…',
    onInput: (e) => { state.medSearch = e.target.value; renderTab(); }
  });
  const storeSel = el('select', { className: 'form-control', onChange: (e) => { state.selectedStoreId = e.target.value; renderTab(); } }, [
    el('option', { value: '', text: 'All verified medical stores' }),
    ...state.stores.map((s) => el('option', { value: s.id, text: s.name, selected: state.selectedStoreId === s.id }))
  ]);

  root.appendChild(el('div', { className: 'filter-bar' }, [searchIn, storeSel]));

  const filteredMeds = state.medicines.filter((m) => {
    if (state.selectedStoreId && m.storeId !== state.selectedStoreId) return false;
    if (state.medSearch) {
      const q = state.medSearch.toLowerCase();
      return `${m.name} ${m.genericName} ${m.storeName}`.toLowerCase().includes(q);
    }
    return true;
  });

  const medGrid = el('div', { className: 'grid grid--3 mb-6' });
  filteredMeds.forEach((m) => {
    const stockBadge = m.availability === 'In stock' ? 'badge--success'
      : m.availability === 'Low stock' ? 'badge--warning' : 'badge--danger';
    medGrid.appendChild(el('article', { className: 'card' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:6px;' }, [
        el('strong', { text: m.name }),
        el('span', { className: `badge ${stockBadge}`, text: m.availability })
      ]),
      el('div', { className: 'text-xs text-muted mb-2', text: `${m.genericName} • ${m.form}` }),
      el('div', { className: 'text-xs text-muted mb-2', text: `Store: ${m.storeName}` }),
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;' }, [
        el('strong', { text: formatCurrency(m.price), style: 'font-size:1.1rem;color:var(--primary-dark);' }),
        m.requiresPrescription ? el('span', { className: 'badge badge--yellow', text: 'Rx Required' }) : el('span', { className: 'badge badge--neutral', text: 'OTC' })
      ]),
      el('button', {
        type: 'button',
        className: 'btn btn--primary btn--sm btn--block',
        disabled: m.availability === 'Out of stock',
        text: m.availability === 'Out of stock' ? 'Out of stock' : 'Add to Request List',
        onClick: () => {
          const existing = state.cart.find((c) => c.id === m.id);
          if (existing) existing.qty += 1;
          else state.cart.push({ ...m, qty: 1 });
          showToast(`Added ${m.name} to your medicine request.`, 'success');
          renderTab();
        }
      })
    ]));
  });
  root.appendChild(medGrid);

  // Medicine Request Cart Box (NO online checkout — prescription + pharmacy verification only)
  if (state.cart.length) {
    const needsRx = state.cart.some((c) => c.requiresPrescription);
    const rxFileIn = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png', className: 'form-control' });
    const modeSel = el('select', { className: 'form-control' }, [el('option', { value: 'Pickup', text: 'Store Pickup' }), el('option', { value: 'Delivery', text: 'Home Delivery' })]);
    const notesIn = el('textarea', { className: 'form-control', rows: '2', placeholder: 'Optional notes for the pharmacist' });

    const cartCard = el('div', { className: 'card', style: 'border:2px solid var(--primary);' }, [
      el('h3', { text: `Your Medicine Request (${state.cart.length} item${state.cart.length > 1 ? 's' : ''})` }),
      ...state.cart.map((c) => el('div', { style: 'display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border-color);' }, [
        el('span', { text: `${c.name} × ${c.qty} (${c.storeName})` }),
        el('strong', { text: formatCurrency(c.price * c.qty) })
      ])),
      needsRx ? el('div', { className: 'form-group mt-4' }, [
        el('label', { className: 'form-label', text: 'Upload Valid Prescription (Required for Rx medicines)' }),
        rxFileIn,
        el('span', { className: 'form-privacy', text: 'Private: Visible only to you and the selected pharmacy. The pharmacy will verify your prescription before supplying it.' })
      ]) : null,
      el('div', { className: 'form-row form-row--2 mt-4' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Fulfillment' }), modeSel]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Note' }), notesIn])
      ]),
      el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;' }, [
        el('button', {
          type: 'button', className: 'btn btn--primary', text: 'Submit Medicine Request (No Online Payment)',
          onClick: async () => {
            if (!requireLoginOrRedirect('submit a medicine request')) return;
            if (needsRx && !rxFileIn.files?.length) {
              return showToast('Please upload a valid prescription for Rx medicines.', 'warning');
            }
            await DataService.createRequest({
              type: 'medicine',
              title: `Medicine Request: ${state.cart.map((c) => `${c.name} (×${c.qty})`).join(', ')}`,
              details: `${modeSel.value} from ${state.cart[0].storeName}. ${notesIn.value}`,
              priority: 'urgent',
              approxLocation: { lat: 18.52, lng: 73.84, area: 'Pune', city: 'Pune' },
              typeSpecific: { storeName: state.cart[0].storeName, mode: modeSel.value, hasPrescription: needsRx }
            });
            state.cart = [];
            showToast('Medicine request sent to the pharmacy for verification!', 'success');
            switchTab('urgent');
          }
        }),
        el('button', { type: 'button', className: 'btn btn--outline', text: 'Clear List', onClick: () => { state.cart = []; renderTab(); } })
      ])
    ]);
    root.appendChild(cartCard);
  }
}

/* ==================== TAB 4: AMBULANCE MODULE ==================== */
function renderAmbulanceModule(root) {
  root.appendChild(createDisclaimerNote('ambulance'));
  const user = getCurrentUser();

  if (user?.role === 'ambulance_provider') {
    const mine = state.ambulances.find((a) => a.id === user.providerId) || state.ambulances[0];
    if (mine) {
      const availSel = el('select', { className: 'form-control' }, ['Available', 'Busy', 'Offline'].map((v) => el('option', { value: v, text: v, selected: mine.availability === v })));
      const shareChk = el('input', { type: 'checkbox', checked: Boolean(mine.shareLocation) });
      root.appendChild(el('div', { className: 'card mb-6', style: 'border-left:4px solid var(--primary);' }, [
        el('h3', { text: `Ambulance Provider Controls — ${mine.name}` }),
        el('div', { className: 'form-row form-row--2' }, [
          el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Current availability' }), availSel]),
          el('label', { style: 'display:flex;gap:8px;align-items:center;cursor:pointer;' }, [shareChk, el('span', { className: 'text-sm', text: 'Opt-in: Share approximate live location while Available' })])
        ]),
        el('button', {
          type: 'button', className: 'btn btn--primary btn--sm', text: 'Update Status',
          onClick: async () => {
            await DataService.updateAmbulanceStatus(mine.id, availSel.value, shareChk.checked);
            showToast('Ambulance status updated.', 'success');
            await reloadData();
          }
        })
      ]));
    }
  }

  const grid = el('div', { className: 'grid grid--2' });
  state.ambulances.forEach((a) => {
    const dist = haversineKm(state.userCoords || DEFAULT_CITY_CENTER, a.approxLocation);
    grid.appendChild(el('article', { className: 'card card--emergency' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;' }, [
        el('h3', { text: a.name, style: 'font-size:1.1rem;margin:0;' }),
        el('span', { className: `badge ${a.availability === 'Available' ? 'badge--success' : 'badge--warning'}`, text: a.availability })
      ]),
      el('div', { className: 'text-sm text-muted mb-2', text: `${a.vehicleType} • ${a.serviceArea} • ~${dist ?? 2} km away` }),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;' }, (a.facilities || []).map((f) => el('span', { className: 'chip chip--sm', text: f }))),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        el('a', { href: `tel:${a.helpline24x7 || a.phone}`, className: 'btn btn--emergency btn--sm' }, [
          el('i', { className: 'fa-solid fa-phone', 'aria-hidden': 'true' }), a.helpline24x7 || a.phone
        ]),
        el('button', {
          type: 'button', className: 'btn btn--outline btn--sm', text: 'Send Pickup Request',
          onClick: async () => {
            if (!requireLoginOrRedirect('send an ambulance request')) return;
            await DataService.createRequest({
              type: 'ambulance',
              title: `Ambulance Request (${a.name})`,
              details: 'Citizen requested non-guaranteed ambulance assistance.',
              priority: 'critical',
              approxLocation: { lat: state.userCoords?.lat || 18.52, lng: state.userCoords?.lng || 73.85, area: 'Pune', city: 'Pune' }
            });
            showToast('Request logged! Please also call the helpline or 112 directly for emergencies.', 'info');
            switchTab('urgent');
          }
        })
      ])
    ]));
  });
  root.appendChild(grid);
}

/* ==================== TAB 5: VOLUNTEER ASSISTANCE ==================== */
function renderVolunteerModule(root) {
  root.appendChild(createDisclaimerNote('volunteer'));
  const titleIn = el('input', { type: 'text', className: 'form-control', placeholder: 'e.g. Escort senior citizen for hospital visit' });
  const catSel = el('select', { className: 'form-control' }, ['Transport assistance', 'Medical supplies', 'Elderly care', 'Hospital assistance', 'Other community support'].map((c) => el('option', { value: c, text: c })));
  const areaIn = el('input', { type: 'text', className: 'form-control', value: 'Shivajinagar' });
  const detailsIn = el('textarea', { className: 'form-control', rows: '2', placeholder: 'Short description & preferred time' });

  const form = el('form', { className: 'card mb-6' }, [
    el('h3', { text: 'Request Community Volunteer Assistance' }),
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Category' }), catSel]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Approximate Area' }), areaIn])
    ]),
    el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Title' }), titleIn]),
    el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Details' }), detailsIn]),
    el('button', { type: 'submit', className: 'btn btn--primary', text: 'Post Volunteer Request' })
  ]);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!requireLoginOrRedirect('create a volunteer request')) return;
    if (!titleIn.value.trim()) return showToast('Please enter a short request title.', 'warning');
    await DataService.createRequest({
      type: 'volunteer',
      title: titleIn.value.trim(),
      details: detailsIn.value.trim() || catSel.value,
      priority: 'normal',
      approxLocation: { lat: 18.52, lng: 73.85, area: areaIn.value, city: 'Pune' },
      typeSpecific: { category: catSel.value }
    });
    showToast('Volunteer request posted! Community volunteers can now accept it.', 'success');
    await reloadData();
  });

  root.appendChild(form);

  const volTasks = state.requests.filter((r) => r.type === 'volunteer');
  root.appendChild(el('h3', { text: `Available & Active Volunteer Tasks (${volTasks.length})` }));
  volTasks.forEach((t) => {
    root.appendChild(el('article', { className: 'card mb-3' }, [
      el('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;' }, [
        el('strong', { text: t.title }),
        statusBadge(t.status)
      ]),
      el('p', { className: 'text-sm text-muted mb-2', text: `${t.details} • Area: ${t.approxLocation?.area}` }),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
        t.status === 'Submitted' ? el('button', {
          type: 'button', className: 'btn btn--primary btn--sm', text: 'Accept Task (First-Accept-Wins)',
          onClick: async () => {
            if (!requireLoginOrRedirect('accept volunteer tasks')) return;
            try {
              await DataService.claimVolunteerTask(t.id);
              showToast('Task claimed! You can update progress as you go.', 'success');
              await reloadData();
            } catch (err) {
              showToast(err.message, 'error');
            }
          }
        }) : null,
        t.status === 'Accepted' ? el('button', {
          type: 'button', className: 'btn btn--secondary btn--sm', text: 'Mark In Progress',
          onClick: async () => { await DataService.updateRequestStatus(t.id, 'In Progress', 'Volunteer is on the way'); await reloadData(); }
        }) : null,
        t.status === 'In Progress' ? el('button', {
          type: 'button', className: 'btn btn--success btn--sm', text: 'Mark Completed',
          onClick: async () => { await DataService.updateRequestStatus(t.id, 'Completed', 'Assistance completed'); await reloadData(); }
        }) : null
      ])
    ]));
  });
}

/* ==================== TAB 6: PRIVACY-SAFE MAP ==================== */
function renderMapTab(root) {
  root.appendChild(el('div', { className: 'banner banner--info mb-4' }, [
    el('div', { className: 'banner__content' }, [
      el('i', { className: 'fa-solid fa-shield-halved banner__icon', 'aria-hidden': 'true' }),
      el('span', { className: 'text-sm', text: 'Privacy-first map: Blood donors and volunteer requests appear ONLY as coarse ~1–2 km area circles — never exact home pins.' })
    ])
  ]));
  root.appendChild(el('div', { id: 'emergency-map', className: 'medora-map' }));
  setTimeout(() => {
    const mapApi = createMedoraMap('emergency-map');
    if (!mapApi) return;
    mapApi.setLayerMarkers('hospitals', state.hospitals, { color: '#3B82C4', icon: 'fa-hospital' });
    mapApi.setLayerMarkers('stores', state.stores, { color: '#15803D', icon: 'fa-pills' });
    mapApi.setLayerMarkers('ambulances', state.ambulances.filter((a) => a.shareLocation), { color: '#D97706', icon: 'fa-truck-medical' });
    mapApi.addCoarseAreaCircles('donors', state.donors.map((d) => ({
      lat: d.approxLocation.lat,
      lng: d.approxLocation.lng,
      label: `Blood Donor Area: ${d.area} (${d.bloodGroup})`,
      note: 'Coarse neighborhood circle only. Contact requires donor consent.'
    })));
    mapApi.invalidateSize();
  }, 50);
}

function renderTab() {
  const root = document.getElementById('emergency-tab-content');
  clear(root);
  if (state.tab === 'urgent') renderUrgentFeed(root);
  else if (state.tab === 'blood') renderBloodModule(root);
  else if (state.tab === 'medicines') renderMedicineModule(root);
  else if (state.tab === 'ambulance') renderAmbulanceModule(root);
  else if (state.tab === 'volunteer') renderVolunteerModule(root);
  else renderMapTab(root);
}

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll('[data-em-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.emTab === tab));
  renderTab();
}

function openFcmConsentModal() {
  const bloodChk = el('input', { type: 'checkbox', checked: true });
  const medChk = el('input', { type: 'checkbox', checked: true });
  const volChk = el('input', { type: 'checkbox', checked: true });
  const enableBtn = el('button', { type: 'button', className: 'btn btn--primary', text: 'Enable Browser Alerts' });

  const { close } = openModal({
    title: 'Notification & Alert Preferences',
    body: el('div', {}, [
      el('p', { className: 'text-sm text-muted', text: 'We only send calm, non-sensitive updates (for example: "A blood request near you needs O+"). You can turn these off anytime.' }),
      el('label', { style: 'display:flex;gap:8px;margin-bottom:8px;' }, [bloodChk, 'Urgent blood requests near me']),
      el('label', { style: 'display:flex;gap:8px;margin-bottom:8px;' }, [medChk, 'Medicine request status updates']),
      el('label', { style: 'display:flex;gap:8px;' }, [volChk, 'Volunteer & ambulance updates'])
    ]),
    footer: [enableBtn]
  });

  enableBtn.addEventListener('click', async () => {
    try {
      if ('Notification' in window) {
        const perm = await Notification.requestPermission();
        if (perm === 'granted' && isFirebaseConfigured()) {
          const messaging = await getMessagingSafe();
          if (messaging && !firebaseConfig.vapidKey.startsWith('YOUR_')) {
            await getToken(messaging, { vapidKey: firebaseConfig.vapidKey });
          }
        }
      }
      close();
      showToast('Alert preferences saved!', 'success');
    } catch {
      close();
      showToast('Preferences saved (in-app alerts active).', 'info');
    }
  });
}

async function reloadData() {
  const [reqRes, donorRes, medRes, storeRes, ambRes, hospRes] = await Promise.all([
    DataService.getPublicRequests(),
    DataService.getPublicBloodDonors(),
    DataService.getMedicines(),
    DataService.getMedicalStores(),
    DataService.getVerifiedAmbulances(),
    DataService.getApprovedHospitals()
  ]);
  state.requests = reqRes.items;
  state.donors = donorRes.items;
  state.medicines = medRes.items;
  state.stores = storeRes.items;
  state.ambulances = ambRes.items;
  state.hospitals = hospRes.items;
  renderTab();
}

function bindEvents() {
  document.querySelectorAll('[data-em-tab]').forEach((b) => {
    b.addEventListener('click', () => switchTab(b.dataset.emTab));
  });
  document.getElementById('btn-sticky-blood').addEventListener('click', () => switchTab('blood'));
  document.getElementById('btn-fcm-prefs').addEventListener('click', openFcmConsentModal);
  document.getElementById('btn-emergency-gps').addEventListener('click', () => {
    if (!navigator.geolocation) return showToast('Geolocation not supported.', 'warning');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.userCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        showToast('Approximate distances updated!', 'success');
        renderTab();
      },
      () => showToast('No problem. You can select your area manually.', 'info')
    );
  });
}

const params = getUrlParams();
if (params.get('tab')) state.tab = params.get('tab');
if (params.get('store')) state.selectedStoreId = params.get('store');

renderServiceCards();
bindEvents();
switchTab(state.tab);
reloadData();

/**
 * MEDORA — Task 4.6: Separate Veterinary Care Section (Pets, Livestock & Poultry)
 * Uses strictly separate collections (`animals`, `vetAppointments`, `vetRecords`, `vetRequests`).
 */

import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';
import { createDisclaimerNote } from '../components/disclaimers.js';
import { createMedoraMap } from '../components/map-helper.js';
import { getCurrentUser } from '../services/auth-service.js';
import { DataService } from '../services/data-service.js';
import { ANIMAL_CATEGORIES } from '../utils/seed-data.js';
import {
  el, clear, createAvatar, formatCurrency, formatDateHuman,
  buildDirectionsUrl, showToast, openModal
} from '../utils/dom.js';

mountNavbar('vet');
mountFooter();

document.getElementById('vet-disclaimer-slot').appendChild(createDisclaimerNote('veterinary'));

const state = {
  tab: 'doctors',
  category: '',
  vetSpec: '',
  vetHospitals: [],
  vetDoctors: [],
  animals: [],
  vetRecords: [],
  vetAppointments: [],
  vetRequests: []
};

function renderCategories() {
  const wrap = document.getElementById('vet-animal-categories');
  clear(wrap);
  wrap.appendChild(el('button', {
    type: 'button',
    className: `chip ${state.category === '' ? 'is-active' : ''}`.trim(),
    text: 'All Animals',
    onClick: () => { state.category = ''; renderCategories(); renderTab(); }
  }));
  ANIMAL_CATEGORIES.forEach((c) => {
    wrap.appendChild(el('button', {
      type: 'button',
      className: `chip ${state.category === c.id ? 'is-active' : ''}`.trim(),
      onClick: () => { state.category = state.category === c.id ? '' : c.id; renderCategories(); renderTab(); }
    }, [el('i', { className: `fa-solid ${c.icon}`, 'aria-hidden': 'true' }), c.label]));
  });
}

function openBookVetModal(vet) {
  const user = getCurrentUser();
  if (!user) {
    showToast('Please log in to book a veterinary visit.', 'info');
    window.location.href = `../auth/login.html?redirect=${encodeURIComponent(window.location.href)}`;
    return;
  }
  const animalSel = el('select', { className: 'form-control' }, state.animals.length
    ? state.animals.map((a) => el('option', { value: a.id, text: `${a.name} (${a.species})` }))
    : [el('option', { value: 'new-pet', text: 'My Pet / Animal' })]
  );
  const dateIn = el('input', { type: 'date', className: 'form-control', value: new Date().toISOString().split('T')[0], min: new Date().toISOString().split('T')[0] });
  const slotSel = el('select', { className: 'form-control' }, ['09:30', '10:30', '11:30', '15:00', '16:30'].map((t) => el('option', { value: t, text: t })));
  const reasonIn = el('input', { type: 'text', className: 'form-control', placeholder: 'e.g. Vaccination, fever, limping' });
  const btn = el('button', { type: 'button', className: 'btn btn--primary', text: `Confirm Vet Booking (${formatCurrency(vet.consultationFee)})` });

  const { close } = openModal({
    title: `Book Visit — ${vet.name}`,
    body: el('div', {}, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Select Animal Profile' }), animalSel]),
      el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Date' }), dateIn]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Time Slot' }), slotSel])
      ]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Reason' }), reasonIn])
    ]),
    footer: [btn]
  });

  btn.addEventListener('click', async () => {
    await DataService.bookVetAppointment({
      vetId: vet.id,
      animalId: animalSel.value,
      date: dateIn.value,
      timeSlot: slotSel.value,
      reason: reasonIn.value.trim() || 'Routine vet checkup'
    });
    close();
    showToast('Veterinary appointment booked!', 'success');
    await reloadData();
  });
}

function renderDoctorsTab(root) {
  const specSel = el('select', { className: 'form-control mb-4', style: 'max-width:280px;', onChange: (e) => { state.vetSpec = e.target.value; renderTab(); } }, [
    el('option', { value: '', text: 'All veterinary specializations' }),
    ...['Small animal', 'Livestock', 'Equine', 'Poultry', 'Surgery', 'Dermatology'].map((sp) => el('option', { value: sp, text: sp, selected: state.vetSpec === sp }))
  ]);
  root.appendChild(specSel);

  const filtered = state.vetDoctors.filter((v) => {
    if (state.category && !(v.animalsTreated || []).includes(state.category)) return false;
    if (state.vetSpec && v.specialization !== state.vetSpec) return false;
    return true;
  });

  const grid = el('div', { className: 'grid grid--2' });
  filtered.forEach((v) => {
    grid.appendChild(el('article', { className: 'card' }, [
      el('div', { style: 'display:flex;gap:12px;align-items:center;margin-bottom:10px;' }, [
        createAvatar('', v.name),
        el('div', {}, [
          el('h3', { text: v.name, style: 'font-size:1.15rem;margin-bottom:2px;' }),
          el('div', { className: 'text-sm', style: 'color:var(--vet-primary);font-weight:600;', text: `${v.specialization} • ${(v.qualifications || []).join(', ')}` }),
          el('div', { className: 'text-xs text-muted', text: `${v.hospitalName} • ${v.experienceYears} yrs exp` })
        ])
      ]),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;' },
        (v.animalsTreated || []).map((a) => el('span', { className: 'chip chip--sm', text: a }))
      ),
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
        el('strong', { text: `Consultation Fee: ${formatCurrency(v.consultationFee)}` }),
        el('button', { type: 'button', className: 'btn btn--primary btn--sm', text: 'Book Vet Visit', onClick: () => openBookVetModal(v) })
      ])
    ]));
  });
  root.appendChild(grid);
}

function renderHospitalsTab(root) {
  const filtered = state.vetHospitals.filter((h) => !state.category || (h.animalsTreated || []).includes(state.category));
  const grid = el('div', { className: 'grid grid--2 mb-6' });
  filtered.forEach((h) => {
    grid.appendChild(el('article', { className: 'card' }, [
      el('h3', { text: h.name }),
      el('p', { className: 'text-sm text-muted mb-2', text: `${h.address} • ${h.openingTime} – ${h.closingTime}` }),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;' }, (h.animalsTreated || []).map((a) => el('span', { className: 'chip chip--sm', text: a }))),
      el('div', { style: 'display:flex;gap:8px;' }, [
        el('a', { href: `tel:${h.phone}`, className: 'btn btn--secondary btn--sm', text: `Call ${h.phone}` }),
        el('a', { href: buildDirectionsUrl(h.location), target: '_blank', rel: 'noopener noreferrer', className: 'btn btn--outline btn--sm', text: 'Directions' })
      ])
    ]));
  });
  root.appendChild(grid);
  root.appendChild(el('div', { id: 'vet-map', className: 'medora-map' }));
  setTimeout(() => {
    const mapApi = createMedoraMap('vet-map');
    if (mapApi) {
      mapApi.setLayerMarkers('vet', filtered, { color: '#0F766E', icon: 'fa-paw' });
      mapApi.invalidateSize();
    }
  }, 50);
}

function renderAnimalsTab(root) {
  const nameIn = el('input', { type: 'text', className: 'form-control', placeholder: 'Animal name or herd tag (e.g. Bruno / Cow #14)' });
  const speciesSel = el('select', { className: 'form-control' }, ANIMAL_CATEGORIES.map((c) => el('option', { value: c.id, text: c.label })));
  const breedIn = el('input', { type: 'text', className: 'form-control', placeholder: 'Breed (e.g. Labrador, Gir, Osmanabadi)' });
  const ageIn = el('input', { type: 'text', className: 'form-control', placeholder: 'Age (e.g. 3 years)' });
  const weightIn = el('input', { type: 'text', className: 'form-control', placeholder: 'Weight (e.g. 24 kg)' });
  const vacIn = el('input', { type: 'text', className: 'form-control', placeholder: 'Vaccination notes' });

  const form = el('form', { className: 'card mb-6' }, [
    el('h3', { text: 'Add Pet or Livestock Profile (Separate Animal Record)' }),
    el('div', { className: 'form-row form-row--3' }, [nameIn, speciesSel, breedIn]),
    el('div', { className: 'form-row form-row--3 mt-4' }, [ageIn, weightIn, vacIn]),
    el('button', { type: 'submit', className: 'btn btn--primary mt-4', text: 'Save Animal Profile' })
  ]);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!nameIn.value.trim()) return showToast('Please enter animal name or ear tag.', 'warning');
    await DataService.saveAnimalProfile({
      name: nameIn.value.trim(),
      species: speciesSel.value,
      breed: breedIn.value.trim(),
      age: ageIn.value.trim(),
      weight: weightIn.value.trim(),
      vaccinationNotes: vacIn.value.trim()
    });
    showToast('Animal profile saved to isolated `animals` collection.', 'success');
    await reloadData();
  });

  root.appendChild(form);

  const grid = el('div', { className: 'grid grid--2' });
  state.animals.forEach((a) => {
    const recs = state.vetRecords.filter((r) => r.animalId === a.id);
    grid.appendChild(el('article', { className: 'card' }, [
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;' }, [
        el('strong', { text: `${a.name} (${a.species})` }),
        el('span', { className: 'badge badge--info', text: a.breed || 'Animal' })
      ]),
      el('div', { className: 'text-xs text-muted mb-3', text: `Age: ${a.age || 'N/A'} • Weight: ${a.weight || 'N/A'} • Tag: ${a.tagId || 'N/A'}` }),
      el('div', { className: 'text-xs mb-3', text: `Vaccination: ${a.vaccinationNotes || 'None recorded'}` }),
      el('h4', { text: 'Medical Timeline', style: 'font-size:0.95rem;' }),
      el('div', { className: 'timeline' }, recs.length
        ? recs.map((r) => el('div', { className: 'timeline__item text-xs' }, [`${formatDateHuman(r.date)} — ${r.diagnosis}: ${r.treatment}`]))
        : [el('div', { className: 'text-xs text-muted', text: 'No visits recorded yet.' })]
      )
    ]));
  });
  root.appendChild(grid);
}

function renderRequestsTab(root) {
  const spSel = el('select', { className: 'form-control' }, ANIMAL_CATEGORIES.map((c) => el('option', { value: c.id, text: c.label })));
  const areaIn = el('input', { type: 'text', className: 'form-control', value: 'Pune', placeholder: 'Village / Locality' });
  const noteIn = el('textarea', { className: 'form-control', rows: '2', placeholder: 'Describe the animal’s issue briefly' });
  const form = el('form', { className: 'card mb-6' }, [
    el('h3', { text: 'Request Urgent Veterinary Assistance' }),
    el('div', { className: 'form-row form-row--2' }, [spSel, areaIn]),
    el('div', { className: 'form-group mt-4' }, [noteIn]),
    el('button', { type: 'submit', className: 'btn btn--primary', text: 'Send Vet Assistance Request' })
  ]);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await DataService.createVetRequest({ animalType: spSel.value, area: areaIn.value, note: noteIn.value });
    showToast('Veterinary assistance request submitted!', 'success');
    await reloadData();
  });
  root.appendChild(form);

  state.vetRequests.forEach((r) => {
    root.appendChild(el('div', { className: 'card mb-3' }, [
      el('strong', { text: `${r.animalType.toUpperCase()} — ${r.area}` }),
      el('p', { className: 'text-sm text-muted mb-1', text: r.note }),
      el('span', { className: 'badge badge--info', text: r.status })
    ]));
  });
}

function renderTab() {
  const root = document.getElementById('vet-tab-content');
  clear(root);
  if (state.tab === 'doctors') renderDoctorsTab(root);
  else if (state.tab === 'hospitals') renderHospitalsTab(root);
  else if (state.tab === 'animals') renderAnimalsTab(root);
  else renderRequestsTab(root);
}

document.querySelectorAll('[data-vet-tab]').forEach((b) => {
  b.addEventListener('click', () => {
    state.tab = b.dataset.vetTab;
    document.querySelectorAll('[data-vet-tab]').forEach((x) => x.classList.toggle('is-active', x.dataset.vetTab === state.tab));
    renderTab();
  });
});

async function reloadData() {
  const user = getCurrentUser();
  const [vhRes, vdRes, ws] = await Promise.all([
    DataService.getVetHospitals(),
    DataService.getVetDoctors(),
    DataService.getVetWorkspace(user?.uid || 'demo-patient-1')
  ]);
  state.vetHospitals = vhRes.items;
  state.vetDoctors = vdRes.items;
  state.animals = ws.animals;
  state.vetRecords = ws.vetRecords;
  state.vetAppointments = ws.vetAppointments;
  state.vetRequests = ws.vetRequests;
  renderTab();
}

renderCategories();
reloadData();

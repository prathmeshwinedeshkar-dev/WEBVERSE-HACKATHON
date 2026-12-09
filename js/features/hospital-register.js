/**
 * MEDORA — Task 4.1: Multi-Step Hospital Registration with Interactive Leaflet Pin Picker
 */

import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';
import { DataService } from '../services/data-service.js';
import { SPECIALTIES, DEFAULT_CITY_CENTER } from '../utils/seed-data.js';
import { el, clear, showToast } from '../utils/dom.js';

mountNavbar('');
mountFooter();

const FACILITIES = ['ICU', '24x7 Emergency', 'Pharmacy', 'Ambulance', 'Blood Bank', 'Diagnostic Lab', 'Operation Theatre', 'NICU', 'Dialysis'];
const TYPES = ['Multi-specialty', 'Private', 'Government', 'Trust / Charitable', 'Clinic', 'Nursing home', 'Veterinary hospital', 'Other'];

const state = {
  step: 1,
  submitted: null,
  data: {
    name: '', type: 'Multi-specialty', licenseNumber: '', issuingAuthority: 'State Health Dept', licenseYear: '2020', certFile: '',
    address: '', city: 'Pune', area: 'Viman Nagar', phone: '+91-20-', email: '',
    lat: DEFAULT_CITY_CENTER.lat, lng: DEFAULT_CITY_CENTER.lng,
    facilities: ['24x7 Emergency', 'Pharmacy'], departments: ['General Medicine', 'Cardiology'],
    openingTime: '08:00', closingTime: '22:00', is24x7: true, imagePreview: '',
    adminName: '', adminEmail: '', adminPhone: '+91 ', adminPassword: '', consent: false
  }
};

function renderStepper() {
  const stepper = document.getElementById('hosp-reg-stepper');
  clear(stepper);
  ['About', 'Location', 'Services', 'Admin'].forEach((lbl, idx) => {
    const n = idx + 1;
    const cls = n < state.step ? 'is-done' : n === state.step ? 'is-active' : '';
    stepper.appendChild(el('div', { className: `stepper__item ${cls}`.trim() }, [
      el('div', { className: 'stepper__dot', text: n < state.step ? '✓' : String(n) }),
      el('div', { className: 'stepper__label', text: lbl })
    ]));
  });
}

function renderStep() {
  renderStepper();
  const body = document.getElementById('hosp-reg-body');
  clear(body);
  const d = state.data;

  if (state.submitted) {
    body.append(
      el('div', { className: 'text-center', style: 'padding:24px 0;' }, [
        el('div', { className: 'empty-state__icon' }, [el('i', { className: 'fa-solid fa-hourglass-half', 'aria-hidden': 'true' })]),
        el('h2', { text: `Registration Submitted — ${state.submitted.name}` }),
        el('div', { className: 'badge badge--warning mb-4', text: 'Status: Pending Verification' }),
        el('p', { className: 'text-muted', text: 'Our platform team will verify your hospital license and certificate. Once approved, your hospital admin portal and public listing go live.' }),
        el('div', { style: 'display:flex;gap:10px;justify-content:center;flex-wrap:wrap;' }, [
          el('a', { href: '../index.html', className: 'btn btn--outline', text: 'Return Home' }),
          el('a', { href: '../admin/dashboard.html', className: 'btn btn--primary', text: 'Open Admin Review Queue' })
        ])
      ])
    );
    return;
  }

  if (state.step === 1) {
    body.append(
      el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Hospital / Clinic Name' }), el('input', { type: 'text', className: 'form-control', value: d.name, placeholder: 'e.g. Arogya Seva Hospital', onInput: (e) => { d.name = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Hospital Type' }), el('select', { className: 'form-control', onChange: (e) => { d.type = e.target.value; } }, TYPES.map((t) => el('option', { value: t, text: t, selected: d.type === t })))])
      ]),
      el('div', { className: 'form-row form-row--3' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Registration / License No.' }), el('input', { type: 'text', className: 'form-control', value: d.licenseNumber, placeholder: 'MH-PUN-2026-101', onInput: (e) => { d.licenseNumber = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Issuing Authority' }), el('input', { type: 'text', className: 'form-control', value: d.issuingAuthority, onInput: (e) => { d.issuingAuthority = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Year' }), el('input', { type: 'text', className: 'form-control', value: d.licenseYear, onInput: (e) => { d.licenseYear = e.target.value; } })])
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { className: 'form-label', text: 'Private Registration Certificate (PDF/JPG/PNG)' }),
        el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png', className: 'form-control', onChange: (e) => { d.certFile = e.target.files?.[0]?.name || ''; } }),
        el('span', { className: 'form-privacy', text: 'Visible only to you and platform verification admins.' })
      ]),
      el('button', {
        type: 'button', className: 'btn btn--primary btn--block', text: 'Next: Contact & Map Location →',
        onClick: () => {
          if (!d.name.trim() || !d.licenseNumber.trim()) return showToast('Please enter hospital name and license number.', 'warning');
          state.step = 2;
          renderStep();
        }
      })
    );
    return;
  }

  if (state.step === 2) {
    const coordDisplay = el('div', { className: 'text-xs text-muted mb-2', text: `Pinned Coordinates: ${d.lat.toFixed(4)}, ${d.lng.toFixed(4)}` });
    const pinMapDiv = el('div', { id: 'hosp-pin-map', className: 'medora-map', style: 'height:280px;margin-bottom:16px;' });
    const gpsBtn = el('button', { type: 'button', className: 'btn btn--secondary btn--sm mb-2', text: 'Use my current location' });

    body.append(
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Street Address' }), el('input', { type: 'text', className: 'form-control', value: d.address, placeholder: 'Plot / Road / Landmark', onInput: (e) => { d.address = e.target.value; } })]),
      el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'City' }), el('input', { type: 'text', className: 'form-control', value: d.city, onInput: (e) => { d.city = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Area / Locality' }), el('input', { type: 'text', className: 'form-control', value: d.area, onInput: (e) => { d.area = e.target.value; } })])
      ]),
      el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Contact Phone' }), el('input', { type: 'tel', className: 'form-control', value: d.phone, onInput: (e) => { d.phone = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Official Email' }), el('input', { type: 'email', className: 'form-control', value: d.email, onInput: (e) => { d.email = e.target.value; } })])
      ]),
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;' }, [
        coordDisplay,
        gpsBtn
      ]),
      pinMapDiv,
      el('div', { style: 'display:flex;gap:10px;' }, [
        el('button', { type: 'button', className: 'btn btn--outline', text: '← Back', onClick: () => { state.step = 1; renderStep(); } }),
        el('button', { type: 'button', className: 'btn btn--primary', style: 'flex:1;', text: 'Next: Services & Timings →', onClick: () => { state.step = 3; renderStep(); } })
      ])
    );

    setTimeout(() => {
      if (typeof L === 'undefined') return;
      const map = L.map('hosp-pin-map').setView([d.lat, d.lng], 13);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap' }).addTo(map);
      const marker = L.marker([d.lat, d.lng], { draggable: true }).addTo(map);
      const updateCoords = (lat, lng) => {
        d.lat = lat;
        d.lng = lng;
        coordDisplay.textContent = `Pinned Coordinates: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      };
      marker.on('dragend', () => { const p = marker.getLatLng(); updateCoords(p.lat, p.lng); });
      map.on('click', (e) => { marker.setLatLng(e.latlng); updateCoords(e.latlng.lat, e.latlng.lng); });
      gpsBtn.addEventListener('click', () => {
        navigator.geolocation?.getCurrentPosition((pos) => {
          const { latitude, longitude } = pos.coords;
          marker.setLatLng([latitude, longitude]);
          map.setView([latitude, longitude], 15);
          updateCoords(latitude, longitude);
        }, () => showToast('Could not read GPS — drag the map pin instead.', 'info'));
      });
    }, 50);
    return;
  }

  if (state.step === 3) {
    const facWrap = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' });
    FACILITIES.forEach((f) => {
      facWrap.appendChild(el('button', {
        type: 'button',
        className: `chip ${d.facilities.includes(f) ? 'is-active' : ''}`.trim(),
        text: f,
        onClick: () => {
          d.facilities = d.facilities.includes(f) ? d.facilities.filter((x) => x !== f) : [...d.facilities, f];
          renderStep();
        }
      }));
    });

    const deptWrap = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' });
    SPECIALTIES.forEach((sp) => {
      deptWrap.appendChild(el('button', {
        type: 'button',
        className: `chip ${d.departments.includes(sp.specialty) ? 'is-active' : ''}`.trim(),
        text: sp.specialty,
        onClick: () => {
          d.departments = d.departments.includes(sp.specialty) ? d.departments.filter((x) => x !== sp.specialty) : [...d.departments, sp.specialty];
          renderStep();
        }
      }));
    });

    const chk24 = el('input', { type: 'checkbox', checked: d.is24x7, onChange: (e) => { d.is24x7 = e.target.checked; renderStep(); } });

    body.append(
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Available Facilities' }), facWrap]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Departments' }), deptWrap]),
      el('label', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:12px;' }, [chk24, el('span', { className: 'form-label mb-0', text: 'Open 24 hours (24x7)' })]),
      !d.is24x7 ? el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Opening time' }), el('input', { type: 'time', className: 'form-control', value: d.openingTime, onChange: (e) => { d.openingTime = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Closing time' }), el('input', { type: 'time', className: 'form-control', value: d.closingTime, onChange: (e) => { d.closingTime = e.target.value; } })])
      ]) : null,
      el('div', { style: 'display:flex;gap:10px;' }, [
        el('button', { type: 'button', className: 'btn btn--outline', text: '← Back', onClick: () => { state.step = 2; renderStep(); } }),
        el('button', { type: 'button', className: 'btn btn--primary', style: 'flex:1;', text: 'Next: Administrator Account →', onClick: () => { state.step = 4; renderStep(); } })
      ])
    );
    return;
  }

  const consentChk = el('input', { type: 'checkbox', checked: d.consent, onChange: (e) => { d.consent = e.target.checked; } });
  body.append(
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Administrator Name' }), el('input', { type: 'text', className: 'form-control', value: d.adminName, placeholder: 'Dr. Sunita Mehra', onInput: (e) => { d.adminName = e.target.value; } })]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Administrator Email' }), el('input', { type: 'email', className: 'form-control', value: d.adminEmail, onInput: (e) => { d.adminEmail = e.target.value; } })])
    ]),
    el('div', { className: 'form-row form-row--2' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Admin Mobile' }), el('input', { type: 'tel', className: 'form-control', value: d.adminPhone, onInput: (e) => { d.adminPhone = e.target.value; } })]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Password' }), el('input', { type: 'password', className: 'form-control', value: d.adminPassword, onInput: (e) => { d.adminPassword = e.target.value; } })])
    ]),
    el('label', { style: 'display:flex;gap:8px;align-items:flex-start;margin-bottom:16px;' }, [
      consentChk,
      el('span', { className: 'text-sm', text: 'I confirm I am authorized to register this hospital and accept MEDORA Terms & Data Privacy Rules.' })
    ]),
    el('div', { style: 'display:flex;gap:10px;' }, [
      el('button', { type: 'button', className: 'btn btn--outline', text: '← Back', onClick: () => { state.step = 3; renderStep(); } }),
      el('button', {
        type: 'button', className: 'btn btn--primary', style: 'flex:1;', text: 'Submit Hospital Registration',
        onClick: async () => {
          if (!d.adminName.trim() || !d.adminEmail.includes('@')) return showToast('Please complete administrator name and email.', 'warning');
          if (!d.consent) return showToast('Please accept the authorization consent.', 'warning');
          state.submitted = await DataService.registerHospital({
            name: d.name,
            type: d.type,
            licenseNumber: d.licenseNumber,
            issuingAuthority: d.issuingAuthority,
            address: d.address || d.area,
            city: d.city,
            area: d.area,
            phone: d.phone,
            email: d.email,
            location: { lat: d.lat, lng: d.lng },
            facilities: d.facilities,
            departments: d.departments,
            openingTime: d.openingTime,
            closingTime: d.closingTime,
            is24x7: d.is24x7,
            adminName: d.adminName,
            adminEmail: d.adminEmail
          });
          showToast('Hospital registration submitted for verification!', 'success');
          renderStep();
        }
      })
    ])
  );
}

renderStep();

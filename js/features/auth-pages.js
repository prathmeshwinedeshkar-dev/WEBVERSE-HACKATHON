/**
 * MEDORA — Task 2.1: Multi-Step Patient & Doctor Registration, Login & Verification
 */

import { mountNavbar } from '../components/navbar.js';
import { mountFooter } from '../components/footer.js';
import {
  loginWithEmail,
  registerAccount,
  requestPasswordReset,
  resendVerificationEmail,
  getDashboardPathForRole,
  subscribeAuth
} from '../services/auth-service.js';
import { DataService } from '../services/data-service.js';
import { SPECIALTIES } from '../utils/seed-data.js';
import { el, clear, showToast, openModal, getUrlParams } from '../utils/dom.js';

mountNavbar('');
mountFooter();

const state = {
  mode: 'login',
  role: 'patient',
  step: 1,
  hospitals: [],
  patientData: {
    name: '', email: '', phone: '+91 ', password: '',
    dob: '', gender: 'Prefer not to say',
    street: '', city: 'Pune', state: 'Maharashtra', pin: '',
    consentTerms: false, consentNotif: true
  },
  doctorData: {
    name: '', email: '', phone: '+91 ', password: '',
    specialization: 'Cardiology', qualifications: 'MBBS, MD', experienceYears: 5,
    consultationFee: 600, hospitalId: 'private', hospitalName: 'Private Clinic',
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], startTime: '09:30', endTime: '17:00', slotMinutes: 20,
    regNumber: '', council: 'Maharashtra Medical Council', regYear: '2018',
    photoPreview: '', certName: '', consentTerms: false
  }
};

function passwordStrength(pw = '') {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { label: 'Weak — use 8+ chars, numbers & uppercase', color: 'var(--danger)' };
  if (score <= 2) return { label: 'Fair — add a symbol for extra safety', color: 'var(--warning)' };
  return { label: 'Strong password', color: 'var(--success)' };
}

function redirectAfterAuth(user) {
  const params = getUrlParams();
  const redirect = params.get('redirect');
  if (redirect) {
    window.location.href = decodeURIComponent(redirect);
    return;
  }
  window.location.href = getDashboardPathForRole(user.role);
}

function renderStepper(labels) {
  const stepper = document.getElementById('register-stepper');
  clear(stepper);
  labels.forEach((lbl, idx) => {
    const num = idx + 1;
    const cls = num < state.step ? 'is-done' : num === state.step ? 'is-active' : '';
    stepper.appendChild(el('div', { className: `stepper__item ${cls}`.trim() }, [
      el('div', { className: 'stepper__dot', text: num < state.step ? '✓' : String(num) }),
      el('div', { className: 'stepper__label', text: lbl })
    ]));
  });
}

function renderPatientRegistration() {
  renderStepper(['Account', 'Personal', 'Address', 'Consent']);
  const body = document.getElementById('register-step-body');
  clear(body);
  const d = state.patientData;

  if (state.step === 1) {
    const pwStrengthEl = el('div', { className: 'text-xs mt-2' });
    const pwInput = el('input', {
      type: 'password', className: 'form-control', value: d.password, placeholder: 'Minimum 8 characters',
      onInput: (e) => {
        d.password = e.target.value;
        const st = passwordStrength(d.password);
        pwStrengthEl.textContent = st.label;
        pwStrengthEl.style.color = st.color;
      }
    });
    const nameIn = el('input', { type: 'text', className: 'form-control', value: d.name, placeholder: 'e.g. Meera Deshmukh', onInput: (e) => { d.name = e.target.value; } });
    const emailIn = el('input', { type: 'email', className: 'form-control', value: d.email, placeholder: 'you@example.com', onInput: (e) => { d.email = e.target.value; } });
    const phoneIn = el('input', { type: 'tel', className: 'form-control', value: d.phone, placeholder: '+91 98230 00000', onInput: (e) => { d.phone = e.target.value; } });

    body.append(
      el('p', { className: 'text-xs text-muted mb-4', text: 'Step 1 of 4 • Takes under a minute' }),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Full name' }), nameIn]),
      el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Email address' }), emailIn]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Mobile number (10 digits)' }), phoneIn])
      ]),
      el('div', { className: 'form-group' }, [
        el('label', { className: 'form-label', text: 'Create a password' }),
        pwInput,
        pwStrengthEl
      ]),
      el('button', {
        type: 'button', className: 'btn btn--primary btn--block', text: 'Next: Personal Details →',
        onClick: () => {
          const digits = d.phone.replace(/\D/g, '');
          if (!d.name.trim()) return showToast('Please enter your full name.', 'warning');
          if (!d.email.includes('@')) return showToast('Please enter a valid email address.', 'warning');
          if (digits.length < 10) return showToast('Please enter a 10-digit mobile number.', 'warning');
          if (d.password.length < 6) return showToast('Please choose a password with at least 6 characters.', 'warning');
          state.step = 2;
          renderPatientRegistration();
        }
      })
    );
    return;
  }

  if (state.step === 2) {
    const todayMax = new Date().toISOString().split('T')[0];
    const dobIn = el('input', { type: 'date', className: 'form-control', max: todayMax, value: d.dob, onChange: (e) => { d.dob = e.target.value; } });
    const genSel = el('select', { className: 'form-control', onChange: (e) => { d.gender = e.target.value; } },
      ['Female', 'Male', 'Other', 'Prefer not to say'].map((g) => el('option', { value: g, text: g, selected: d.gender === g }))
    );

    body.append(
      el('p', { className: 'text-xs text-muted mb-4', text: 'Step 2 of 4 • Helps doctors prepare age-appropriate care' }),
      el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [
          el('label', { className: 'form-label', text: 'Date of birth' }),
          dobIn,
          el('span', { className: 'form-privacy', text: 'Only visible to you and doctors you book with.' })
        ]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Gender' }), genSel])
      ]),
      el('div', { style: 'display:flex;gap:10px;' }, [
        el('button', { type: 'button', className: 'btn btn--outline', text: '← Back', onClick: () => { state.step = 1; renderPatientRegistration(); } }),
        el('button', {
          type: 'button', className: 'btn btn--primary', style: 'flex:1;', text: 'Next: Address →',
          onClick: () => {
            if (!d.dob || d.dob > todayMax) return showToast('Please enter a valid date of birth (not in the future).', 'warning');
            state.step = 3;
            renderPatientRegistration();
          }
        })
      ])
    );
    return;
  }

  if (state.step === 3) {
    body.append(
      el('p', { className: 'text-xs text-muted mb-4', text: 'Step 3 of 4 • Used to find nearby doctors and pharmacies' }),
      el('div', { className: 'form-group' }, [
        el('label', { className: 'form-label', text: 'Street / Locality' }),
        el('input', { type: 'text', className: 'form-control', value: d.street, placeholder: 'e.g. Karve Road, Deccan', onInput: (e) => { d.street = e.target.value; } })
      ]),
      el('div', { className: 'form-row form-row--3' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'City' }), el('input', { type: 'text', className: 'form-control', value: d.city, onInput: (e) => { d.city = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'State' }), el('input', { type: 'text', className: 'form-control', value: d.state, onInput: (e) => { d.state = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'PIN Code' }), el('input', { type: 'text', className: 'form-control', value: d.pin, placeholder: '411004', onInput: (e) => { d.pin = e.target.value; } })])
      ]),
      el('div', { style: 'display:flex;gap:10px;' }, [
        el('button', { type: 'button', className: 'btn btn--outline', text: '← Back', onClick: () => { state.step = 2; renderPatientRegistration(); } }),
        el('button', { type: 'button', className: 'btn btn--primary', style: 'flex:1;', text: 'Next: Consent →', onClick: () => { state.step = 4; renderPatientRegistration(); } })
      ])
    );
    return;
  }

  const termsCheck = el('input', { type: 'checkbox', checked: d.consentTerms, onChange: (e) => { d.consentTerms = e.target.checked; } });
  const notifCheck = el('input', { type: 'checkbox', checked: d.consentNotif, onChange: (e) => { d.consentNotif = e.target.checked; } });

  body.append(
    el('p', { className: 'text-xs text-muted mb-4', text: 'Step 4 of 4 • Review & Confirm' }),
    el('label', { style: 'display:flex;gap:10px;align-items:flex-start;margin-bottom:12px;cursor:pointer;' }, [
      termsCheck,
      el('span', { className: 'text-sm', text: 'I agree to the MEDORA Terms of Service and Privacy Policy. I understand MEDORA protects my private medical data.' })
    ]),
    el('label', { style: 'display:flex;gap:10px;align-items:flex-start;margin-bottom:16px;cursor:pointer;' }, [
      notifCheck,
      el('span', { className: 'text-sm text-muted', text: 'Optional: Send me appointment reminders and urgent community alerts.' })
    ]),
    el('div', { style: 'display:flex;gap:10px;' }, [
      el('button', { type: 'button', className: 'btn btn--outline', text: '← Back', onClick: () => { state.step = 3; renderPatientRegistration(); } }),
      el('button', {
        type: 'button', className: 'btn btn--primary', style: 'flex:1;', text: 'Create My Account',
        onClick: async () => {
          if (!d.consentTerms) return showToast('Please accept the Terms and Privacy Policy to continue.', 'warning');
          try {
            const res = await registerAccount({
              ...d,
              role: state.role === 'animal_owner' ? 'animal_owner' : 'patient'
            });
            showToast('Welcome to MEDORA! Your account is ready.', 'success');
            redirectAfterAuth(res.user);
          } catch (err) {
            showToast(err.message || 'Could not complete registration.', 'error');
          }
        }
      })
    ])
  );
}

function renderDoctorRegistration() {
  renderStepper(['Basic Info', 'Practice', 'Schedule', 'Credentials']);
  const body = document.getElementById('register-step-body');
  clear(body);
  const d = state.doctorData;

  if (state.step === 1) {
    body.append(
      el('p', { className: 'text-xs text-muted mb-4', text: 'Step 1 of 4 • Doctor account details' }),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Full name (without Dr. prefix)' }), el('input', { type: 'text', className: 'form-control', value: d.name, placeholder: 'e.g. Anita Rao', onInput: (e) => { d.name = e.target.value; } })]),
      el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Email' }), el('input', { type: 'email', className: 'form-control', value: d.email, onInput: (e) => { d.email = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Mobile number' }), el('input', { type: 'tel', className: 'form-control', value: d.phone, onInput: (e) => { d.phone = e.target.value; } })])
      ]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Password' }), el('input', { type: 'password', className: 'form-control', value: d.password, onInput: (e) => { d.password = e.target.value; } })]),
      el('button', {
        type: 'button', className: 'btn btn--primary btn--block', text: 'Next: Practice Details →',
        onClick: () => {
          if (!d.name.trim() || !d.email.includes('@') || d.password.length < 6) {
            return showToast('Please complete name, valid email, and password.', 'warning');
          }
          state.step = 2;
          renderDoctorRegistration();
        }
      })
    );
    return;
  }

  if (state.step === 2) {
    const specSel = el('select', { className: 'form-control', onChange: (e) => { d.specialization = e.target.value; } },
      SPECIALTIES.map((s) => el('option', { value: s.specialty, text: s.name, selected: d.specialization === s.specialty }))
    );
    const hospSel = el('select', {
      className: 'form-control',
      onChange: (e) => {
        d.hospitalId = e.target.value;
        const found = state.hospitals.find((h) => h.id === d.hospitalId);
        d.hospitalName = found ? found.name : 'Private Clinic';
      }
    }, [
      el('option', { value: 'private', text: 'Private Clinic' }),
      ...state.hospitals.map((h) => el('option', { value: h.id, text: h.name, selected: d.hospitalId === h.id }))
    ]);

    body.append(
      el('p', { className: 'text-xs text-muted mb-4', text: 'Step 2 of 4 • Specialization & consultation fee' }),
      el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Specialization' }), specSel]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Hospital affiliation' }), hospSel])
      ]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Qualifications (comma-separated)' }), el('input', { type: 'text', className: 'form-control', value: d.qualifications, onInput: (e) => { d.qualifications = e.target.value; } })]),
      el('div', { className: 'form-row form-row--2' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Experience (years)' }), el('input', { type: 'number', min: '0', className: 'form-control', value: d.experienceYears, onInput: (e) => { d.experienceYears = Number(e.target.value); } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Consultation Fee (INR)' }), el('input', { type: 'number', min: '0', className: 'form-control', value: d.consultationFee, onInput: (e) => { d.consultationFee = Number(e.target.value); } })])
      ]),
      el('div', { style: 'display:flex;gap:10px;' }, [
        el('button', { type: 'button', className: 'btn btn--outline', text: '← Back', onClick: () => { state.step = 1; renderDoctorRegistration(); } }),
        el('button', { type: 'button', className: 'btn btn--primary', style: 'flex:1;', text: 'Next: Weekly Schedule →', onClick: () => { state.step = 3; renderDoctorRegistration(); } })
      ])
    );
    return;
  }

  if (state.step === 3) {
    const dayWrap = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' });
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((day) => {
      const btn = el('button', {
        type: 'button',
        className: `chip ${d.days.includes(day) ? 'is-active' : ''}`.trim(),
        text: day,
        onClick: () => {
          d.days = d.days.includes(day) ? d.days.filter((x) => x !== day) : [...d.days, day];
          renderDoctorRegistration();
        }
      });
      dayWrap.appendChild(btn);
    });

    const slotSel = el('select', { className: 'form-control', onChange: (e) => { d.slotMinutes = Number(e.target.value); } },
      [15, 20, 30].map((m) => el('option', { value: m, text: `${m} minutes`, selected: d.slotMinutes === m }))
    );

    body.append(
      el('p', { className: 'text-xs text-muted mb-4', text: 'Step 3 of 4 • Weekly consultation schedule builder' }),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Available days' }), dayWrap]),
      el('div', { className: 'form-row form-row--3' }, [
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Start time' }), el('input', { type: 'time', className: 'form-control', value: d.startTime, onChange: (e) => { d.startTime = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'End time' }), el('input', { type: 'time', className: 'form-control', value: d.endTime, onChange: (e) => { d.endTime = e.target.value; } })]),
        el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Slot length' }), slotSel])
      ]),
      el('div', { style: 'display:flex;gap:10px;' }, [
        el('button', { type: 'button', className: 'btn btn--outline', text: '← Back', onClick: () => { state.step = 2; renderDoctorRegistration(); } }),
        el('button', { type: 'button', className: 'btn btn--primary', style: 'flex:1;', text: 'Next: Verification Credentials →', onClick: () => { state.step = 4; renderDoctorRegistration(); } })
      ])
    );
    return;
  }

  const certInput = el('input', {
    type: 'file', accept: '.pdf,.jpg,.jpeg,.png', className: 'form-control',
    onChange: (e) => { d.certName = e.target.files?.[0]?.name || ''; }
  });
  const consentBox = el('input', { type: 'checkbox', checked: d.consentTerms, onChange: (e) => { d.consentTerms = e.target.checked; } });

  body.append(
    el('p', { className: 'text-xs text-muted mb-4', text: 'Step 4 of 4 • Verification keeps MEDORA safe and trustworthy' }),
    el('div', { className: 'form-row form-row--3' }, [
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Medical Council Reg. No.' }), el('input', { type: 'text', className: 'form-control', value: d.regNumber, placeholder: 'MMC-2020-12345', onInput: (e) => { d.regNumber = e.target.value; } })]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Issuing Council' }), el('input', { type: 'text', className: 'form-control', value: d.council, onInput: (e) => { d.council = e.target.value; } })]),
      el('div', { className: 'form-group' }, [el('label', { className: 'form-label', text: 'Registration Year' }), el('input', { type: 'text', className: 'form-control', value: d.regYear, onInput: (e) => { d.regYear = e.target.value; } })])
    ]),
    el('div', { className: 'form-group' }, [
      el('label', { className: 'form-label', text: 'Upload registration certificate (PDF/JPG/PNG)' }),
      certInput,
      el('span', { className: 'form-privacy', text: 'Private: Visible only to you and authorized MEDORA verification admins.' })
    ]),
    el('label', { style: 'display:flex;gap:10px;align-items:flex-start;margin-bottom:16px;cursor:pointer;' }, [
      consentBox,
      el('span', { className: 'text-sm', text: 'I confirm these medical credentials are genuine and accept the MEDORA Terms & Privacy Policy.' })
    ]),
    el('div', { style: 'display:flex;gap:10px;' }, [
      el('button', { type: 'button', className: 'btn btn--outline', text: '← Back', onClick: () => { state.step = 3; renderDoctorRegistration(); } }),
      el('button', {
        type: 'button', className: 'btn btn--primary', style: 'flex:1;', text: 'Submit for Verification',
        onClick: async () => {
          if (!d.regNumber.trim()) return showToast('Please enter your Medical Council Registration Number.', 'warning');
          if (!d.consentTerms) return showToast('Please confirm your credentials and accept terms.', 'warning');
          const formattedName = d.name.startsWith('Dr.') ? d.name : `Dr. ${d.name}`;
          await registerAccount({
            name: formattedName,
            email: d.email,
            phone: d.phone,
            password: d.password,
            role: 'doctor',
            specialization: d.specialization,
            qualifications: d.qualifications.split(',').map((s) => s.trim()).filter(Boolean),
            experienceYears: d.experienceYears,
            consultationFee: d.consultationFee,
            hospitalId: d.hospitalId,
            hospitalName: d.hospitalName,
            regNumber: d.regNumber,
            council: d.council
          });
          document.getElementById('register-stepper').classList.add('hidden');
          document.getElementById('register-step-body').classList.add('hidden');
          const box = document.getElementById('register-pending-box');
          box.classList.remove('hidden');
          clear(box);
          box.append(
            el('div', { className: 'empty-state__icon' }, [el('i', { className: 'fa-solid fa-hourglass-half', 'aria-hidden': 'true' })]),
            el('h2', { text: `Thank you, ${formattedName}.` }),
            el('p', { className: 'text-muted', text: 'Your profile is being reviewed by our verification team. This usually takes 1–2 working days. Only verified doctors appear publicly on MEDORA.' }),
            el('a', { href: '../doctor/dashboard.html', className: 'btn btn--primary', text: 'Go to Doctor Dashboard' })
          );
        }
      })
    ])
  );
}

function syncModeAndRoleUI() {
  const loginForm = document.getElementById('login-form');
  const regWrap = document.getElementById('register-container');
  const banner = document.getElementById('auth-status-banner');
  clear(banner);
  banner.classList.add('hidden');

  if (state.role === 'other') {
    banner.classList.remove('hidden');
    banner.appendChild(el('div', { className: 'banner banner--info' }, [
      el('div', { className: 'banner__content' }, [
        el('i', { className: 'fa-solid fa-building-shield banner__icon', 'aria-hidden': 'true' }),
        el('div', {}, [
          el('strong', { text: 'Hospital, Staff & Provider Access' }),
          el('p', { className: 'mb-0 text-sm', text: 'Hospital administrators can register a new hospital or sign in below. Staff members sign in using credentials issued by their hospital.' })
        ])
      ]),
      el('a', { href: '../hospital/register.html', className: 'btn btn--secondary btn--sm', text: 'Register Hospital' })
    ]));
  }

  if (state.mode === 'login') {
    loginForm.classList.remove('hidden');
    regWrap.classList.add('hidden');
  } else {
    loginForm.classList.add('hidden');
    regWrap.classList.remove('hidden');
    state.step = 1;
    if (state.role === 'doctor') renderDoctorRegistration();
    else renderPatientRegistration();
  }
}

function bindEvents() {
  document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-auth-mode]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.mode = btn.dataset.authMode;
      syncModeAndRoleUI();
    });
  });

  document.querySelectorAll('[data-auth-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-auth-role]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.role = btn.dataset.authRole;
      syncModeAndRoleUI();
    });
  });

  document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.togglePw);
      if (target) target.type = target.type === 'password' ? 'text' : 'password';
    });
  });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const pw = document.getElementById('login-password').value;
    try {
      const user = await loginWithEmail(email, pw);
      showToast('Signed in successfully!', 'success');
      redirectAfterAuth(user);
    } catch (err) {
      showToast(err.message || 'Sign in failed. Please check your email and password.', 'error');
    }
  });

  document.getElementById('btn-forgot-pw').addEventListener('click', () => {
    const emailIn = el('input', { type: 'email', className: 'form-control', placeholder: 'Enter your registered email' });
    const sendBtn = el('button', { type: 'button', className: 'btn btn--primary', text: 'Send Reset Link' });
    const { close } = openModal({
      title: 'Reset Password',
      body: el('div', {}, [
        el('p', { className: 'text-sm text-muted', text: 'Enter your email address. If an account exists, we will send password reset instructions.' }),
        emailIn
      ]),
      footer: [sendBtn]
    });
    sendBtn.addEventListener('click', async () => {
      if (!emailIn.value.includes('@')) return showToast('Please enter a valid email address.', 'warning');
      await requestPasswordReset(emailIn.value);
      close();
      showToast('If an account exists for that email, a reset link has been sent.', 'success');
    });
  });

  // Verification screen cooldown
  const resendBtn = document.getElementById('btn-resend-verify');
  const cooldownMsg = document.getElementById('resend-cooldown-msg');
  resendBtn.addEventListener('click', async () => {
    await resendVerificationEmail();
    let secs = 60;
    resendBtn.disabled = true;
    showToast('Verification email sent.', 'success');
    const timer = setInterval(() => {
      secs--;
      cooldownMsg.textContent = secs > 0 ? `You can resend again in ${secs}s.` : '';
      if (secs <= 0) {
        clearInterval(timer);
        resendBtn.disabled = false;
      }
    }, 1000);
  });

  document.getElementById('btn-check-verified').addEventListener('click', () => window.location.reload());
}

async function init() {
  const hospRes = await DataService.getApprovedHospitals();
  state.hospitals = hospRes.items;
  bindEvents();

  if (getUrlParams().get('verify') === '1') {
    document.getElementById('auth-main-card').classList.add('hidden');
    document.getElementById('verify-email-card').classList.remove('hidden');
  }

  subscribeAuth((user) => {
    if (user && getUrlParams().get('verify') !== '1' && getUrlParams().get('redirect')) {
      redirectAfterAuth(user);
    }
  });
}

init();

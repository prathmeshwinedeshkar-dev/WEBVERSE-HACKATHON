# MEDORA — Healthcare Without Boundaries

A humanized, security-first citizen healthcare platform built for **WEBVERSE 2026** across four core modules + the **Surprise Feature Add-On**:

1. **Task 1 — Homepage & Healthcare Discovery** (`index.html`): Time-aware hero, 4-part search with condition-to-specialty mapping, 8 service cards, 12 specialties, verified real Pune doctors, nearby hospitals & medical stores with live Open/Closed status, Haversine distance, and an interactive Leaflet + OpenStreetMap geomap.
2. **Task 2 — Patient & Doctor Management** (`auth/login.html`, `doctor.html`, `patient/dashboard.html`, `doctor/dashboard.html`): Multi-step patient & doctor registration, email verification gate, admin-verified public doctor profiles, Cloud Function transaction-safe slot booking, participant-only consultation chat, private medical records, and health insurance with masked policy numbers and expiry badges.
3. **Task 3 — Emergency & Community Assistance** (`emergency/index.html`): Persistent `Call 112` banner and all five safety disclaimers, unified urgent feed sorted by priority, exact/compatible blood donor matching with consented contact reveal, medicine catalog & prescription-guarded store requests, ambulance finder, first-accept-wins volunteer claiming, coarse privacy-safe map clusters, 7-status timeline tracker, and opt-in FCM alert preferences.
4. **Task 4 — Hospital, Staff, Veterinary & Platform Administration** (`hospital/register.html`, `hospital/dashboard.html`, `staff/dashboard.html`, `veterinary/index.html`, `admin/dashboard.html`): Multi-step hospital onboarding with Leaflet pin picker, strict Hospital A vs Hospital B isolation, doctor-to-staff task assignment, phone-first staff task screen, isolated Veterinary Care portal (9 animal categories), Chart.js admin analytics, and append-only audit logs.
5. **Surprise Feature Add-On — Unexpected Doctor Unavailability & Wakanda Medical Response System**:
   - **Doctor Unavailability & Rescheduling** (`js/services/unavailability.js`, `js/services/reschedule.js`, `js/components/unavailable-modal.js`, `js/components/reschedule-picker.js`, `js/components/disruption-card.js`): Providers (doctor, hospital admin, authorized receptionist, platform admin) mark a doctor unavailable with a live affected-booking preview; Cloud Functions block slots, transition active bookings to `needs_rescheduling` (*"Doctor unavailable, action needed"*), and notify patients in-app. Patients pick a fairly-ranked alternative doctor/slot, reschedule with the same doctor, join a priority waitlist, or cancel with no penalty. Transactional rescheduling closes the old booking as `rescheduled` (`rescheduledTo` / `rescheduledFrom`) so only one active booking ever exists. **"Doctor available again"** restores unresolved bookings without reversing already-rescheduled or cancelled ones.
   - **Wakanda Medical Response System (Command Centre)** (`admin/command-centre.html`, `js/services/command-centre.js`, `js/components/attention-queue.js`): Real-time operational view showing available vs unavailable professionals, disrupted appointments, pending medical assistance requests, available volunteers, deterministic **System Status** (`Stable` / `Strained` / `Critical`), and a rule-driven **Administrative Attention Queue** with *"Why is this flagged?"* explanations and one-click actions. Hospital admins see a view scoped strictly to their own `hospitalId`.

---

## Real Pune Healthcare Directory Included
- **Hospitals:** Sahyadri Super Speciality Hospital (Deccan Gymkhana), Ruby Hall Clinic (Sassoon Road), Deenanath Mangeshkar Hospital & Research Center (Erandwane), Jehangir Hospital (Sassoon Road) — with verified addresses and contact numbers.
- **Doctors:** Real specialists affiliated with those Pune hospitals across Cardiology, Pediatrics, Dermatology, Orthopedics, General Medicine, Gynecology, ENT, and Neurology (`Dr. Anup Bende` as sole Neurologist for demonstrating *"Specialty uncovered"*).
- **Medical Stores & Veterinary Care:** Wellness Forever Pharmacy (FC Road), Greenline Pharmacy (Nal Stop), Dev Medical (Deccan), Blue Cross Society of Pune, District Veterinary Polyclinic (Aundh), Dr. Gorhe's Pet Clinic (Kothrud), and Aura Vets (Koregaon Park).

---

## Deploying to GitHub & Vercel (Deployment Ready)

### 1. Publish to GitHub
```bash
git add .
git commit -m "Deploy MEDORA platform with real Pune data and Wakanda Command Centre"
git push origin main
```

### 2. Deploy to Vercel
This repository includes [vercel.json](vercel.json) configured for zero-build static hosting with security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) and `cleanUrls: false` so every relative route works identically.
1. Go to **https://vercel.com/new** and import your GitHub repository (`WEBVERSE-HACKATHON`).
2. Leave **Framework Preset** as `Other` and **Build Command** empty (static ES modules require no bundler).
3. Set **Output Directory** to `.` (or leave default).
4. Click **Deploy**.

### 3. Connect Your Live Firebase Project
1. Enable **Authentication** (Email/Password), **Cloud Firestore**, **Firebase Storage**, **Cloud Functions**, and **Cloud Messaging** in Firebase Console.
2. Paste your Firebase Web Config and Web Push VAPID key into:
   - `js/firebase/firebase-config.js`
   - `firebase-messaging-sw.js`
3. Deploy Firestore rules, indexes, Storage rules, and Cloud Functions:
   ```bash
   cd functions && npm install && cd ..
   firebase deploy --only firestore:rules,firestore:indexes,storage,functions
   ```
4. Sign in as `admin` (via custom claims `{ role: 'admin', status: 'active', isVerified: true }`) and click **Seed / Backfill Demo Data** in `admin/dashboard.html`.

---

## Simulation Mode & Real-Time Synchronization
- **Real-time sync:** Live Firestore mode uses `onSnapshot` listeners; Demo Preview Mode uses `BroadcastChannel` + `localStorage` events so changes in one browser tab (e.g. marking a doctor unavailable or rescheduling) update the Command Centre, Doctor Dashboard, Hospital Dashboard, and Patient Dashboard immediately without a page reload.
- **Simulation Mode (`admin/command-centre.html`):** Visible to admins/providers. Click **"Simulate: Dr. Milind Gadkari unavailable today"** or **"Simulate: Dr. Bende (Neurology uncovered)"** — both invoke the real `UnavailabilityService.markDoctorUnavailable` path. Click **"Reset demo scenario"** anytime to restore the baseline dataset.

---

## Security Rules & Test Scenarios
- **Deny-by-Default Rules:** Both `firebase/firestore.rules` and `firebase/storage.rules` deny all reads/writes by default.
- **Additional Surprise Rules:** Clients cannot write `doctors/{id}/unavailability`, `notifications`, `waitlist`, `appointments`, or `slots` directly, blocking client manipulation of `needs_rescheduling`, `rescheduled`, `blocked`, or `needsAttention`.
- **Verified Scenarios:**
  1. Patient A reading Patient B records (`patients/patientB/records/*`) -> **Denied**.
  2. Patient A rescheduling Patient B's appointment -> **Denied**.
  3. Client writing `status: "rescheduled"` directly on `appointments` -> **Denied**.
  4. Hospital B admin marking a Hospital A doctor unavailable or reading Hospital A `/staff` / `/tasks` -> **Denied**.
  5. Two patients taking the same alternative slot concurrently -> **Only one succeeds** (`rescheduleAppointment` transaction).
  6. Rescheduled booking leaving old booking active -> **Impossible** (old record closed as `rescheduled` with `rescheduledTo` in the same transaction).

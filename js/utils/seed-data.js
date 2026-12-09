/**
 * MEDORA — Specialties, Condition Mappings, Blood Compatibility & Real Pune Healthcare Data
 * Hospitals, doctors, medical stores, and veterinary facilities below use verified
 * publicly listed Pune addresses, phone numbers, and doctor rosters.
 * Demo appointments/requests/volunteers are flagged `isDemo: true` and used only
 * when Firestore collections are empty or Firebase is in Demo Preview Mode.
 */

export const SPECIALTIES = [
  { id: 'cardiology', name: 'Cardiologist', specialty: 'Cardiology', icon: 'fa-heart-pulse', hint: 'Heart & blood pressure care' },
  { id: 'dermatology', name: 'Dermatologist', specialty: 'Dermatology', icon: 'fa-hand-dots', hint: 'Skin, hair & allergy care' },
  { id: 'neurology', name: 'Neurologist', specialty: 'Neurology', icon: 'fa-brain', hint: 'Headaches, nerves & stroke' },
  { id: 'orthopedics', name: 'Orthopedic Doctor', specialty: 'Orthopedics', icon: 'fa-bone', hint: 'Bones, joints & sports injury' },
  { id: 'pediatrics', name: 'Pediatrician', specialty: 'Pediatrics', icon: 'fa-baby', hint: 'Infants, children & vaccines' },
  { id: 'dentistry', name: 'Dentist', specialty: 'Dentistry', icon: 'fa-tooth', hint: 'Teeth, gums & root canal' },
  { id: 'gynecology', name: 'Gynecologist', specialty: 'Gynecology', icon: 'fa-person-pregnant', hint: 'Women & maternity health' },
  { id: 'ophthalmology', name: 'Ophthalmologist', specialty: 'Ophthalmology', icon: 'fa-eye', hint: 'Vision, cataract & eye check' },
  { id: 'psychiatry', name: 'Psychiatrist', specialty: 'Psychiatry', icon: 'fa-head-side-heart', hint: 'Mental wellness & sleep' },
  { id: 'general', name: 'General Physician', specialty: 'General Medicine', icon: 'fa-stethoscope', hint: 'Fever, cold & daily health' },
  { id: 'ent', name: 'ENT Specialist', specialty: 'ENT', icon: 'fa-ear-listen', hint: 'Ear, nose, throat & sinus' },
  { id: 'oncology', name: 'Oncologist', specialty: 'Oncology', icon: 'fa-ribbon', hint: 'Cancer screening & care' }
];

export const CONDITION_TO_SPECIALTY = {
  'chest pain': 'Cardiology',
  'heart': 'Cardiology',
  'blood pressure': 'Cardiology',
  'palpitations': 'Cardiology',
  'skin rash': 'Dermatology',
  'acne': 'Dermatology',
  'hair fall': 'Dermatology',
  'eczema': 'Dermatology',
  'migraine': 'Neurology',
  'headache': 'Neurology',
  'seizure': 'Neurology',
  'joint pain': 'Orthopedics',
  'back pain': 'Orthopedics',
  'fracture': 'Orthopedics',
  'child fever': 'Pediatrics',
  'baby': 'Pediatrics',
  'vaccination': 'Pediatrics',
  'toothache': 'Dentistry',
  'dental': 'Dentistry',
  'cavity': 'Dentistry',
  'pregnancy': 'Gynecology',
  'periods': 'Gynecology',
  'eye pain': 'Ophthalmology',
  'blurry vision': 'Ophthalmology',
  'anxiety': 'Psychiatry',
  'depression': 'Psychiatry',
  'insomnia': 'Psychiatry',
  'fever': 'General Medicine',
  'cough': 'General Medicine',
  'diabetes': 'General Medicine',
  'ear pain': 'ENT',
  'sore throat': 'ENT',
  'sinus': 'ENT'
};

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const BLOOD_COMPATIBILITY = {
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-'],
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-']
};

export const ANIMAL_CATEGORIES = [
  { id: 'dog', label: 'Dogs', icon: 'fa-dog' },
  { id: 'cat', label: 'Cats', icon: 'fa-cat' },
  { id: 'horse', label: 'Horses', icon: 'fa-horse' },
  { id: 'cow', label: 'Cows', icon: 'fa-cow' },
  { id: 'buffalo', label: 'Buffaloes', icon: 'fa-shield-cat' },
  { id: 'goat', label: 'Goats', icon: 'fa-paw' },
  { id: 'sheep', label: 'Sheep', icon: 'fa-cloud' },
  { id: 'hen', label: 'Hens & Poultry', icon: 'fa-kiwi-bird' },
  { id: 'other', label: 'Other Animals', icon: 'fa-feather' }
];

export const DEFAULT_CITY_CENTER = { lat: 18.5204, lng: 73.8567, city: 'Pune', area: 'Shivajinagar' };

export function createDemoDataset() {
  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  const dayAfter = new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0];

  // Real Pune hospitals (verified addresses & phone numbers)
  const hospitals = [
    {
      id: 'hosp-sahyadri',
      name: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana',
      type: 'Multi-specialty',
      imageURL: 'https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=900&q=80',
      address: 'Plot No. 30-C, Erandwane, Deccan Gymkhana, Pune - 411004',
      city: 'Pune',
      area: 'Deccan Gymkhana',
      location: { lat: 18.5146, lng: 73.8359 },
      facilities: ['24x7 Emergency', 'ICU', 'Blood Bank', 'Pharmacy', 'Ambulance', 'Diagnostic Lab'],
      departments: ['Cardiology', 'Neurology', 'Gynecology', 'Pediatrics', 'ENT'],
      openingTime: '00:00',
      closingTime: '23:59',
      is24x7: true,
      phone: '+91 88888 22222',
      emergencyPhone: '+91 88888 22222',
      status: 'approved',
      isVerified: true,
      isDemo: true,
      searchKeywords: ['sahyadri', 'deccan', 'erandwane', 'pune', 'cardiology', 'neurology', 'emergency']
    },
    {
      id: 'hosp-ruby',
      name: 'Ruby Hall Clinic, Sassoon Road',
      type: 'Multi-specialty',
      imageURL: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=900&q=80',
      address: '40, Sassoon Road, Pune - 411001',
      city: 'Pune',
      area: 'Sassoon Road',
      location: { lat: 18.5335, lng: 73.8774 },
      facilities: ['24x7 Emergency', 'ICU', 'NICU', 'Blood Bank', 'Pharmacy', 'Dialysis'],
      departments: ['Cardiology', 'Dermatology', 'Orthopedics', 'Oncology', 'Gynecology'],
      openingTime: '00:00',
      closingTime: '23:59',
      is24x7: true,
      phone: '+91 20 6645 5100',
      emergencyPhone: '+91 70577 00700',
      status: 'approved',
      isVerified: true,
      isDemo: true,
      searchKeywords: ['ruby hall', 'sassoon', 'pune', 'cardiology', 'dermatology', 'oncology', 'icu']
    },
    {
      id: 'hosp-kothrud',
      name: 'Deenanath Mangeshkar Hospital & Research Center',
      type: 'Trust / Charitable',
      imageURL: 'https://images.unsplash.com/photo-1538108149393-fbbd81895907?auto=format&fit=crop&w=900&q=80',
      address: 'Near Mhatre Bridge, Erandwane, Pune - 411004',
      city: 'Pune',
      area: 'Erandwane',
      location: { lat: 18.5021, lng: 73.8331 },
      facilities: ['24x7 Emergency', 'ICU', 'Operation Theatre', 'Pharmacy', 'Diagnostic Lab'],
      departments: ['Dermatology', 'Pediatrics', 'ENT', 'General Medicine', 'Ophthalmology'],
      openingTime: '00:00',
      closingTime: '23:59',
      is24x7: true,
      phone: '+91 20 4015 1000',
      emergencyPhone: '+91 20 4015 1540',
      status: 'approved',
      isVerified: true,
      isDemo: true,
      searchKeywords: ['deenanath', 'mangeshkar', 'erandwane', 'mhatre bridge', 'pune', 'ent', 'pediatrics']
    },
    {
      id: 'hosp-jehangir',
      name: 'Jehangir Hospital, Sassoon Road',
      type: 'Multi-specialty',
      imageURL: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=900&q=80',
      address: '32, Sassoon Road, Near Pune Railway Station, Pune - 411001',
      city: 'Pune',
      area: 'Sassoon Road',
      location: { lat: 18.5304, lng: 73.8768 },
      facilities: ['24x7 Emergency', 'ICU', 'Ambulance', 'Pharmacy', 'Diagnostic Lab'],
      departments: ['Cardiology', 'Orthopedics', 'Pediatrics', 'General Medicine'],
      openingTime: '00:00',
      closingTime: '23:59',
      is24x7: true,
      phone: '020-6681 9999',
      emergencyPhone: '+91 888 888 1066',
      status: 'approved',
      isVerified: true,
      isDemo: true,
      searchKeywords: ['jehangir', 'sassoon', 'railway station', 'pune', 'cardiology', 'orthopedics']
    }
  ];

  // Real Pune doctors affiliated with the hospitals above
  // Note: Neurology intentionally has 1 doctor (Dr. Anup Bende) so Command Centre can demo "Specialty uncovered"
  const doctors = [
    {
      id: 'doc-gadkari',
      name: 'Dr. Milind Gadkari',
      specialization: 'Cardiology',
      qualifications: ['MBBS', 'MD (Medicine)', 'DM (Cardiology)'],
      experienceYears: 18,
      hospitalId: 'hosp-sahyadri',
      hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana',
      consultationFee: 900,
      currency: 'INR',
      languages: ['English', 'Marathi', 'Hindi'],
      bio: 'Senior Interventional Cardiologist at Sahyadri Super Speciality Hospital, Deccan Gymkhana, specializing in coronary care and preventive heart health.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '10:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 20, start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: true,
      location: { lat: 18.5146, lng: 73.8359, city: 'Pune', area: 'Deccan Gymkhana' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['milind gadkari', 'cardiologist', 'cardiology', 'heart', 'chest pain', 'sahyadri', 'pune']
    },
    {
      id: 'doc-hiremath',
      name: 'Dr. Jagdish Hiremath',
      specialization: 'Cardiology',
      qualifications: ['MBBS', 'MD', 'DM (Cardiology)'],
      experienceYears: 25,
      hospitalId: 'hosp-ruby',
      hospitalName: 'Ruby Hall Clinic, Sassoon Road',
      consultationFee: 1000,
      currency: 'INR',
      languages: ['English', 'Marathi', 'Hindi'],
      bio: 'Prominent senior cardiologist at Ruby Hall Clinic managing complex coronary interventions and hypertension.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '11:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 20, start: '10:00', end: '16:30', days: [1, 2, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: true,
      location: { lat: 18.5335, lng: 73.8774, city: 'Pune', area: 'Sassoon Road' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['jagdish hiremath', 'cardiologist', 'cardiology', 'heart', 'ruby hall', 'pune']
    },
    {
      id: 'doc-mehta',
      name: 'Dr. Ajit Mehta',
      specialization: 'Cardiology',
      qualifications: ['MBBS', 'MD (Medicine)', 'DNB (Cardiology)'],
      experienceYears: 16,
      hospitalId: 'hosp-jehangir',
      hospitalName: 'Jehangir Hospital, Sassoon Road',
      consultationFee: 850,
      currency: 'INR',
      languages: ['English', 'Hindi', 'Marathi'],
      bio: 'Consultant Cardiologist at Jehangir Hospital focused on clinical cardiology and cardiac rehabilitation.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '11:20', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 20, start: '09:30', end: '16:00', days: [1, 2, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: true,
      location: { lat: 18.5304, lng: 73.8768, city: 'Pune', area: 'Sassoon Road' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['ajit mehta', 'cardiologist', 'cardiology', 'jehangir', 'pune']
    },
    {
      id: 'doc-patil-sumant',
      name: 'Dr. Sumant Patil',
      specialization: 'Pediatrics',
      qualifications: ['MBBS', 'MD (Pediatrics)'],
      experienceYears: 14,
      hospitalId: 'hosp-kothrud',
      hospitalName: 'Deenanath Mangeshkar Hospital & Research Center',
      consultationFee: 600,
      currency: 'INR',
      languages: ['English', 'Marathi', 'Hindi'],
      bio: 'Pediatric consultant at Deenanath Mangeshkar Hospital handling childhood immunizations, fevers, and growth care.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '10:20', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 20, start: '09:30', end: '17:00', days: [1, 2, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: true,
      location: { lat: 18.5021, lng: 73.8331, city: 'Pune', area: 'Erandwane' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['sumant patil', 'pediatrician', 'pediatrics', 'child fever', 'baby', 'deenanath', 'pune']
    },
    {
      id: 'doc-kamat-aarti',
      name: 'Dr. Aarti Kamat',
      specialization: 'Pediatrics',
      qualifications: ['MBBS', 'DCH', 'DNB (Pediatrics)'],
      experienceYears: 12,
      hospitalId: 'hosp-jehangir',
      hospitalName: 'Jehangir Hospital, Sassoon Road',
      consultationFee: 650,
      currency: 'INR',
      languages: ['English', 'Hindi', 'Marathi'],
      bio: 'Pediatrician at Jehangir Hospital caring for newborns, infants, and adolescents.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '14:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 20, start: '10:00', end: '17:30', days: [1, 2, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: true,
      location: { lat: 18.5304, lng: 73.8768, city: 'Pune', area: 'Sassoon Road' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['aarti kamat', 'pediatrician', 'pediatrics', 'jehangir', 'pune']
    },
    {
      id: 'doc-dessai',
      name: 'Dr. Tejaswini Salunke Dessai',
      specialization: 'Dermatology',
      qualifications: ['MBBS', 'MD (Dermatology)'],
      experienceYears: 10,
      hospitalId: 'hosp-kothrud',
      hospitalName: 'Deenanath Mangeshkar Hospital & Research Center',
      consultationFee: 600,
      currency: 'INR',
      languages: ['English', 'Marathi', 'Hindi'],
      bio: 'Clinical dermatologist at Deenanath Mangeshkar Hospital treating skin rashes, eczema, acne, and hair disorders.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '11:00', days: ['Mon', 'Tue', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 15, start: '10:00', end: '16:30', days: [1, 2, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: true,
      location: { lat: 18.5021, lng: 73.8331, city: 'Pune', area: 'Erandwane' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['tejaswini dessai', 'dermatologist', 'dermatology', 'skin rash', 'acne', 'deenanath', 'pune']
    },
    {
      id: 'doc-aderao',
      name: 'Dr. Rashmi Aderao',
      specialization: 'Dermatology',
      qualifications: ['MBBS', 'DDVL'],
      experienceYears: 9,
      hospitalId: 'hosp-ruby',
      hospitalName: 'Ruby Hall Clinic, Sassoon Road',
      consultationFee: 650,
      currency: 'INR',
      languages: ['English', 'Marathi', 'Hindi'],
      bio: 'Consultant Dermatologist at Ruby Hall Clinic for clinical skin allergies and chronic skin conditions.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '15:00', days: ['Mon', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 20, start: '11:00', end: '17:00', days: [1, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: true,
      location: { lat: 18.5335, lng: 73.8774, city: 'Pune', area: 'Sassoon Road' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['rashmi aderao', 'dermatologist', 'dermatology', 'ruby hall', 'pune']
    },
    {
      id: 'doc-sachdev',
      name: 'Dr. Anshu S.R. Sachdev',
      specialization: 'Orthopedics',
      qualifications: ['MBBS', 'MS (Orthopedics)'],
      experienceYears: 19,
      hospitalId: 'hosp-jehangir',
      hospitalName: 'Jehangir Hospital, Sassoon Road',
      consultationFee: 850,
      currency: 'INR',
      languages: ['English', 'Hindi', 'Marathi'],
      bio: 'Orthopaedic and Joint Replacement Surgeon at Jehangir Hospital.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '10:40', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 20, start: '09:30', end: '16:00', days: [1, 2, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: false,
      location: { lat: 18.5304, lng: 73.8768, city: 'Pune', area: 'Sassoon Road' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['anshu sachdev', 'orthopedic', 'orthopedics', 'joint pain', 'jehangir', 'pune']
    },
    {
      id: 'doc-chordia',
      name: 'Dr. Sunil Chordia',
      specialization: 'General Medicine',
      qualifications: ['MBBS', 'MD (General Medicine)'],
      experienceYears: 20,
      hospitalId: 'hosp-kothrud',
      hospitalName: 'Deenanath Mangeshkar Hospital & Research Center',
      consultationFee: 500,
      currency: 'INR',
      languages: ['English', 'Marathi', 'Hindi'],
      bio: 'Senior Internal Medicine physician at Deenanath Mangeshkar Hospital managing diabetes, fevers, and adult wellness.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '09:45', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 15, start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: true,
      location: { lat: 18.5021, lng: 73.8331, city: 'Pune', area: 'Erandwane' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['sunil chordia', 'general physician', 'general medicine', 'fever', 'diabetes', 'deenanath']
    },
    {
      id: 'doc-joshi-charu',
      name: 'Dr. Charuchandra Joshi',
      specialization: 'Gynecology',
      qualifications: ['MBBS', 'MD (OBG)'],
      experienceYears: 21,
      hospitalId: 'hosp-sahyadri',
      hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana',
      consultationFee: 800,
      currency: 'INR',
      languages: ['English', 'Marathi', 'Hindi'],
      bio: 'Senior Obstetrics & Gynecology specialist at Sahyadri Hospital, Deccan Gymkhana.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '15:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 20, start: '10:00', end: '17:00', days: [1, 2, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: true,
      location: { lat: 18.5146, lng: 73.8359, city: 'Pune', area: 'Deccan Gymkhana' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['charuchandra joshi', 'gynecologist', 'gynecology', 'pregnancy', 'sahyadri', 'pune']
    },
    {
      id: 'doc-bagade',
      name: 'Dr. Abhijit Bagade',
      specialization: 'ENT',
      qualifications: ['MBBS', 'MS (ENT)'],
      experienceYears: 13,
      hospitalId: 'hosp-kothrud',
      hospitalName: 'Deenanath Mangeshkar Hospital & Research Center',
      consultationFee: 550,
      currency: 'INR',
      languages: ['English', 'Marathi', 'Hindi'],
      bio: 'ENT Specialist at Deenanath Mangeshkar Hospital treating sinus, ear pain, and throat disorders.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '12:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 20, start: '10:00', end: '16:30', days: [1, 2, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: false,
      location: { lat: 18.5021, lng: 73.8331, city: 'Pune', area: 'Erandwane' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['abhijit bagade', 'ent', 'ear pain', 'sore throat', 'sinus', 'deenanath']
    },
    {
      id: 'doc-bende',
      name: 'Dr. Anup Bende',
      specialization: 'Neurology',
      qualifications: ['MBBS', 'MD', 'DM (Neurology)'],
      experienceYears: 14,
      hospitalId: 'hosp-sahyadri',
      hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana',
      consultationFee: 950,
      currency: 'INR',
      languages: ['English', 'Marathi', 'Hindi'],
      bio: 'Consultant Neurologist across Sahyadri Hospitals Pune network handling migraine, epilepsy, and stroke care.',
      photoURL: '',
      availability: { status: 'Available today', nextSlot: '12:20', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      schedule: { slotMinutes: 20, start: '10:00', end: '16:00', days: [1, 2, 3, 4, 5, 6] },
      leaveDates: [],
      videoConsultation: true,
      location: { lat: 18.5146, lng: 73.8359, city: 'Pune', area: 'Deccan Gymkhana' },
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['anup bende', 'neurologist', 'neurology', 'migraine', 'headache', 'sahyadri', 'pune']
    }
  ];

  // Real Pune medical stores
  const medicalStores = [
    {
      id: 'store-noble',
      name: 'Wellness Forever Pharmacy — FC Road',
      address: 'Shop No. 4, Ground Floor, Gokul Nagar, Fergusson College Road, Shivajinagar, Pune - 411005',
      area: 'Shivajinagar / FC Road',
      city: 'Pune',
      location: { lat: 18.5236, lng: 73.8414 },
      openingTime: '00:00',
      closingTime: '23:59',
      is24x7: true,
      phone: '+91 20 4121 7041',
      email: 'fcroad@wellnessforever.demo',
      homeDelivery: true,
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['wellness forever', 'fc road', 'shivajinagar', '24x7', 'pharmacy']
    },
    {
      id: 'store-greenline',
      name: 'Greenline Pharmacy & Supermarket — Erandwane',
      address: 'Near Nal Stop, Karve Road, Erandwane, Pune - 411004',
      area: 'Erandwane / Nal Stop',
      city: 'Pune',
      location: { lat: 18.5089, lng: 73.8312 },
      openingTime: '00:00',
      closingTime: '23:59',
      is24x7: true,
      phone: '+91 20 2544 1122',
      email: 'nalstop@greenline.demo',
      homeDelivery: true,
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['greenline', 'nal stop', 'karve road', 'erandwane', 'kothrud', 'pharmacy']
    },
    {
      id: 'store-dev',
      name: 'Dev Medical — Deccan Gymkhana',
      address: 'Karve Road, Near Garware Bridge, Deccan Gymkhana, Pune - 411004',
      area: 'Deccan Gymkhana',
      city: 'Pune',
      location: { lat: 18.5158, lng: 73.8407 },
      openingTime: '00:00',
      closingTime: '23:59',
      is24x7: true,
      phone: '+91 20 2553 4411',
      email: 'deccan@devmedical.demo',
      homeDelivery: true,
      isVerified: true,
      status: 'active',
      isDemo: true,
      searchKeywords: ['dev medical', 'deccan', 'karve road', '24x7', 'pharmacy']
    }
  ];

  const medicines = [
    { id: 'med-1', storeId: 'store-noble', storeName: 'Wellness Forever Pharmacy — FC Road', name: 'Dolo 650 (Paracetamol 650mg)', genericName: 'Paracetamol', strength: '650 mg', form: 'Tablet (Strip of 15)', price: 34, stock: 42, availability: 'In stock', requiresPrescription: false, updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'med-2', storeId: 'store-noble', storeName: 'Wellness Forever Pharmacy — FC Road', name: 'Augmentin 625 Duo', genericName: 'Amoxicillin + Clavulanic Acid', strength: '625 mg', form: 'Tablet (Strip of 10)', price: 205, stock: 8, availability: 'Low stock', requiresPrescription: true, updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'med-3', storeId: 'store-greenline', storeName: 'Greenline Pharmacy & Supermarket — Erandwane', name: 'Ecosprin 75', genericName: 'Aspirin', strength: '75 mg', form: 'Tablet (Strip of 14)', price: 12, stock: 60, availability: 'In stock', requiresPrescription: true, updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'med-4', storeId: 'store-greenline', storeName: 'Greenline Pharmacy & Supermarket — Erandwane', name: 'Electral ORS Powder', genericName: 'Oral Rehydration Salts', strength: '21.8 g', form: 'Sachet', price: 22, stock: 110, availability: 'In stock', requiresPrescription: false, updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'med-5', storeId: 'store-dev', storeName: 'Dev Medical — Deccan Gymkhana', name: 'Asthalin Inhaler', genericName: 'Salbutamol', strength: '100 mcg', form: 'MDI Inhaler', price: 165, stock: 0, availability: 'Out of stock', requiresPrescription: true, updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'med-6', storeId: 'store-dev', storeName: 'Dev Medical — Deccan Gymkhana', name: 'Cetirizine 10mg', genericName: 'Cetirizine Hydrochloride', strength: '10 mg', form: 'Tablet (Strip of 10)', price: 19, stock: 35, availability: 'In stock', requiresPrescription: false, updatedAt: new Date().toISOString(), isDemo: true }
  ];

  // Privacy-safe public donor projection
  const bloodDonors = [
    { id: 'donor-imran', maskedName: 'Imran K.', bloodGroup: 'O-', city: 'Pune', area: 'Shivajinagar', approxLocation: { lat: 18.53, lng: 73.85 }, availability: 'Available', preferredContact: 'In-app', lastDonationDate: '2026-07-15', isDemo: true },
    { id: 'donor-priya', maskedName: 'Priya S.', bloodGroup: 'O+', city: 'Pune', area: 'Kothrud', approxLocation: { lat: 18.51, lng: 73.82 }, availability: 'Emergencies only', preferredContact: 'Call', lastDonationDate: '2026-08-10', isDemo: true },
    { id: 'donor-rahul', maskedName: 'Rahul D.', bloodGroup: 'A+', city: 'Pune', area: 'Deccan Gymkhana', approxLocation: { lat: 18.52, lng: 73.84 }, availability: 'Available', preferredContact: 'WhatsApp', lastDonationDate: '2026-06-01', isDemo: true },
    { id: 'donor-neha', maskedName: 'Neha M.', bloodGroup: 'B+', city: 'Pune', area: 'Erandwane', approxLocation: { lat: 18.50, lng: 73.83 }, availability: 'Available', preferredContact: 'In-app', lastDonationDate: '2026-05-20', isDemo: true }
  ];

  // Real hospital ambulance lines in Pune
  const ambulanceProviders = [
    {
      id: 'amb-1',
      name: 'Jehangir Hospital Cardiac Ambulance (1066)',
      providerType: 'Hospital-attached',
      serviceArea: 'Sassoon Road, Central Pune, Station Area',
      city: 'Pune',
      vehicleType: 'ALS (Advanced Life Support)',
      facilities: ['Oxygen', 'Ventilator', 'Paramedic', 'Defibrillator'],
      vehicleCount: 5,
      phone: '020-6681 9999',
      helpline24x7: '+91 888 888 1066',
      availability: 'Available',
      shareLocation: true,
      approxLocation: { lat: 18.5304, lng: 73.8768 },
      updatedAt: new Date().toISOString(),
      isVerified: true,
      isDemo: true
    },
    {
      id: 'amb-2',
      name: 'Deenanath Mangeshkar Emergency Ambulance',
      providerType: 'Hospital-attached',
      serviceArea: 'Erandwane, Kothrud, Deccan Gymkhana',
      city: 'Pune',
      vehicleType: 'ALS / BLS Cardiac Support',
      facilities: ['Oxygen', 'Stretcher', 'First Aid', 'Paramedic'],
      vehicleCount: 4,
      phone: '+91 20 4015 1540',
      helpline24x7: '+91 20 4015 1027',
      availability: 'Available',
      shareLocation: true,
      approxLocation: { lat: 18.5021, lng: 73.8331 },
      updatedAt: new Date().toISOString(),
      isVerified: true,
      isDemo: true
    }
  ];

  // 8+ pending medical assistance & blood requests with mixed priorities (for Command Centre + Task 3)
  const requests = [
    {
      id: 'req-blood-1',
      type: 'blood',
      requesterId: 'demo-patient-1',
      title: 'Urgent O- Blood Needed (2 Units)',
      details: 'Required at Sahyadri Super Speciality Hospital, Deccan Gymkhana blood bank.',
      priority: 'critical',
      status: 'Submitted',
      approxLocation: { lat: 18.52, lng: 73.84, area: 'Deccan Gymkhana', city: 'Pune' },
      isPublicUrgent: true,
      typeSpecific: { bloodGroup: 'O-', units: 2, hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana', verifiedByHospital: true },
      statusHistory: [{ status: 'Submitted', actorRole: 'patient', timestamp: new Date(Date.now() - 42 * 60000).toISOString(), note: 'Request created' }],
      createdAt: new Date(Date.now() - 42 * 60000).toISOString(),
      updatedAt: new Date(Date.now() - 42 * 60000).toISOString(),
      isDemo: true
    },
    {
      id: 'req-amb-1',
      type: 'ambulance',
      requesterId: 'demo-patient-2',
      title: 'Cardiac Transport Needed — Erandwane to Sassoon Rd',
      details: 'Non-critical inter-hospital transfer request; standby oxygen requested.',
      priority: 'critical',
      status: 'Submitted',
      approxLocation: { lat: 18.50, lng: 73.83, area: 'Erandwane', city: 'Pune' },
      isPublicUrgent: true,
      statusHistory: [{ status: 'Submitted', actorRole: 'patient', timestamp: new Date(Date.now() - 35 * 60000).toISOString(), note: 'Awaiting provider confirmation' }],
      createdAt: new Date(Date.now() - 35 * 60000).toISOString(),
      updatedAt: new Date(Date.now() - 35 * 60000).toISOString(),
      isDemo: true
    },
    {
      id: 'req-med-1',
      type: 'medicine',
      requesterId: 'demo-patient-1',
      title: 'Insulin Glargine Pen Delivery Request',
      details: 'Prescription-verified request for senior citizen in Kothrud.',
      priority: 'urgent',
      status: 'Accepted',
      assignedTo: 'store-greenline',
      approxLocation: { lat: 18.51, lng: 73.82, area: 'Kothrud', city: 'Pune' },
      isPublicUrgent: true,
      typeSpecific: { storeName: 'Greenline Pharmacy & Supermarket — Erandwane', mode: 'Delivery', hasPrescription: true },
      statusHistory: [
        { status: 'Submitted', actorRole: 'patient', timestamp: new Date(Date.now() - 5400000).toISOString(), note: 'Submitted with prescription' },
        { status: 'Accepted', actorRole: 'pharmacy', timestamp: new Date(Date.now() - 3600000).toISOString(), note: 'Prescription verified by pharmacist' }
      ],
      createdAt: new Date(Date.now() - 5400000).toISOString(),
      updatedAt: new Date(Date.now() - 3600000).toISOString(),
      isDemo: true
    },
    {
      id: 'req-blood-2',
      type: 'blood',
      requesterId: 'demo-patient-3',
      title: 'B+ Platelets Needed (1 Unit) — Ruby Hall Clinic',
      details: 'Planned platelet support at Ruby Hall Clinic, Sassoon Road.',
      priority: 'urgent',
      status: 'Under Review',
      approxLocation: { lat: 18.53, lng: 73.88, area: 'Sassoon Road', city: 'Pune' },
      isPublicUrgent: true,
      typeSpecific: { bloodGroup: 'B+', units: 1, hospitalName: 'Ruby Hall Clinic, Sassoon Road' },
      statusHistory: [{ status: 'Submitted', actorRole: 'patient', timestamp: new Date(Date.now() - 28 * 60000).toISOString(), note: 'Submitted' }],
      createdAt: new Date(Date.now() - 28 * 60000).toISOString(),
      updatedAt: new Date(Date.now() - 28 * 60000).toISOString(),
      isDemo: true
    },
    {
      id: 'req-med-2',
      type: 'medicine',
      requesterId: 'demo-patient-4',
      title: 'Asthalin Inhaler Urgent Pickup',
      details: 'Checking nearby pharmacy availability on FC Road.',
      priority: 'urgent',
      status: 'Submitted',
      approxLocation: { lat: 18.52, lng: 73.84, area: 'Shivajinagar', city: 'Pune' },
      isPublicUrgent: true,
      statusHistory: [{ status: 'Submitted', actorRole: 'patient', timestamp: new Date(Date.now() - 22 * 60000).toISOString(), note: 'Submitted' }],
      createdAt: new Date(Date.now() - 22 * 60000).toISOString(),
      updatedAt: new Date(Date.now() - 22 * 60000).toISOString(),
      isDemo: true
    },
    {
      id: 'req-vol-1',
      type: 'volunteer',
      requesterId: 'demo-senior-1',
      title: 'Wheelchair Escort for Morning OPD Checkup',
      details: 'Need a volunteer to assist an elderly citizen at Ruby Hall Clinic.',
      priority: 'normal',
      status: 'Submitted',
      approxLocation: { lat: 18.53, lng: 73.88, area: 'Sassoon Road', city: 'Pune' },
      isPublicUrgent: true,
      typeSpecific: { category: 'Hospital assistance', preferredTime: `${tomorrow} 10:00 AM` },
      statusHistory: [{ status: 'Submitted', actorRole: 'patient', timestamp: new Date(Date.now() - 7200000).toISOString(), note: 'Open for community volunteers' }],
      createdAt: new Date(Date.now() - 7200000).toISOString(),
      updatedAt: new Date(Date.now() - 7200000).toISOString(),
      isDemo: true
    },
    {
      id: 'req-vol-2',
      type: 'volunteer',
      requesterId: 'demo-patient-5',
      title: 'Medicine Pickup & Drop for Senior Citizen',
      details: 'Collect monthly diabetes strips from Karve Road pharmacy.',
      priority: 'normal',
      status: 'Submitted',
      approxLocation: { lat: 18.51, lng: 73.83, area: 'Deccan Gymkhana', city: 'Pune' },
      isPublicUrgent: true,
      typeSpecific: { category: 'Medical supplies', preferredTime: `${today} 05:00 PM` },
      statusHistory: [{ status: 'Submitted', actorRole: 'patient', timestamp: new Date(Date.now() - 5000000).toISOString(), note: 'Open' }],
      createdAt: new Date(Date.now() - 5000000).toISOString(),
      updatedAt: new Date(Date.now() - 5000000).toISOString(),
      isDemo: true
    },
    {
      id: 'req-vol-3',
      type: 'volunteer',
      requesterId: 'demo-patient-6',
      title: 'Post-Discharge Ride Assistance (Erandwane)',
      details: 'Volunteer driver with car needed for 3 km ride home from Deenanath Hospital.',
      priority: 'urgent',
      status: 'Submitted',
      approxLocation: { lat: 18.50, lng: 73.83, area: 'Erandwane', city: 'Pune' },
      isPublicUrgent: true,
      typeSpecific: { category: 'Transport assistance', preferredTime: `${today} 04:00 PM` },
      statusHistory: [{ status: 'Submitted', actorRole: 'patient', timestamp: new Date(Date.now() - 25 * 60000).toISOString(), note: 'Open' }],
      createdAt: new Date(Date.now() - 25 * 60000).toISOString(),
      updatedAt: new Date(Date.now() - 25 * 60000).toISOString(),
      isDemo: true
    },
    {
      id: 'req-vol-done',
      type: 'volunteer',
      requesterId: 'demo-patient-1',
      title: 'Lab Report Collection Support',
      details: 'Completed pickup from pathology lab.',
      priority: 'normal',
      status: 'Completed',
      assignedTo: 'demo-vol-1',
      approxLocation: { lat: 18.52, lng: 73.84, area: 'Shivajinagar', city: 'Pune' },
      isPublicUrgent: false,
      typeSpecific: { category: 'Medical supplies' },
      statusHistory: [{ status: 'Completed', actorRole: 'volunteer', timestamp: new Date(Date.now() - 86400000).toISOString(), note: 'Delivered safely' }],
      createdAt: new Date(Date.now() - 90000000).toISOString(),
      updatedAt: new Date(Date.now() - 86400000).toISOString(),
      isDemo: true
    }
  ];

  // 6+ volunteers with mixed availability (for Wakanda Command Centre)
  const volunteers = [
    { id: 'demo-vol-1', maskedName: 'Aman V.', area: 'Shivajinagar', categories: ['Transport assistance', 'Medical supplies'], availability: 'Available', skills: ['Driver with vehicle', 'First Aid'], isDemo: true },
    { id: 'demo-vol-2', maskedName: 'Snehal P.', area: 'Deccan Gymkhana', categories: ['Hospital assistance', 'Elderly care'], availability: 'Available', skills: ['Marathi, Hindi, English'], isDemo: true },
    { id: 'demo-vol-3', maskedName: 'Rohan K.', area: 'Erandwane', categories: ['Medical supplies', 'Transport assistance'], availability: 'Available', skills: ['Two-wheeler'], isDemo: true },
    { id: 'demo-vol-4', maskedName: 'Farida S.', area: 'Sassoon Road', categories: ['Elderly care', 'Hospital assistance'], availability: 'Available', skills: ['First Aid'], isDemo: true },
    { id: 'demo-vol-5', maskedName: 'Vikram M.', area: 'Kothrud', categories: ['Transport assistance'], availability: 'Busy', skills: ['Car driver'], isDemo: true },
    { id: 'demo-vol-6', maskedName: 'Prachi G.', area: 'Aundh', categories: ['Other community support'], availability: 'Offline', skills: ['Care coordination'], isDemo: true }
  ];

  // Real Pune veterinary hospitals & doctors (strictly separate collections)
  const vetHospitals = [
    {
      id: 'vethosp-bluecross',
      name: 'Blue Cross Society of Pune (Pet Clinic & Hospital)',
      type: 'Veterinary',
      address: 'Sr. No. 5 / Survey No. 6, Sharad Nagar, Keshav Nagar, Mundhwa, Pune - 411036',
      city: 'Pune',
      area: 'Mundhwa / Keshav Nagar',
      location: { lat: 18.5326, lng: 73.9412 },
      animalsTreated: ['dog', 'cat', 'goat', 'hen', 'other'],
      facilities: ['OPD Care', 'Vaccinations', 'Sterilization', 'Animal Welfare'],
      openingTime: '09:00',
      closingTime: '18:00',
      is24x7: false,
      phone: '1800-419-9005',
      isVerified: true,
      isDemo: true
    },
    {
      id: 'vethosp-govt',
      name: 'District Veterinary Polyclinic (Government Veterinary Hospital)',
      type: 'Veterinary',
      address: 'Aundh Road, Opposite Spicer College, Aundh / Ganeshkhind, Pune - 411007',
      city: 'Pune',
      area: 'Aundh',
      location: { lat: 18.5562, lng: 73.8118 },
      animalsTreated: ['cow', 'buffalo', 'goat', 'sheep', 'horse', 'hen', 'dog', 'cat'],
      facilities: ['State Polyclinic', 'Livestock Surgery', 'Vaccinations', 'Poultry Care'],
      openingTime: '08:30',
      closingTime: '17:30',
      is24x7: false,
      phone: '020-25692968',
      isVerified: true,
      isDemo: true
    }
  ];

  const vetDoctors = [
    {
      id: 'vet-1',
      name: 'Dr. Vinay Gorhe & Dr. Swanand Gorhe',
      specialization: 'Small animal',
      qualifications: ['BVSc & AH', 'MVSc'],
      experienceYears: 20,
      hospitalId: 'vethosp-bluecross',
      hospitalName: "Dr. Gorhe's Pet Clinic, Karve Road, Kothrud",
      animalsTreated: ['dog', 'cat', 'other'],
      consultationFee: 500,
      currency: 'INR',
      schedule: { slotMinutes: 20, start: '09:30', end: '20:00', days: [1, 2, 3, 4, 5, 6] },
      isVerified: true,
      status: 'active',
      isDemo: true
    },
    {
      id: 'vet-2',
      name: 'Dr. Amey Avinash Nirmale',
      specialization: 'Surgery',
      qualifications: ['BVSc & AH', 'MVSc (Veterinary Surgery & Radiology)'],
      experienceYears: 11,
      hospitalId: 'vethosp-govt',
      hospitalName: 'Aura Vets, Koregaon Park / District Polyclinic Network',
      animalsTreated: ['dog', 'cat', 'horse', 'cow', 'buffalo', 'goat', 'sheep', 'hen'],
      consultationFee: 450,
      currency: 'INR',
      schedule: { slotMinutes: 30, start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5, 6] },
      isVerified: true,
      status: 'active',
      isDemo: true
    }
  ];

  // 12+ upcoming appointments across Sahyadri & Ruby Hall (5 with Dr. Milind Gadkari including today & tomorrow, plus 2 with Dr. Anup Bende in Neurology)
  const appointments = [
    { id: 'apt-demo-1', patientId: 'demo-patient-1', patientName: 'Meera Deshmukh', doctorId: 'doc-gadkari', doctorName: 'Dr. Milind Gadkari', hospitalId: 'hosp-sahyadri', hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana', date: today, timeSlot: '11:00', reason: 'Routine blood pressure & ECG review', status: 'Confirmed', fee: 900, mode: 'in-person', createdAt: new Date(Date.now() - 86400000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-2', patientId: 'demo-patient-2', patientName: 'Ramesh Kulkarni', doctorId: 'doc-gadkari', doctorName: 'Dr. Milind Gadkari', hospitalId: 'hosp-sahyadri', hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana', date: today, timeSlot: '12:00', reason: 'Follow-up cholesterol check', status: 'Confirmed', fee: 900, mode: 'in-person', createdAt: new Date(Date.now() - 72000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-3', patientId: 'demo-patient-3', patientName: 'Sneha Joshi', doctorId: 'doc-gadkari', doctorName: 'Dr. Milind Gadkari', hospitalId: 'hosp-sahyadri', hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana', date: tomorrow, timeSlot: '10:00', reason: 'Palpitations consultation', status: 'Confirmed', fee: 900, mode: 'video', createdAt: new Date(Date.now() - 50000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-4', patientId: 'demo-patient-4', patientName: 'Vikram Gokhale', doctorId: 'doc-gadkari', doctorName: 'Dr. Milind Gadkari', hospitalId: 'hosp-sahyadri', hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana', date: tomorrow, timeSlot: '11:20', reason: 'Annual cardiac wellness check', status: 'Pending', fee: 900, mode: 'in-person', createdAt: new Date(Date.now() - 40000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-5', patientId: 'demo-patient-1', patientName: 'Meera Deshmukh', doctorId: 'doc-gadkari', doctorName: 'Dr. Milind Gadkari', hospitalId: 'hosp-sahyadri', hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana', date: tomorrow, timeSlot: '14:00', reason: 'Medication review', status: 'Confirmed', fee: 900, mode: 'in-person', createdAt: new Date(Date.now() - 30000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-6', patientId: 'demo-patient-1', patientName: 'Meera Deshmukh', doctorId: 'doc-bende', doctorName: 'Dr. Anup Bende', hospitalId: 'hosp-sahyadri', hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana', date: tomorrow, timeSlot: '15:00', reason: 'Migraine frequency review', status: 'Confirmed', fee: 950, mode: 'in-person', createdAt: new Date(Date.now() - 25000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-7', patientId: 'demo-patient-5', patientName: 'Aarav Shah', doctorId: 'doc-bende', doctorName: 'Dr. Anup Bende', hospitalId: 'hosp-sahyadri', hospitalName: 'Sahyadri Super Speciality Hospital, Deccan Gymkhana', date: today, timeSlot: '15:20', reason: 'Severe headache evaluation', status: 'Confirmed', fee: 950, mode: 'in-person', createdAt: new Date(Date.now() - 20000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-8', patientId: 'demo-patient-2', patientName: 'Ramesh Kulkarni', doctorId: 'doc-hiremath', doctorName: 'Dr. Jagdish Hiremath', hospitalId: 'hosp-ruby', hospitalName: 'Ruby Hall Clinic, Sassoon Road', date: tomorrow, timeSlot: '11:00', reason: 'Cardiac stress test review', status: 'Confirmed', fee: 1000, mode: 'in-person', createdAt: new Date(Date.now() - 18000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-9', patientId: 'demo-patient-3', patientName: 'Sneha Joshi', doctorId: 'doc-patil-sumant', doctorName: 'Dr. Sumant Patil', hospitalId: 'hosp-kothrud', hospitalName: 'Deenanath Mangeshkar Hospital & Research Center', date: today, timeSlot: '16:00', reason: 'Child vaccination', status: 'Confirmed', fee: 600, mode: 'in-person', createdAt: new Date(Date.now() - 16000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-10', patientId: 'demo-patient-4', patientName: 'Vikram Gokhale', doctorId: 'doc-dessai', doctorName: 'Dr. Tejaswini Salunke Dessai', hospitalId: 'hosp-kothrud', hospitalName: 'Deenanath Mangeshkar Hospital & Research Center', date: dayAfter, timeSlot: '11:00', reason: 'Skin rash consultation', status: 'Pending', fee: 600, mode: 'video', createdAt: new Date(Date.now() - 14000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-11', patientId: 'demo-patient-5', patientName: 'Aarav Shah', doctorId: 'doc-sachdev', doctorName: 'Dr. Anshu S.R. Sachdev', hospitalId: 'hosp-jehangir', hospitalName: 'Jehangir Hospital, Sassoon Road', date: dayAfter, timeSlot: '10:40', reason: 'Knee pain physiotherapy review', status: 'Confirmed', fee: 850, mode: 'in-person', createdAt: new Date(Date.now() - 12000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true },
    { id: 'apt-demo-12', patientId: 'demo-patient-6', patientName: 'Priya Nair', doctorId: 'doc-chordia', doctorName: 'Dr. Sunil Chordia', hospitalId: 'hosp-kothrud', hospitalName: 'Deenanath Mangeshkar Hospital & Research Center', date: tomorrow, timeSlot: '09:45', reason: 'Diabetes HbA1c review', status: 'Confirmed', fee: 500, mode: 'video', createdAt: new Date(Date.now() - 10000000).toISOString(), updatedAt: new Date().toISOString(), isDemo: true }
  ];

  const hospitalTasks = [
    {
      id: 'task-demo-1',
      hospitalId: 'hosp-sahyadri',
      assignedBy: 'doc-gadkari',
      assignedByName: 'Dr. Milind Gadkari',
      assignedTo: 'demo-staff-nurse',
      assignedToName: 'Rekha Patil',
      description: 'Collect fasting lipid profile blood sample (Ward 3, Bed 4)',
      priority: 'urgent',
      deadline: new Date(Date.now() + 3600000).toISOString(),
      status: 'To do',
      patientRef: 'Meera Deshmukh (Authorized Apt #apt-demo-1)',
      createdAt: new Date(Date.now() - 1200000).toISOString(),
      updatedAt: new Date(Date.now() - 1200000).toISOString(),
      isDemo: true
    },
    {
      id: 'task-demo-2',
      hospitalId: 'hosp-sahyadri',
      assignedBy: 'doc-bende',
      assignedByName: 'Dr. Anup Bende',
      assignedTo: 'demo-staff-nurse',
      assignedToName: 'Rekha Patil',
      description: 'Prepare EEG & Neurology OPD check-in notes',
      priority: 'normal',
      deadline: new Date(Date.now() + 7200000).toISOString(),
      status: 'In progress',
      patientRef: 'Aarav Shah',
      createdAt: new Date(Date.now() - 2400000).toISOString(),
      updatedAt: new Date(Date.now() - 900000).toISOString(),
      isDemo: true
    }
  ];

  const hospitalStaff = [
    { id: 'demo-staff-nurse', name: 'Rekha Patil', email: 'rekha.nurse@medora.demo', phone: '+91-9823011223', staffType: 'nurse', department: 'Cardiology Ward', shift: 'Morning (7 AM - 3 PM)', availability: 'On duty', hospitalId: 'hosp-sahyadri', status: 'active', isDemo: true },
    { id: 'demo-staff-ward', name: 'Suresh Jadhav', email: 'suresh.ward@medora.demo', phone: '+91-9823044556', staffType: 'ward_boy', department: 'Emergency & OPD', shift: 'Morning (7 AM - 3 PM)', availability: 'On duty', hospitalId: 'hosp-sahyadri', status: 'active', isDemo: true },
    { id: 'demo-staff-reception', name: 'Kavita Deshpande', email: 'kavita.desk@medora.demo', phone: '+91-9823066778', staffType: 'receptionist', department: 'Front Desk & Appointments', shift: 'Day (8 AM - 4 PM)', availability: 'On duty', hospitalId: 'hosp-sahyadri', status: 'active', isDemo: true },
    { id: 'demo-staff-lab', name: 'Pooja Sawant', email: 'pooja.lab@medora.demo', phone: '+91-9823077889', staffType: 'lab_staff', department: 'Pathology Lab', shift: 'Day (9 AM - 5 PM)', availability: 'On duty', hospitalId: 'hosp-sahyadri', status: 'active', isDemo: true }
  ];

  const auditLogs = [
    { id: 'audit-1', actorId: 'demo-admin-1', actorRole: 'admin', action: 'hospital.approved', collection: 'hospitals', recordId: 'hosp-sahyadri', hospitalId: 'hosp-sahyadri', summary: 'Approved Sahyadri Super Speciality Hospital, Deccan Gymkhana', timestamp: new Date(Date.now() - 86400000 * 3).toISOString(), isDemo: true },
    { id: 'audit-2', actorId: 'demo-admin-1', actorRole: 'admin', action: 'doctor.verified', collection: 'doctors', recordId: 'doc-gadkari', hospitalId: 'hosp-sahyadri', summary: 'Verified medical council registration for Dr. Milind Gadkari', timestamp: new Date(Date.now() - 86400000 * 2).toISOString(), isDemo: true }
  ];

  return {
    hospitals,
    doctors,
    medicalStores,
    medicines,
    bloodDonors,
    ambulanceProviders,
    requests,
    volunteers,
    vetHospitals,
    vetDoctors,
    appointments,
    hospitalTasks,
    hospitalStaff,
    auditLogs
  };
}

/**
 * MEDORA — Shared Footer with Privacy Policy, Terms & Emergency Disclaimer
 */

import { el, openModal, rootPath } from '../utils/dom.js';

function openLegalModal(type) {
  const isPrivacy = type === 'privacy';
  const title = isPrivacy ? 'MEDORA Privacy Policy' : 'MEDORA Terms of Service';
  const body = el('div', {}, [
    el('p', {
      text: isPrivacy
        ? 'Your health information belongs to you. Medical records, prescriptions, insurance policies, and exact donor phone numbers are stored privately and never made public.'
        : 'MEDORA connects citizens with verified healthcare professionals, hospitals, pharmacies, blood donors, and community volunteers.'
    }),
    el('p', {
      text: isPrivacy
        ? 'Location access is requested only when you click a location button. Blood donor map pins are coarsened to approximate neighborhoods (~1-2 km) and exact contact details are shared only after explicit donor approval.'
        : 'MEDORA does not provide medical advice, emergency dispatch, or online sale of prescription medicines. Always consult a licensed doctor or pharmacist.'
    })
  ]);
  openModal({ title, body });
}

export function mountFooter() {
  const mount = document.getElementById('medora-footer');
  if (!mount) return;

  const footer = el('footer', { className: 'footer', id: 'about-section' }, [
    el('div', { className: 'container' }, [
      el('div', { className: 'footer__grid' }, [
        el('div', {}, [
          el('h3', { text: 'MEDORA' }),
          el('p', { text: 'Healthcare Without Boundaries. Helping families find trusted doctors, verified hospitals, nearby medical stores, emergency support, and veterinary care in one calm place.' }),
          el('p', { className: 'text-sm', text: 'Support: care@medora-health.org • Helpline: +91 9359034338' })
        ]),
        el('div', {}, [
          el('h4', { text: 'Healthcare Services' }),
          el('ul', { style: 'display:flex;flex-direction:column;gap:8px;' }, [
            el('li', {}, [el('a', { href: rootPath('index.html#doctors-section'), text: 'Find Verified Doctors' })]),
            el('li', {}, [el('a', { href: rootPath('index.html#hospitals-section'), text: 'Nearby Hospitals' })]),
            el('li', {}, [el('a', { href: rootPath('emergency/index.html'), text: 'Emergency & Blood Support' })]),
            el('li', {}, [el('a', { href: rootPath('veterinary/index.html'), text: 'Veterinary Care (Pets & Livestock)' })])
          ])
        ]),
        el('div', {}, [
          el('h4', { text: 'For Providers & Staff' }),
          el('ul', { style: 'display:flex;flex-direction:column;gap:8px;' }, [
            el('li', {}, [el('a', { href: rootPath('hospital/register.html'), text: 'Register Your Hospital' })]),
            el('li', {}, [el('a', { href: rootPath('auth/login.html'), text: 'Doctor & Patient Login' })]),
            el('li', {}, [el('a', { href: rootPath('hospital/dashboard.html'), text: 'Hospital Admin Portal' })]),
            el('li', {}, [el('a', { href: rootPath('staff/dashboard.html'), text: 'Hospital Staff Tasks' })]),
            el('li', {}, [el('a', { href: rootPath('admin/dashboard.html'), text: 'Platform Admin' })])
          ])
        ]),
        el('div', {}, [
          el('h4', { text: 'Trust & Legal' }),
          el('ul', { style: 'display:flex;flex-direction:column;gap:8px;' }, [
            el('li', {}, [el('a', { href: '#privacy', text: 'Privacy Policy', onClick: (e) => { e.preventDefault(); openLegalModal('privacy'); } })]),
            el('li', {}, [el('a', { href: '#terms', text: 'Terms and Conditions', onClick: (e) => { e.preventDefault(); openLegalModal('terms'); } })]),
            el('li', {}, [el('a', { href: 'tel:112', text: 'Call National Emergency: 112' })])
          ]),
          el('div', { style: 'display:flex;gap:12px;margin-top:16px;' }, [
            el('a', { href: 'https://github.com', target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'MEDORA on GitHub' }, [el('i', { className: 'fa-brands fa-github fa-lg', 'aria-hidden': 'true' })]),
            el('a', { href: 'https://x.com', target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'MEDORA on X' }, [el('i', { className: 'fa-brands fa-x-twitter fa-lg', 'aria-hidden': 'true' })]),
            el('a', { href: 'https://linkedin.com', target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'MEDORA on LinkedIn' }, [el('i', { className: 'fa-brands fa-linkedin fa-lg', 'aria-hidden': 'true' })])
          ])
        ])
      ]),
      el('div', { className: 'footer__disclaimer', role: 'note' }, [
        el('strong', { text: 'Important Medical & Emergency Disclaimer: ' }),
        el('span', { text: 'MEDORA is not a substitute for professional medical advice, diagnosis, or treatment. MEDORA connects people and healthcare services and does not automatically dispatch ambulances or contact emergency services. In a life-threatening emergency, call your local emergency number (112 or 108 in India) immediately.' })
      ]),
      el('div', { className: 'footer__bottom' }, [
        el('span', { text: `© ${new Date().getFullYear()} MEDORA — Healthcare Without Boundaries.` }),
        el('span', { text: 'Built with safety, accessibility, and privacy first.' })
      ])
    ])
  ]);
  mount.appendChild(footer);
}

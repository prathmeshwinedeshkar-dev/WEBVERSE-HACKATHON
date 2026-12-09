/**
 * MEDORA — Reusable Safety & Honesty Disclaimers (Part A1 & Task 3.1 / Task 4.6)
 */

import { el } from '../utils/dom.js';

export function createEmergencyBanner() {
  return el('div', { className: 'banner banner--emergency', role: 'region', 'aria-label': 'Emergency helpline notice' }, [
    el('div', { className: 'banner__content' }, [
      el('i', { className: 'fa-solid fa-triangle-exclamation banner__icon', 'aria-hidden': 'true' }),
      el('div', {}, [
        el('strong', { text: 'If someone’s life is in danger, call 112 (or 108) right now.' }),
        el('p', {
          className: 'mb-0 text-sm',
          style: 'color:#7F1D1D;',
          text: 'MEDORA helps you find and reach people and services, but it does not automatically contact emergency services or dispatch ambulances.'
        })
      ])
    ]),
    el('a', { href: 'tel:112', className: 'btn btn--emergency' }, [
      el('i', { className: 'fa-solid fa-phone-volume', 'aria-hidden': 'true' }),
      'Call 112 Now'
    ])
  ]);
}

export function createDisclaimerNote(kind) {
  const map = {
    blood: {
      icon: 'fa-droplet',
      text: 'A blood donor match is not confirmation of medical eligibility or blood availability. Always confirm screening and compatibility with the hospital or a licensed blood bank.'
    },
    medicine: {
      icon: 'fa-prescription-bottle-medical',
      text: 'Prescription medicines require a valid prescription and pharmacist verification before supply. MEDORA does not sell medicines directly or provide dosage advice — please consult your doctor or pharmacist.'
    },
    ambulance: {
      icon: 'fa-truck-medical',
      text: 'MEDORA connects you with independent ambulance providers and does not guarantee ambulance availability or dispatch. In urgent danger, call 112 or 108 immediately.'
    },
    volunteer: {
      icon: 'fa-hand-holding-heart',
      text: 'Volunteers are caring community members, not medical professionals or emergency responders. Never rely on volunteer help for critical medical emergencies.'
    },
    veterinary: {
      icon: 'fa-paw',
      text: 'MEDORA connects you with veterinary professionals. For a seriously injured or suffering animal, contact a veterinarian or local animal rescue right away. No treatment or dosage advice is provided online.'
    },
    chat: {
      icon: 'fa-comments',
      text: 'This chat is for consultation coordination only. It is not an emergency service. In an emergency, call 112 or go to the nearest hospital.'
    }
  };
  const info = map[kind] || map.blood;
  return el('div', { className: 'banner banner--warning mb-4', role: 'note' }, [
    el('div', { className: 'banner__content' }, [
      el('i', { className: `fa-solid ${info.icon} banner__icon`, 'aria-hidden': 'true' }),
      el('p', { className: 'mb-0 text-sm', style: 'color:#78350F;', text: info.text })
    ])
  ]);
}

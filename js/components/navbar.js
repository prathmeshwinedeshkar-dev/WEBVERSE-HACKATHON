/**
 * MEDORA — Shared Sticky Navigation Bar, Mobile Slide-in Drawer & Demo Persona Bar
 */

import { isFirebaseConfigured } from '../firebase/firebase-config.js';
import {
  subscribeAuth,
  logoutUser,
  getDashboardPathForRole,
  switchDemoPersona,
  DEMO_PERSONAS
} from '../services/auth-service.js';
import { el, clear, rootPath, createAvatar, showToast } from '../utils/dom.js';

function createLogoSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '34');
  svg.setAttribute('height', '34');
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.setAttribute('aria-hidden', 'true');

  const bg = document.createElementNS(ns, 'rect');
  bg.setAttribute('width', '36');
  bg.setAttribute('height', '36');
  bg.setAttribute('rx', '11');
  bg.setAttribute('fill', '#3B82C4');

  const pulse = document.createElementNS(ns, 'path');
  pulse.setAttribute('d', 'M7 24V13.5C7 11.8 8.3 10.5 10 10.5C11.2 10.5 12.2 11.2 12.8 12.2L18 20L23.2 12.2C23.8 11.2 24.8 10.5 26 10.5C27.7 10.5 29 11.8 29 13.5V24');
  pulse.setAttribute('fill', 'none');
  pulse.setAttribute('stroke', '#FFFFFF');
  pulse.setAttribute('stroke-width', '2.8');
  pulse.setAttribute('stroke-linecap', 'round');
  pulse.setAttribute('stroke-linejoin', 'round');

  const dot = document.createElementNS(ns, 'circle');
  dot.setAttribute('cx', '18');
  dot.setAttribute('cy', '10.5');
  dot.setAttribute('r', '2.4');
  dot.setAttribute('fill', '#FFD166');

  svg.append(bg, pulse, dot);
  return svg;
}

const NAV_ITEMS = [
  { key: 'home', label: 'Home', href: 'index.html', icon: 'fa-house' },
  { key: 'doctors', label: 'Find Doctors', href: 'index.html#doctors-section', icon: 'fa-user-doctor' },
  { key: 'hospitals', label: 'Hospitals', href: 'index.html#hospitals-section', icon: 'fa-hospital' },
  { key: 'stores', label: 'Medical Stores', href: 'index.html#stores-section', icon: 'fa-pills' },
  { key: 'emergency', label: 'Emergency Help', href: 'emergency/index.html', icon: 'fa-kit-medical', emergency: true },
  { key: 'blood', label: 'Blood Donation', href: 'emergency/index.html?tab=blood', icon: 'fa-droplet' },
  { key: 'vet', label: 'Veterinary Care', href: 'veterinary/index.html', icon: 'fa-paw' },
  { key: 'about', label: 'About Us', href: 'index.html#about-section', icon: 'fa-circle-info' }
];

export function mountNavbar(activeKey = 'home') {
  const headerMount = document.getElementById('medora-navbar');
  if (!headerMount) return;

  // Skip-to-content link
  if (!document.querySelector('.skip-link')) {
    document.body.prepend(el('a', { className: 'skip-link', href: '#main-content', text: 'Skip to main content' }));
  }

  // Demo Preview Ribbon (only when Firebase config is still placeholder)
  if (!isFirebaseConfigured()) {
    const personaSelect = el('select', {
      className: 'form-control',
      'aria-label': 'Switch demo persona',
      style: 'min-height:34px;padding:0.2rem 0.6rem;width:auto;font-size:0.82rem;'
    }, [
      el('option', { value: '', text: 'Logged out (Citizen Guest)' }),
      ...Object.entries(DEMO_PERSONAS).map(([k, p]) => el('option', { value: k, text: `${p.name} (${p.role})` }))
    ]);

    personaSelect.addEventListener('change', (e) => {
      const next = switchDemoPersona(e.target.value);
      showToast(next ? `Switched demo view to ${next.name} (${next.role})` : 'Signed out of demo session', 'info');
      window.location.reload();
    });

    const ribbon = el('div', { className: 'demo-ribbon', role: 'region', 'aria-label': 'Demo preview controls' }, [
      el('div', { className: 'demo-ribbon__inner container' }, [
        el('span', { text: 'Showing sample data (Demo Preview Mode — add Firebase keys in js/firebase/firebase-config.js for live backend).' }),
        el('label', { style: 'display:inline-flex;align-items:center;gap:6px;font-weight:600;' }, [
          'Quick role:',
          personaSelect
        ])
      ])
    ]);
    headerMount.appendChild(ribbon);

    subscribeAuth((u) => {
      const matchKey = u ? Object.keys(DEMO_PERSONAS).find((k) => DEMO_PERSONAS[k].uid === u.uid) : '';
      personaSelect.value = matchKey || '';
    });
  }

  const brand = el('a', { className: 'brand', href: rootPath('index.html') }, [
    createLogoSvg(),
    el('span', {}, [
      el('span', { text: 'MEDORA' }),
      el('span', { className: 'brand__tagline', text: 'Healthcare Without Boundaries' })
    ])
  ]);

  const navLinks = el('nav', { className: 'navbar__links', 'aria-label': 'Primary navigation' },
    NAV_ITEMS.map((item) => el('a', {
      href: rootPath(item.href),
      className: `nav-link ${item.emergency ? 'nav-link--emergency' : ''} ${activeKey === item.key ? 'is-active' : ''}`.trim(),
      text: item.label
    }))
  );

  const authSlot = el('div', { className: 'navbar__actions' });
  const hamburger = el('button', {
    type: 'button',
    className: 'hamburger',
    'aria-label': 'Open menu',
    'aria-expanded': 'false',
    'aria-controls': 'medora-mobile-drawer'
  }, [el('i', { className: 'fa-solid fa-bars', 'aria-hidden': 'true' })]);

  const navbarEl = el('header', { className: 'navbar' }, [
    el('div', { className: 'container navbar__inner' }, [
      brand,
      navLinks,
      el('div', { className: 'navbar__actions' }, [
        el('a', {
          href: rootPath('emergency/index.html'),
          className: 'btn btn--emergency-soft btn--sm navbar__emergency-mobile',
          'aria-label': 'Emergency Help'
        }, [
          el('i', { className: 'fa-solid fa-kit-medical', 'aria-hidden': 'true' }),
          el('span', { text: 'Emergency' })
        ]),
        authSlot,
        hamburger
      ])
    ])
  ]);
  headerMount.appendChild(navbarEl);

  // Scroll shadow
  window.addEventListener('scroll', () => {
    navbarEl.classList.toggle('is-scrolled', window.scrollY > 8);
  }, { passive: true });

  // Mobile Slide-in Drawer
  const drawerBackdrop = el('div', { className: 'drawer-backdrop' });
  const drawerCloseBtn = el('button', {
    type: 'button',
    className: 'modal__close',
    'aria-label': 'Close menu'
  }, [el('i', { className: 'fa-solid fa-xmark', 'aria-hidden': 'true' })]);
  const drawerAuthSlot = el('div', { className: 'mt-4' });

  const drawer = el('aside', {
    id: 'medora-mobile-drawer',
    className: 'drawer',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'Mobile navigation'
  }, [
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;' }, [
      el('strong', { text: 'MEDORA Menu', style: 'font-size:1.1rem;' }),
      drawerCloseBtn
    ]),
    el('a', { href: rootPath('emergency/index.html'), className: 'btn btn--emergency btn--block' }, [
      el('i', { className: 'fa-solid fa-phone-volume', 'aria-hidden': 'true' }),
      'Emergency Help & Call 112'
    ]),
    ...NAV_ITEMS.map((item) => el('a', {
      href: rootPath(item.href),
      className: `drawer__link ${activeKey === item.key ? 'is-active' : ''}`.trim()
    }, [
      el('i', { className: `fa-solid ${item.icon}`, 'aria-hidden': 'true' }),
      item.label
    ])),
    el('a', { href: rootPath('hospital/register.html'), className: 'drawer__link' }, [
      el('i', { className: 'fa-solid fa-building-medical', 'aria-hidden': 'true' }),
      'Register a Hospital'
    ]),
    drawerAuthSlot
  ]);
  document.body.append(drawerBackdrop, drawer);

  const setDrawerOpen = (open) => {
    drawer.classList.toggle('is-open', open);
    drawerBackdrop.classList.toggle('is-open', open);
    document.body.classList.toggle('nav-open', open);
    hamburger.setAttribute('aria-expanded', String(open));
  };

  hamburger.addEventListener('click', () => setDrawerOpen(true));
  drawerCloseBtn.addEventListener('click', () => setDrawerOpen(false));
  drawerBackdrop.addEventListener('click', () => setDrawerOpen(false));
  drawer.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setDrawerOpen(false)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) setDrawerOpen(false);
  });

  // Auth State Binding
  subscribeAuth((user) => {
    clear(authSlot);
    clear(drawerAuthSlot);

    if (!user) {
      authSlot.appendChild(el('a', {
        href: rootPath('auth/login.html'),
        className: 'btn btn--primary btn--sm',
        text: 'Login / Sign Up'
      }));
      drawerAuthSlot.appendChild(el('a', {
        href: rootPath('auth/login.html'),
        className: 'btn btn--primary btn--block',
        text: 'Login / Sign Up'
      }));
      return;
    }

    const dashUrl = getDashboardPathForRole(user.role);
    const trigger = el('button', {
      type: 'button',
      className: 'user-menu__trigger',
      'aria-expanded': 'false',
      'aria-haspopup': 'true'
    }, [
      createAvatar(user.photoURL, user.name, 'avatar--sm'),
      el('span', { text: user.name?.split(' ')[0] || 'Account' }),
      el('i', { className: 'fa-solid fa-chevron-down text-xs', 'aria-hidden': 'true' })
    ]);

    const dropdown = el('div', { className: 'user-menu__dropdown hidden', role: 'menu' }, [
      el('div', { style: 'padding:0.4rem 0.75rem;border-bottom:1px solid var(--border-color);margin-bottom:4px;' }, [
        el('div', { text: user.name, style: 'font-weight:600;font-size:0.875rem;' }),
        el('div', { text: `${user.role.replace(/_/g, ' ')} • ${user.status || 'active'}`, className: 'text-xs text-muted' })
      ]),
      el('a', { href: dashUrl, className: 'user-menu__item', role: 'menuitem' }, [
        el('i', { className: 'fa-solid fa-gauge-high', 'aria-hidden': 'true' }),
        'My Dashboard'
      ]),
      el('a', { href: rootPath('patient/dashboard.html#appointments'), className: 'user-menu__item', role: 'menuitem' }, [
        el('i', { className: 'fa-solid fa-calendar-check', 'aria-hidden': 'true' }),
        'My Appointments'
      ]),
      el('a', { href: rootPath('hospital/register.html'), className: 'user-menu__item', role: 'menuitem' }, [
        el('i', { className: 'fa-solid fa-hospital', 'aria-hidden': 'true' }),
        'Register Hospital'
      ]),
      el('button', {
        type: 'button',
        className: 'user-menu__item',
        role: 'menuitem',
        style: 'color:var(--danger-dark);',
        onClick: async () => {
          await logoutUser();
          showToast('You have been logged out safely.', 'info');
          window.location.href = rootPath('index.html');
        }
      }, [
        el('i', { className: 'fa-solid fa-right-from-bracket', 'aria-hidden': 'true' }),
        'Logout'
      ])
    ]);

    const menuWrap = el('div', { className: 'user-menu' }, [trigger, dropdown]);
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = dropdown.classList.contains('hidden');
      dropdown.classList.toggle('hidden', !willOpen);
      trigger.setAttribute('aria-expanded', String(willOpen));
    });
    document.addEventListener('click', () => {
      dropdown.classList.add('hidden');
      trigger.setAttribute('aria-expanded', 'false');
    });
    authSlot.appendChild(menuWrap);

    drawerAuthSlot.append(
      el('a', { href: dashUrl, className: 'btn btn--primary btn--block mb-2', text: `Open Dashboard (${user.role.replace(/_/g, ' ')})` }),
      el('button', {
        type: 'button',
        className: 'btn btn--outline btn--block',
        text: 'Logout',
        onClick: async () => {
          await logoutUser();
          window.location.href = rootPath('index.html');
        }
      })
    );
  });
}

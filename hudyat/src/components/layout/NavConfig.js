import { ROLES } from '../../types/models.js';

export const ROLE_LABELS = Object.freeze({
  [ROLES.STUDENT]: 'STUDENT',
  [ROLES.TEACHER]: 'TEACHER',
  [ROLES.COORDINATOR]: 'COORDINATOR',
  [ROLES.ADMIN]: 'ADMIN',
});

export const ROLE_DISPLAY_NAMES = Object.freeze({
  [ROLES.STUDENT]: 'Student',
  [ROLES.TEACHER]: 'Teacher',
  [ROLES.COORDINATOR]: 'Coordinator',
  [ROLES.ADMIN]: 'Admin',
});

export const NAV_SECTION_LABELS = Object.freeze({
  'live-ops': 'Live Ops',
  'campus-admin': 'Campus Admin',
  shared: 'Shared',
});

/**
 * Strictly role-scoped navigation configuration.
 * Shared core across all roles: Evacuation Route + Settings.
 * `mobile: true` selects the uncluttered <= 5-item bottom bar on `< lg`.
 */
export const ROLE_NAV_CONFIG = Object.freeze({
  [ROLES.STUDENT]: [
    {
      id: 'student-drill-checkin',
      label: 'Drill & Check-In',
      shortLabel: 'Check-In',
      to: '/student/step',
      matchPaths: [
        '/student/step',
        '/student/steps',
        '/student/check-in',
        '/check-in',
        '/student/alert',
        '/alert',
        '/student/sos',
        '/sos',
        '/student/assisted-check-in',
        '/assisted-check-in',
      ],
      icon: 'checkin',
      mobile: true,
    },
    {
      id: 'student-route',
      label: 'Evacuation Route',
      shortLabel: 'Route',
      to: '/student/route',
      icon: 'route',
      mobile: true,
    },
    {
      id: 'student-settings',
      label: 'Settings',
      shortLabel: 'Settings',
      to: '/settings',
      icon: 'settings',
      mobile: true,
    },
  ],

  [ROLES.TEACHER]: [
    {
      id: 'teacher-headcount',
      label: 'Headcount Board',
      shortLabel: 'Headcount',
      to: '/teacher/headcount',
      matchPaths: ['/teacher/headcount', '/headcount'],
      icon: 'clipboard',
      mobile: true,
    },
    {
      id: 'teacher-assisted',
      label: 'Assisted Check-In',
      shortLabel: 'Assisted',
      to: '/teacher/assisted-check-in',
      matchPaths: ['/teacher/assisted-check-in', '/assisted-check-in'],
      icon: 'users',
      mobile: true,
    },
    {
      id: 'teacher-route',
      label: 'Evacuation Route',
      shortLabel: 'Route',
      to: '/teacher/route',
      icon: 'route',
      mobile: true,
    },
    {
      id: 'teacher-settings',
      label: 'Settings',
      shortLabel: 'Settings',
      to: '/settings',
      icon: 'settings',
      mobile: true,
    },
  ],

  [ROLES.COORDINATOR]: [
    // Live Ops
    {
      id: 'coordinator-drills',
      label: 'Drill Dashboard',
      shortLabel: 'Drills',
      to: '/coordinator/drills',
      icon: 'drills',
      section: 'live-ops',
      mobile: true,
    },
    {
      id: 'coordinator-reports',
      label: 'Drill Reports',
      shortLabel: 'Reports',
      to: '/coordinator/reports',
      icon: 'chart',
      section: 'live-ops',
      mobile: true,
    },
    // Campus Admin (setup & roster tools — shown in desktop sidebar & Settings on mobile)
    {
      id: 'coordinator-campus',
      label: 'Campus Setup',
      shortLabel: 'Campus',
      to: '/coordinator/campus-setup',
      matchPaths: ['/coordinator/campus-setup', '/admin/campus-setup'],
      icon: 'building',
      section: 'campus-admin',
      mobile: false,
    },
    {
      id: 'coordinator-roster',
      label: 'Roster Import',
      shortLabel: 'Roster',
      to: '/coordinator/roster-import',
      matchPaths: ['/coordinator/roster-import', '/admin/roster-import'],
      icon: 'upload',
      section: 'campus-admin',
      mobile: false,
    },
    {
      id: 'coordinator-qr',
      label: 'QR Sheets',
      shortLabel: 'QR Sheets',
      to: '/coordinator/qr-sheet',
      matchPaths: ['/coordinator/qr-sheet', '/admin/qr-sheet'],
      icon: 'qr',
      section: 'campus-admin',
      mobile: false,
    },
    // Shared
    {
      id: 'coordinator-route',
      label: 'Evacuation Route',
      shortLabel: 'Route',
      to: '/coordinator/route',
      icon: 'route',
      section: 'shared',
      mobile: true,
    },
    {
      id: 'coordinator-settings',
      label: 'Settings',
      shortLabel: 'Settings',
      to: '/settings',
      icon: 'settings',
      section: 'shared',
      mobile: true,
    },
  ],

  [ROLES.ADMIN]: [
    // Live Ops
    {
      id: 'admin-drills',
      label: 'Drill Dashboard',
      shortLabel: 'Drills',
      to: '/coordinator/drills',
      icon: 'drills',
      section: 'live-ops',
      mobile: true,
    },
    {
      id: 'admin-headcount',
      label: 'Headcount Board',
      shortLabel: 'Headcount',
      to: '/headcount',
      matchPaths: ['/headcount', '/coordinator/headcount'],
      icon: 'clipboard',
      section: 'live-ops',
      mobile: true,
    },
    {
      id: 'admin-reports',
      label: 'Drill Reports',
      shortLabel: 'Reports',
      to: '/admin/reports',
      icon: 'chart',
      section: 'live-ops',
      mobile: true,
    },
    // Campus Admin (secondary setup tools — shown in desktop sidebar & Settings on mobile)
    {
      id: 'admin-campus',
      label: 'Campus Setup',
      shortLabel: 'Campus',
      to: '/admin/campus-setup',
      icon: 'building',
      section: 'campus-admin',
      mobile: false,
    },
    {
      id: 'admin-roster',
      label: 'Roster Import',
      shortLabel: 'Roster',
      to: '/admin/roster-import',
      icon: 'upload',
      section: 'campus-admin',
      mobile: false,
    },
    {
      id: 'admin-qr',
      label: 'QR Sheets',
      shortLabel: 'QR Sheets',
      to: '/admin/qr-sheet',
      icon: 'qr',
      section: 'campus-admin',
      mobile: false,
    },
    // Shared
    {
      id: 'admin-route',
      label: 'Evacuation Route',
      shortLabel: 'Route',
      to: '/admin/route',
      icon: 'route',
      section: 'shared',
      mobile: true,
    },
    {
      id: 'admin-settings',
      label: 'Settings',
      shortLabel: 'Settings',
      to: '/settings',
      icon: 'settings',
      section: 'shared',
      mobile: true,
    },
  ],
});

export function normalizePathname(pathname) {
  if (!pathname) return '/';
  const cleaned = String(pathname).replace(/\/+$/, '');
  return cleaned || '/';
}

export function getRoleNavItems(role) {
  return ROLE_NAV_CONFIG[role] || ROLE_NAV_CONFIG[ROLES.STUDENT];
}

/**
 * Groups role navigation items into visual sections when items define a `section`
 * key (e.g., Admin: Live Ops, Campus Admin, Shared); otherwise returns a single
 * unlabeled group.
 *
 * @param {string} role
 * @returns {Array<{ key: string, label: string | null, items: Array<Record<string, any>> }>}
 */
export function getRoleNavSections(role) {
  const items = getRoleNavItems(role);
  const hasSections = items.some((item) => Boolean(item.section));

  if (!hasSections) {
    return [{ key: 'default', label: null, items }];
  }

  const sections = [];
  const sectionMap = new Map();

  for (const item of items) {
    const key = item.section || 'default';
    let group = sectionMap.get(key);
    if (!group) {
      group = {
        key,
        label: NAV_SECTION_LABELS[key] || null,
        items: [],
      };
      sectionMap.set(key, group);
      sections.push(group);
    }
    group.items.push(item);
  }

  return sections;
}

export function getMobileNavItems(role) {
  return getRoleNavItems(role).filter((item) => item.mobile);
}

export function isNavItemActive(item, pathname) {
  const current = normalizePathname(pathname);
  const candidates =
    Array.isArray(item.matchPaths) && item.matchPaths.length > 0
      ? item.matchPaths
      : [item.to];

  return candidates.some((candidate) => {
    const target = normalizePathname(candidate);
    if (item.exact) {
      return current === target;
    }
    return current === target || current.startsWith(`${target}/`);
  });
}

export const HEALTHCARE_ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'COMMUNITY_ADMIN'] as const;

export function resolveHealthcareNav(pathname: string): string {
  if (pathname === '/analytics' || pathname.startsWith('/analytics/')) return 'analytics';
  if (pathname === '/clinical-ops') return 'clinical-ops';
  if (pathname === '/diagnostics') return 'diagnostics';
  if (pathname === '/no-shows') return 'no-shows';
  if (pathname === '/credentials') return 'credentials';
  if (pathname === '/followups') return 'followups';
  if (pathname === '/workforce') return 'workforce';
  return 'overview';
}

function normalizeRoles(role?: string | null, roles?: readonly string[] | null): string[] {
  const raw = roles?.length ? roles : role ? role.split(',') : [];
  return raw.map((r) => r.trim().toUpperCase().replace(/^ROLE_/, '')).filter(Boolean);
}

/** Doctor directory and emergency incidents are open to administrators only. */
export function isHealthcareAdminRole(user: { role?: string | null; roles?: readonly string[] | null }): boolean {
  const userRoles = normalizeRoles(user.role, user.roles);
  return userRoles.some((r) => (HEALTHCARE_ADMIN_ROLES as readonly string[]).includes(r));
}

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isHealthcareAdminRole, resolveHealthcareNav } from '../src/lib/access.ts';

describe('healthcare routing', () => {
  it('resolves known workspace routes and analytics subpaths', () => {
    assert.equal(resolveHealthcareNav('/diagnostics'), 'diagnostics');
    assert.equal(resolveHealthcareNav('/clinical-ops'), 'clinical-ops');
    assert.equal(resolveHealthcareNav('/followups'), 'followups');
    assert.equal(resolveHealthcareNav('/analytics/capacity'), 'analytics');
    assert.equal(resolveHealthcareNav('/unknown-route'), 'overview');
  });
});

describe('isHealthcareAdminRole RBAC', () => {
  it('allows platform and community admin roles', () => {
    assert.equal(isHealthcareAdminRole({ role: 'ROLE_COMMUNITY_ADMIN' }), true);
    assert.equal(isHealthcareAdminRole({ roles: ['DOCTOR', 'SUPER_ADMIN'] }), true);
    assert.equal(isHealthcareAdminRole({ role: 'ADMIN' }), true);
  });

  it('denies non-admin roles including DOCTOR, SOCIETY_ADMIN, and MEMBER', () => {
    assert.equal(isHealthcareAdminRole({ roles: ['DOCTOR'] }), false);
    assert.equal(isHealthcareAdminRole({ roles: ['SOCIETY_ADMIN'] }), false);
    assert.equal(isHealthcareAdminRole({ roles: ['MEMBER'] }), false);
    assert.equal(isHealthcareAdminRole({ role: null, roles: [] }), false);
  });
});

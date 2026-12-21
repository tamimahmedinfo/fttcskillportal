import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_ACTION_IDS,
  ALL_ADMIN_ROLES,
  ALL_SECTION_IDS,
  DEFAULT_ROLE_PERMISSIONS,
  canRoleAccessSection,
  canRolePerformAction,
  cloneDefaultRolePermissions,
  getFirstAllowedSection,
  getRoleLabelBn,
  sanitizeRolePermissionsMatrix,
} from './rbac';

test('default matrix covers all roles and super_admin has full access', () => {
  for (const role of ALL_ADMIN_ROLES) {
    assert.ok(DEFAULT_ROLE_PERMISSIONS[role], `missing config for ${role}`);
  }
  assert.deepEqual(DEFAULT_ROLE_PERMISSIONS.super_admin.sections, ALL_SECTION_IDS);
  assert.deepEqual(DEFAULT_ROLE_PERMISSIONS.super_admin.actions, ALL_ACTION_IDS);
});

test('default role limitations match domain responsibilities', () => {
  assert.equal(canRoleAccessSection(DEFAULT_ROLE_PERMISSIONS, 'accountant', 'finance_advanced'), true);
  assert.equal(canRoleAccessSection(DEFAULT_ROLE_PERMISSIONS, 'accountant', 'system_tools'), false);
  assert.equal(canRolePerformAction(DEFAULT_ROLE_PERMISSIONS, 'accountant', 'manage_payments'), true);
  assert.equal(canRolePerformAction(DEFAULT_ROLE_PERMISSIONS, 'accountant', 'delete_records'), false);

  assert.equal(canRoleAccessSection(DEFAULT_ROLE_PERMISSIONS, 'trainer', 'results'), true);
  assert.equal(canRoleAccessSection(DEFAULT_ROLE_PERMISSIONS, 'trainer', 'staff_hr'), false);
  assert.equal(canRolePerformAction(DEFAULT_ROLE_PERMISSIONS, 'trainer', 'manage_payments'), false);
  assert.equal(canRolePerformAction(DEFAULT_ROLE_PERMISSIONS, 'trainer', 'manage_rbac'), false);

  assert.equal(canRoleAccessSection(DEFAULT_ROLE_PERMISSIONS, 'operator', 'admissions'), true);
  assert.equal(canRoleAccessSection(DEFAULT_ROLE_PERMISSIONS, 'operator', 'site_settings'), false);
  assert.equal(canRolePerformAction(DEFAULT_ROLE_PERMISSIONS, 'operator', 'approve_admission'), true);
  assert.equal(canRolePerformAction(DEFAULT_ROLE_PERMISSIONS, 'operator', 'delete_records'), false);
});

test('sanitizeRolePermissionsMatrix prevents locking out super_admin and strips invalid IDs', () => {
  const sanitized = sanitizeRolePermissionsMatrix({
    super_admin: { sections: [], actions: [] },
    trainer: {
      sections: ['results', 'invalid_section', 'results'],
      actions: ['create_edit', 'bad_action'],
    },
  });

  assert.deepEqual(sanitized.super_admin.sections, ALL_SECTION_IDS);
  assert.deepEqual(sanitized.super_admin.actions, ALL_ACTION_IDS);
  assert.deepEqual(sanitized.trainer.sections, ['results']);
  assert.deepEqual(sanitized.trainer.actions, ['create_edit']);
  // Unspecified roles fall back to defaults
  assert.deepEqual(sanitized.accountant, DEFAULT_ROLE_PERMISSIONS.accountant);
});

test('getFirstAllowedSection returns overview when allowed, first section otherwise, or null when empty', () => {
  const matrix = cloneDefaultRolePermissions();
  assert.equal(getFirstAllowedSection(matrix, 'super_admin'), 'overview');
  assert.equal(getFirstAllowedSection(matrix, 'trainer'), 'overview');

  matrix.trainer = { sections: ['results', 'certificates'], actions: [] };
  assert.equal(getFirstAllowedSection(matrix, 'trainer'), 'results');

  matrix.operator = { sections: [], actions: [] };
  assert.equal(getFirstAllowedSection(matrix, 'operator'), null);
});

test('getRoleLabelBn returns Bengali display names', () => {
  assert.equal(getRoleLabelBn('super_admin'), 'প্রধান অ্যাডমিন');
  assert.equal(getRoleLabelBn('accountant'), 'হিসাবরক্ষক');
  assert.equal(getRoleLabelBn('trainer'), 'প্রশিক্ষক');
  assert.equal(getRoleLabelBn('operator'), 'ডেটা অপারেটর');
});

test('sanitizeRolePermissionsMatrix migrates legacy pre-mail matrices and respects modern opt-outs', () => {
  const migrated = sanitizeRolePermissionsMatrix({
    super_admin: { sections: ['overview', 'tickets'], actions: ['create_edit'] },
    trainer: { sections: ['overview', 'results'], actions: ['create_edit'] },
    accountant: { sections: ['overview', 'finance_advanced'], actions: ['create_edit'] },
    operator: { sections: ['overview', 'admissions'], actions: ['create_edit'] },
  });
  assert.equal(migrated.super_admin.sections.includes('internal_mail'), true);
  assert.equal(migrated.trainer.sections.includes('internal_mail'), true);
  assert.equal(migrated.accountant.sections.includes('internal_mail'), true);
  assert.equal(migrated.operator.sections.includes('internal_mail'), true);

  const modernOptOut = sanitizeRolePermissionsMatrix({
    super_admin: { sections: ['overview', 'internal_mail'], actions: ['create_edit'] },
    trainer: { sections: ['overview', 'results'], actions: ['create_edit'] },
  });
  assert.equal(modernOptOut.trainer.sections.includes('internal_mail'), false);
});

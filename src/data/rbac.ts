import type { AdminRoleType } from '../types.ts';

export type AdminSectionId =
  | 'overview'
  | 'batches'
  | 'admissions'
  | 'student_users'
  | 'admission_results'
  | 'attendance_sheets'
  | 'monthly_registers'
  | 'bulk_docs'
  | 'results'
  | 'id_cards'
  | 'certificates'
  | 'faculty'
  | 'tickets'
  | 'internal_mail'
  | 'sms_payments'
  | 'finance_advanced'
  | 'receipt_hub'
  | 'operations'
  | 'staff_hr'
  | 'extended_hub'
  | 'analytics'
  | 'smart_tools'
  | 'courses_notices'
  | 'jobs'
  | 'system_tools'
  | 'firebase_backend'
  | 'site_settings';

export type AdminActionPermission =
  | 'create_edit'
  | 'delete_records'
  | 'approve_admission'
  | 'manage_payments'
  | 'send_sms_email'
  | 'export_data'
  | 'manage_settings'
  | 'manage_rbac';

export interface RolePermissionConfig {
  sections: AdminSectionId[];
  actions: AdminActionPermission[];
}

export type RolePermissionsMatrix = Record<AdminRoleType, RolePermissionConfig>;

export interface AdminSectionMeta {
  id: AdminSectionId;
  label: string;
  group: 'মূল ও ভর্তি' | 'একাডেমিক ও সনদ' | 'আর্থিক ও HR' | 'যোগাযোগ ও পোর্টাল' | 'সিস্টেম';
  alwaysAllowedForSuperAdmin?: boolean;
}

export interface AdminActionMeta {
  id: AdminActionPermission;
  label: string;
  description: string;
  alwaysAllowedForSuperAdmin?: boolean;
}

export interface RoleMeta {
  id: AdminRoleType;
  labelBn: string;
  labelEn: string;
  description: string;
  badgeClass: string;
}

export const ALL_ADMIN_ROLES: AdminRoleType[] = ['super_admin', 'accountant', 'trainer', 'operator'];

export const ROLE_METADATA: Record<AdminRoleType, RoleMeta> = {
  super_admin: {
    id: 'super_admin',
    labelBn: 'প্রধান অ্যাডমিন',
    labelEn: 'Super Admin',
    description: 'সকল মডিউল, নিরাপত্তা, ব্যাকআপ ও স্টাফ পারমিশনে পূর্ণ নিয়ন্ত্রণ।',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  accountant: {
    id: 'accountant',
    labelBn: 'হিসাবরক্ষক',
    labelEn: 'Accountant',
    description: 'পেমেন্ট, রিকনসিলিয়েশন, বৃত্তি, রিফান্ড, বেতন ও আর্থিক রিপোর্ট।',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
  },
  trainer: {
    id: 'trainer',
    labelBn: 'প্রশিক্ষক',
    labelEn: 'Trainer',
    description: 'ব্যাচ হাজিরা, ভর্তি/কোর্স রেজাল্ট, রুটিন, পরীক্ষা ও সনদপত্র।',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  operator: {
    id: 'operator',
    labelBn: 'ডেটা অপারেটর',
    labelEn: 'Data Operator',
    description: 'ভর্তি আবেদন এন্ট্রি/যাচাই, আইডি কার্ড, টিকেট, নোটিশ ও জব পোর্টাল।',
    badgeClass: 'bg-violet-100 text-violet-900 border-violet-300',
  },
};

export const ADMIN_SECTION_LIST: AdminSectionMeta[] = [
  { id: 'overview', label: 'ওভারভিউ', group: 'মূল ও ভর্তি', alwaysAllowedForSuperAdmin: true },
  { id: 'batches', label: 'ভর্তি ব্যাচ ও ডেটা', group: 'মূল ও ভর্তি' },
  { id: 'admissions', label: 'ভর্তি আবেদন', group: 'মূল ও ভর্তি' },
  { id: 'student_users', label: 'স্টুডেন্ট অ্যাকাউন্ট / ইউজার', group: 'মূল ও ভর্তি' },
  { id: 'admission_results', label: 'ভর্তি পরীক্ষার রেজাল্ট', group: 'মূল ও ভর্তি' },
  { id: 'attendance_sheets', label: 'হাজিরা শীট জেনারেটর', group: 'একাডেমিক ও সনদ' },
  { id: 'monthly_registers', label: '৩ মাসের হাজিরা ও রেজিস্টার', group: 'একাডেমিক ও সনদ' },
  { id: 'bulk_docs', label: 'বাল্ক ডকুমেন্ট ও ব্যাচ প্রিন্ট', group: 'একাডেমিক ও সনদ' },
  { id: 'results', label: 'কোর্স মার্ক ও রেজাল্ট', group: 'একাডেমিক ও সনদ' },
  { id: 'id_cards', label: 'আইডি কার্ড জেনারেটর', group: 'একাডেমিক ও সনদ' },
  { id: 'certificates', label: 'সনদপত্র (Certificates)', group: 'একাডেমিক ও সনদ' },
  { id: 'operations', label: 'রুটিন, পরীক্ষা ও মতামত', group: 'একাডেমিক ও সনদ' },
  { id: 'extended_hub', label: 'হাজিরা+, ইভেন্ট ও অ্যালামনাই', group: 'একাডেমিক ও সনদ' },
  { id: 'sms_payments', label: 'SMS ও পেমেন্ট', group: 'আর্থিক ও HR' },
  { id: 'finance_advanced', label: 'আয়-ব্যয়, বৃত্তি ও রিসিট', group: 'আর্থিক ও HR' },
  { id: 'receipt_hub', label: 'রশিদ ও ভাউচার জেনারেটর', group: 'আর্থিক ও HR' },
  { id: 'staff_hr', label: 'স্টাফ হাজিরা ও বেতন', group: 'আর্থিক ও HR' },
  { id: 'faculty', label: 'প্রশিক্ষক ও স্টাফ ডিরেক্টরি', group: 'আর্থিক ও HR' },
  { id: 'tickets', label: 'হেল্পডেস্ক টিকেট', group: 'যোগাযোগ ও পোর্টাল' },
  { id: 'internal_mail', label: 'অভ্যন্তরীণ মেইল ও ইনবক্স', group: 'যোগাযোগ ও পোর্টাল' },
  { id: 'courses_notices', label: 'কোর্স / ট্রেড ও নোটিশ', group: 'যোগাযোগ ও পোর্টাল' },
  { id: 'jobs', label: 'জব পোর্টাল ও সার্কুলার', group: 'যোগাযোগ ও পোর্টাল' },
  { id: 'analytics', label: 'অ্যানালিটিক্স ও রিপোর্ট', group: 'সিস্টেম' },
  { id: 'smart_tools', label: 'স্মার্ট টুলস ও সিট প্ল্যান', group: 'সিস্টেম', alwaysAllowedForSuperAdmin: true },
  { id: 'system_tools', label: 'ব্যাকআপ, ইমপোর্ট ও RBAC', group: 'সিস্টেম', alwaysAllowedForSuperAdmin: true },
  { id: 'firebase_backend', label: 'Firebase ক্লাউড ব্যাকএন্ড', group: 'সিস্টেম', alwaysAllowedForSuperAdmin: true },
  { id: 'site_settings', label: 'লোগো, তথ্য ও স্বাক্ষর', group: 'সিস্টেম' },
];

export const ADMIN_ACTION_LIST: AdminActionMeta[] = [
  {
    id: 'create_edit',
    label: 'তৈরি ও সম্পাদনা',
    description: 'নতুন রেকর্ড যুক্ত এবং অনুমোদিত মডিউলের তথ্য পরিবর্তন করতে পারবে।',
  },
  {
    id: 'delete_records',
    label: 'রেকর্ড মুছে ফেলা',
    description: 'আবেদন, ব্যাচ, কোর্স, ফলাফল, সনদ, নোটিশ ইত্যাদি স্থায়ীভাবে মুছতে পারবে।',
  },
  {
    id: 'approve_admission',
    label: 'ভর্তি নির্বাচন ও বাল্ক আপডেট',
    description: 'আবেদনকারীকে নির্বাচিত/বাতিল এবং একসাথে একাধিক আবেদন আপডেট করতে পারবে।',
  },
  {
    id: 'manage_payments',
    label: 'পেমেন্ট, রিকনসাইল ও রিফান্ড',
    description: 'পেমেন্ট নিশ্চিত, যাচাই (reconcile), বৃত্তি/মওকুফ ও রিফান্ড অনুমোদন করতে পারবে।',
  },
  {
    id: 'send_sms_email',
    label: 'SMS ও ইমেইল প্রেরণ',
    description: 'ম্যানুয়াল বা বাল্ক SMS ও ইমেইল নোটিফিকেশন পাঠাতে পারবে।',
  },
  {
    id: 'export_data',
    label: 'CSV / রিপোর্ট এক্সপোর্ট',
    description: 'তালিকা ডাউনলোড ও CSV এক্সপোর্ট করতে পারবে।',
  },
  {
    id: 'manage_settings',
    label: 'প্রতিষ্ঠান ও কনফিগ সেটিংস',
    description: 'লোগো, স্বাক্ষর, হেডার, PDF টেমপ্লেট ও SMS অটোমেশন সেটিংস বদলাতে পারবে।',
  },
  {
    id: 'manage_rbac',
    label: 'ইউজার রোল ও নিরাপত্তা',
    description: 'স্টাফ অ্যাকাউন্ট, রোল পারমিশন ম্যাট্রিক্স, ব্যাকআপ ও ২FA নিয়ন্ত্রণ করতে পারবে।',
    alwaysAllowedForSuperAdmin: true,
  },
];

export const ALL_SECTION_IDS: AdminSectionId[] = ADMIN_SECTION_LIST.map((s) => s.id);
export const ALL_ACTION_IDS: AdminActionPermission[] = ADMIN_ACTION_LIST.map((a) => a.id);

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionsMatrix = {
  super_admin: {
    sections: [...ALL_SECTION_IDS],
    actions: [...ALL_ACTION_IDS],
  },
  accountant: {
    sections: [
      'overview',
      'admissions',
      'bulk_docs',
      'sms_payments',
      'finance_advanced',
      'receipt_hub',
      'staff_hr',
      'monthly_registers',
      'internal_mail',
      'analytics',
    ],
    actions: ['create_edit', 'manage_payments', 'export_data'],
  },
  trainer: {
    sections: [
      'overview',
      'batches',
      'attendance_sheets',
      'monthly_registers',
      'bulk_docs',
      'admission_results',
      'results',
      'id_cards',
      'certificates',
      'operations',
      'receipt_hub',
      'extended_hub',
      'internal_mail',
    ],
    actions: ['create_edit', 'export_data'],
  },
  operator: {
    sections: [
      'overview',
      'batches',
      'admissions',
      'student_users',
      'attendance_sheets',
      'monthly_registers',
      'bulk_docs',
      'id_cards',
      'receipt_hub',
      'tickets',
      'internal_mail',
      'courses_notices',
      'jobs',
      'extended_hub',
      'smart_tools',
    ],
    actions: ['create_edit', 'approve_admission', 'send_sms_email', 'export_data'],
  },
};

export function cloneDefaultRolePermissions(): RolePermissionsMatrix {
  return {
    super_admin: {
      sections: [...DEFAULT_ROLE_PERMISSIONS.super_admin.sections],
      actions: [...DEFAULT_ROLE_PERMISSIONS.super_admin.actions],
    },
    accountant: {
      sections: [...DEFAULT_ROLE_PERMISSIONS.accountant.sections],
      actions: [...DEFAULT_ROLE_PERMISSIONS.accountant.actions],
    },
    trainer: {
      sections: [...DEFAULT_ROLE_PERMISSIONS.trainer.sections],
      actions: [...DEFAULT_ROLE_PERMISSIONS.trainer.actions],
    },
    operator: {
      sections: [...DEFAULT_ROLE_PERMISSIONS.operator.sections],
      actions: [...DEFAULT_ROLE_PERMISSIONS.operator.actions],
    },
  };
}

const VALID_SECTION_SET = new Set<string>(ALL_SECTION_IDS);
const VALID_ACTION_SET = new Set<string>(ALL_ACTION_IDS);

export function sanitizeRolePermissionsMatrix(input: unknown): RolePermissionsMatrix {
  const defaults = cloneDefaultRolePermissions();
  if (!input || typeof input !== 'object') {
    return defaults;
  }
  const source = input as Partial<Record<AdminRoleType, Partial<RolePermissionConfig>>>;
  const result = cloneDefaultRolePermissions();
  const rawSuperSections = source.super_admin?.sections;
  const isLegacyPreMailMatrix =
    Array.isArray(rawSuperSections) &&
    rawSuperSections.length > 0 &&
    !rawSuperSections.includes('internal_mail');
  const isLegacyPreBulkDocsMatrix =
    Array.isArray(rawSuperSections) &&
    rawSuperSections.length > 0 &&
    !rawSuperSections.includes('bulk_docs');
  const isLegacyPreStudentUsersMatrix =
    Array.isArray(rawSuperSections) &&
    rawSuperSections.length > 0 &&
    !rawSuperSections.includes('student_users');

  for (const role of ALL_ADMIN_ROLES) {
    if (role === 'super_admin') {
      // Super admin always keeps full access to prevent permanent lockout
      result.super_admin = {
        sections: [...ALL_SECTION_IDS],
        actions: [...ALL_ACTION_IDS],
      };
      continue;
    }
    const rawRoleCfg = source[role];
    if (!rawRoleCfg || typeof rawRoleCfg !== 'object') {
      continue;
    }
    const rawSections = Array.isArray(rawRoleCfg.sections) ? rawRoleCfg.sections : defaults[role].sections;
    const rawActions = Array.isArray(rawRoleCfg.actions) ? rawRoleCfg.actions : defaults[role].actions;

    const cleanSections = Array.from(
      new Set(rawSections.filter((s): s is AdminSectionId => typeof s === 'string' && VALID_SECTION_SET.has(s)))
    );
    if (isLegacyPreMailMatrix && !cleanSections.includes('internal_mail')) {
      cleanSections.push('internal_mail');
    }
    if (
      isLegacyPreBulkDocsMatrix &&
      defaults[role].sections.includes('bulk_docs') &&
      !cleanSections.includes('bulk_docs')
    ) {
      cleanSections.push('bulk_docs');
    }
    if (
      isLegacyPreStudentUsersMatrix &&
      defaults[role].sections.includes('student_users') &&
      !cleanSections.includes('student_users')
    ) {
      cleanSections.push('student_users');
    }
    const cleanActions = Array.from(
      new Set(rawActions.filter((a): a is AdminActionPermission => typeof a === 'string' && VALID_ACTION_SET.has(a)))
    );

    result[role] = {
      sections: cleanSections,
      actions: cleanActions,
    };
  }

  return result;
}

export function canRoleAccessSection(
  matrix: RolePermissionsMatrix | null | undefined,
  role: AdminRoleType | null | undefined,
  section: AdminSectionId
): boolean {
  const safeRole: AdminRoleType = role && ALL_ADMIN_ROLES.includes(role) ? role : 'operator';
  if (safeRole === 'super_admin') return true;
  const resolved = matrix ? matrix[safeRole] : DEFAULT_ROLE_PERMISSIONS[safeRole];
  if (!resolved) return false;
  return resolved.sections.includes(section);
}

export function canRolePerformAction(
  matrix: RolePermissionsMatrix | null | undefined,
  role: AdminRoleType | null | undefined,
  action: AdminActionPermission
): boolean {
  const safeRole: AdminRoleType = role && ALL_ADMIN_ROLES.includes(role) ? role : 'operator';
  if (safeRole === 'super_admin') return true;
  const resolved = matrix ? matrix[safeRole] : DEFAULT_ROLE_PERMISSIONS[safeRole];
  if (!resolved) return false;
  return resolved.actions.includes(action);
}

export function getFirstAllowedSection(
  matrix: RolePermissionsMatrix | null | undefined,
  role: AdminRoleType | null | undefined
): AdminSectionId | null {
  const safeRole: AdminRoleType = role && ALL_ADMIN_ROLES.includes(role) ? role : 'operator';
  if (safeRole === 'super_admin') return 'overview';
  const resolved = matrix ? matrix[safeRole] : DEFAULT_ROLE_PERMISSIONS[safeRole];
  if (!resolved || resolved.sections.length === 0) return null;
  if (resolved.sections.includes('overview')) return 'overview';
  return resolved.sections[0];
}

export function getRoleLabelBn(role: AdminRoleType | null | undefined): string {
  if (!role || !ROLE_METADATA[role]) return 'অ্যাডমিন';
  return ROLE_METADATA[role].labelBn;
}

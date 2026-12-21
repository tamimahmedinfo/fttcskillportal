import type {
  FacultyEducationEntry,
  FacultyExperienceEntry,
  FacultyMember,
  FacultySocialLinks,
  PublicFacultyMember,
} from '../types.ts';

export interface SanitizedFacultyRichProfile {
  bio?: string;
  qualification?: string;
  specialization?: string;
  officeRoom?: string;
  officeHours?: string;
  skills?: string[];
  certifications?: string[];
  educationHistory?: FacultyEducationEntry[];
  experienceHistory?: FacultyExperienceEntry[];
  achievements?: string[];
  languages?: string[];
  researchOrProjects?: string;
  socialLinks?: FacultySocialLinks;
  showContactPublic?: boolean;
  phone?: string;
  email?: string;
}

export function sanitizeExternalUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    return parsed.toString().slice(0, 300);
  } catch {
    return undefined;
  }
}

export function sanitizeStringList(value: unknown, maxItems = 15, maxLen = 120): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const cleaned = String(item ?? '').trim().slice(0, maxLen);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function sanitizeEducationHistory(value: unknown): FacultyEducationEntry[] {
  if (!Array.isArray(value)) return [];
  const out: FacultyEducationEntry[] = [];
  for (const row of value) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const degree = String(r.degree ?? '').trim().slice(0, 140);
    const institution = String(r.institution ?? '').trim().slice(0, 180);
    if (!degree && !institution) continue;
    out.push({
      degree,
      institution,
      year: String(r.year ?? '').trim().slice(0, 20) || undefined,
      result: String(r.result ?? '').trim().slice(0, 40) || undefined,
    });
    if (out.length >= 10) break;
  }
  return out;
}

export function sanitizeExperienceHistory(value: unknown): FacultyExperienceEntry[] {
  if (!Array.isArray(value)) return [];
  const out: FacultyExperienceEntry[] = [];
  for (const row of value) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const role = String(r.role ?? '').trim().slice(0, 140);
    const organization = String(r.organization ?? '').trim().slice(0, 180);
    if (!role && !organization) continue;
    out.push({
      role,
      organization,
      duration: String(r.duration ?? '').trim().slice(0, 60) || undefined,
      summary: String(r.summary ?? '').trim().slice(0, 400) || undefined,
    });
    if (out.length >= 10) break;
  }
  return out;
}

export function sanitizeSocialLinks(value: unknown): FacultySocialLinks | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const r = value as Record<string, unknown>;
  const links: FacultySocialLinks = {
    linkedin: sanitizeExternalUrl(r.linkedin),
    facebook: sanitizeExternalUrl(r.facebook),
    portfolio: sanitizeExternalUrl(r.portfolio),
    youtube: sanitizeExternalUrl(r.youtube),
  };
  const hasAny = Boolean(links.linkedin || links.facebook || links.portfolio || links.youtube);
  return hasAny ? links : undefined;
}

export function sanitizeFacultyRichProfilePatch(body: unknown): SanitizedFacultyRichProfile {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const patch: SanitizedFacultyRichProfile = {};

  if (b.bio !== undefined) patch.bio = String(b.bio ?? '').trim().slice(0, 1200);
  if (b.qualification !== undefined) {
    patch.qualification = String(b.qualification ?? '').trim().slice(0, 260);
  }
  if (b.specialization !== undefined) {
    patch.specialization = String(b.specialization ?? '').trim().slice(0, 240);
  }
  if (b.officeRoom !== undefined) {
    patch.officeRoom = String(b.officeRoom ?? '').trim().slice(0, 120);
  }
  if (b.officeHours !== undefined) {
    patch.officeHours = String(b.officeHours ?? '').trim().slice(0, 160);
  }
  if (b.skills !== undefined) patch.skills = sanitizeStringList(b.skills, 20, 60);
  if (b.certifications !== undefined) {
    patch.certifications = sanitizeStringList(b.certifications, 15, 160);
  }
  if (b.educationHistory !== undefined) {
    patch.educationHistory = sanitizeEducationHistory(b.educationHistory);
  }
  if (b.experienceHistory !== undefined) {
    patch.experienceHistory = sanitizeExperienceHistory(b.experienceHistory);
  }
  if (b.achievements !== undefined) {
    patch.achievements = sanitizeStringList(b.achievements, 15, 200);
  }
  if (b.languages !== undefined) patch.languages = sanitizeStringList(b.languages, 10, 50);
  if (b.researchOrProjects !== undefined) {
    patch.researchOrProjects = String(b.researchOrProjects ?? '').trim().slice(0, 1500);
  }
  if (b.socialLinks !== undefined) patch.socialLinks = sanitizeSocialLinks(b.socialLinks);
  if (typeof b.showContactPublic === 'boolean') {
    patch.showContactPublic = b.showContactPublic;
  }
  if (b.phone !== undefined) {
    patch.phone = String(b.phone ?? '').replace(/[^0-9]/g, '').slice(0, 15);
  }
  if (b.email !== undefined) {
    patch.email = String(b.email ?? '').trim().slice(0, 160);
  }
  return patch;
}

export function normalizeAssignedCourseIds(
  courseId?: string,
  assignedCourseIds?: unknown
): string[] {
  const rawList = Array.isArray(assignedCourseIds) ? assignedCourseIds : [];
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (val: unknown) => {
    const cleaned = String(val ?? '').trim();
    if (!cleaned || seen.has(cleaned)) return;
    seen.add(cleaned);
    out.push(cleaned);
  };
  for (const item of rawList) add(item);
  if (courseId) add(courseId);
  return out;
}

export function doesRecordMatchTrainerScope(
  record: {
    courseId?: string;
    courseName?: string;
    batchId?: string;
    trade?: string;
  },
  allowedCourseIds: string[],
  allowedCourseTitles: string[],
  allowedBatchIds: string[] = []
): boolean {
  if (allowedCourseIds.length === 0 && allowedCourseTitles.length === 0) {
    return false;
  }
  const normalizedIds = new Set(allowedCourseIds.map((id) => id.trim().toLowerCase()).filter(Boolean));
  const normalizedTitles = new Set(
    allowedCourseTitles.map((t) => t.trim().toLowerCase()).filter(Boolean)
  );
  const normalizedBatches = new Set(
    allowedBatchIds.map((b) => b.trim().toLowerCase()).filter(Boolean)
  );

  if (record.batchId && normalizedBatches.has(record.batchId.trim().toLowerCase())) {
    return true;
  }
  if (record.courseId && normalizedIds.has(record.courseId.trim().toLowerCase())) {
    return true;
  }
  const recName = (record.courseName || record.trade || '').trim().toLowerCase();
  if (recName && normalizedTitles.has(recName)) {
    return true;
  }
  return false;
}

export function toPublicFacultyMember(f: FacultyMember): PublicFacultyMember {
  return {
    id: f.id,
    employeeId: f.employeeId,
    nameBn: f.nameBn,
    nameEn: f.nameEn,
    designation: f.designation,
    department: f.department,
    courseId: f.courseId,
    assignedCourseIds: normalizeAssignedCourseIds(f.courseId, f.assignedCourseIds),
    qualification: f.qualification,
    joiningDate: f.joiningDate,
    officeRoom: f.officeRoom,
    officeHours: f.officeHours,
    specialization: f.specialization,
    skills: f.skills || [],
    certifications: f.certifications || [],
    educationHistory: f.educationHistory || [],
    experienceHistory: f.experienceHistory || [],
    achievements: f.achievements || [],
    languages: f.languages || [],
    researchOrProjects: f.researchOrProjects,
    socialLinks: f.socialLinks,
    publicPhone: f.showContactPublic && f.phone ? f.phone : undefined,
    publicEmail: f.showContactPublic && f.email ? f.email : undefined,
    photoData: f.photoData,
    bio: f.bio,
    status: f.status,
    updatedAt: f.updatedAt,
  };
}

export function getFacultyProfileRichnessCount(
  f: Pick<
    PublicFacultyMember,
    'skills' | 'certifications' | 'educationHistory' | 'experienceHistory' | 'achievements'
  >
): number {
  return (
    (f.skills?.length || 0) +
    (f.certifications?.length || 0) +
    (f.educationHistory?.length || 0) +
    (f.experienceHistory?.length || 0) +
    (f.achievements?.length || 0)
  );
}

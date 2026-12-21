import { useEffect, useState } from 'react';
import type {
  ApplicationRecord,
  CertificateRecord,
  JobApplication,
  PaymentRecord,
  SmsNotificationRecord,
  StudentProfile,
  StudentProfileActivityResponse,
} from '../types';

interface StudentSessionState {
  token: string;
  profile: StudentProfile | null;
  applications: ApplicationRecord[];
  jobApplications: JobApplication[];
  certificates: CertificateRecord[];
  payments: PaymentRecord[];
  loading: boolean;
}

// Keep auth token strictly in JS memory across SPA navigation (never localStorage/sessionStorage)
let memoryState: StudentSessionState = {
  token: '',
  profile: null,
  applications: [],
  jobApplications: [],
  certificates: [],
  payments: [],
  loading: false,
};

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function setSessionState(partial: Partial<StudentSessionState>) {
  memoryState = { ...memoryState, ...partial };
  notifyListeners();
}

export function getStudentAuthToken(): string {
  return memoryState.token;
}

export function getActiveStudentProfile(): StudentProfile | null {
  return memoryState.profile;
}

export interface ProfileReadiness {
  percent: number;
  completedCount: number;
  totalCount: number;
  missingForAdmission: string[];
  missingForJob: string[];
}

export function computeProfileCompleteness(profile: StudentProfile | null): ProfileReadiness {
  if (!profile) {
    return {
      percent: 0,
      completedCount: 0,
      totalCount: 12,
      missingForAdmission: ['প্রোফাইল লগইন প্রয়োজন'],
      missingForJob: ['প্রোফাইল লগইন প্রয়োজন'],
    };
  }

  const checkpoints: Array<[string, boolean]> = [
    ['বাংলা নাম', Boolean(profile.nameBn?.trim())],
    ['ইংরেজি নাম', Boolean(profile.nameEn?.trim())],
    ['পিতা ও মাতার নাম', Boolean(profile.fatherNameBn?.trim() && profile.motherNameBn?.trim())],
    ['জন্ম তারিখ', Boolean(profile.dob?.trim())],
    ['NID নম্বর', Boolean(profile.nid?.trim())],
    ['অভিভাবকের মোবাইল', Boolean(profile.guardianMobile && profile.guardianMobile.length === 11)],
    ['বর্তমান ঠিকানা', Boolean(profile.district && profile.upazila && profile.area)],
    ['শিক্ষাগত যোগ্যতা', Boolean(profile.education?.trim())],
    ['SSC / একাডেমিক তথ্য', Boolean(profile.ssc?.examination)],
    ['পাসপোর্ট ছবি', Boolean(profile.photoData)],
    ['প্রার্থীর স্বাক্ষর', Boolean(profile.signatureData)],
    ['দক্ষতা / অভিজ্ঞতা তথ্য', Boolean(profile.skillsSummary?.trim() || (profile.jobExperiences && profile.jobExperiences.length > 0))],
  ];

  const completedCount = checkpoints.filter(([, ok]) => ok).length;
  const percent = Math.round((completedCount / checkpoints.length) * 100);

  const missingForAdmission: string[] = [];
  if (!profile.nameBn?.trim()) missingForAdmission.push('বাংলা নাম');
  if (!profile.nameEn?.trim()) missingForAdmission.push('ইংরেজি নাম');
  if (!profile.dob?.trim()) missingForAdmission.push('জন্ম তারিখ');
  if (!profile.nid?.trim()) missingForAdmission.push('NID নম্বর');
  if (!profile.fatherNameBn?.trim()) missingForAdmission.push('পিতার নাম');
  if (!profile.motherNameBn?.trim()) missingForAdmission.push('মাতার নাম');
  if (!profile.guardianMobile || profile.guardianMobile.length !== 11) {
    missingForAdmission.push('অভিভাবকের ১১ ডিজিটের মোবাইল');
  }
  if (!profile.district || !profile.upazila || !profile.area) missingForAdmission.push('বর্তমান ঠিকানা');
  if (!profile.education?.trim()) missingForAdmission.push('শিক্ষাগত যোগ্যতা');
  if (!profile.signatureData) missingForAdmission.push('প্রার্থীর স্বাক্ষর');

  const missingForJob: string[] = [];
  if (!profile.nameEn?.trim() && !profile.nameBn?.trim()) missingForJob.push('পূর্ণ নাম');
  if (!profile.mobile || profile.mobile.length !== 11) missingForJob.push('মোবাইল নম্বর');
  if (!profile.photoData) missingForJob.push('পাসপোর্ট ছবি');
  if (!profile.signatureData) missingForJob.push('প্রার্থীর স্বাক্ষর');

  return {
    percent,
    completedCount,
    totalCount: checkpoints.length,
    missingForAdmission,
    missingForJob,
  };
}

function applyActivityResponse(
  data: Partial<StudentProfileActivityResponse> & { token?: string }
) {
  setSessionState({
    ...(data.token ? { token: data.token } : {}),
    profile: data.profile ?? memoryState.profile,
    applications: Array.isArray(data.applications) ? data.applications : memoryState.applications,
    jobApplications: Array.isArray(data.jobApplications)
      ? data.jobApplications
      : memoryState.jobApplications,
    certificates: Array.isArray(data.certificates) ? data.certificates : memoryState.certificates,
    payments: Array.isArray(data.payments) ? data.payments : memoryState.payments,
  });
}

export async function loginStudentAccount(
  mobile: string,
  password: string
): Promise<{ status: string; message?: string }> {
  setSessionState({ loading: true });
  try {
    const res = await fetch('/api/student/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile, password }),
    });
    const data = (await res.json()) as Partial<StudentProfileActivityResponse> & {
      status: string;
      token?: string;
      message?: string;
    };
    if (res.ok && data.status === 'success' && data.token && data.profile) {
      applyActivityResponse(data);
      return { status: 'success' };
    }
    return { status: 'error', message: data.message || 'লগইন ব্যর্থ হয়েছে।' };
  } catch {
    return { status: 'error', message: 'নেটওয়ার্ক সমস্যা, আবার চেষ্টা করুন।' };
  } finally {
    setSessionState({ loading: false });
  }
}

export async function registerStudentAccount(payload: {
  mobile: string;
  password: string;
  nameBn: string;
  nameEn?: string;
  email?: string;
  importRef?: string;
}): Promise<{ status: string; message?: string }> {
  setSessionState({ loading: true });
  try {
    const res = await fetch('/api/student/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as Partial<StudentProfileActivityResponse> & {
      status: string;
      token?: string;
      message?: string;
    };
    if (res.ok && data.status === 'success' && data.token && data.profile) {
      applyActivityResponse(data);
      return { status: 'success' };
    }
    return { status: data.status || 'error', message: data.message || 'প্রোফাইল তৈরি করা যায়নি।' };
  } catch {
    return { status: 'error', message: 'নেটওয়ার্ক সমস্যা, আবার চেষ্টা করুন।' };
  } finally {
    setSessionState({ loading: false });
  }
}

export async function refreshStudentProfile(): Promise<boolean> {
  if (!memoryState.token) return false;
  setSessionState({ loading: true });
  try {
    const res = await fetch('/api/student/profile', {
      headers: { Authorization: `Bearer ${memoryState.token}` },
    });
    if (!res.ok) {
      if (res.status === 401) {
        logoutStudentAccount();
      }
      return false;
    }
    const data = (await res.json()) as Partial<StudentProfileActivityResponse> & {
      status: string;
    };
    if (data.status === 'success' && data.profile) {
      applyActivityResponse(data);
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    setSessionState({ loading: false });
  }
}

export async function saveStudentProfile(
  updates: Partial<StudentProfile> & { importRef?: string }
): Promise<{ status: string; message?: string }> {
  if (!memoryState.token) {
    return { status: 'error', message: 'অনুগ্রহ করে পুনরায় লগইন করুন।' };
  }
  try {
    const res = await fetch('/api/student/profile', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memoryState.token}`,
      },
      body: JSON.stringify(updates),
    });
    const data = (await res.json()) as Partial<StudentProfileActivityResponse> & {
      status: string;
      message?: string;
    };
    if (res.ok && data.status === 'success' && data.profile) {
      applyActivityResponse(data);
      return { status: 'success' };
    }
    return { status: 'error', message: data.message || 'তথ্য সংরক্ষণ করা যায়নি।' };
  } catch {
    return { status: 'error', message: 'নেটওয়ার্ক সমস্যা, আবার চেষ্টা করুন।' };
  }
}

export async function applyCourseDirectlyFromProfile(payload: {
  courseId: string;
  batchId?: string;
  shift?: string;
  declarationAccepted: boolean;
}): Promise<{
  status: string;
  message?: string;
  refNo?: string;
  suggestedFee?: number;
  autoSms?: SmsNotificationRecord | null;
}> {
  if (!memoryState.token) {
    return { status: 'error', message: 'প্রথমে প্রোফাইলে লগইন করুন।' };
  }
  try {
    const res = await fetch('/api/student/profile/apply-course', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memoryState.token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as Partial<StudentProfileActivityResponse> & {
      status: string;
      message?: string;
      refNo?: string;
      suggestedFee?: number;
      autoSms?: SmsNotificationRecord | null;
    };
    if (res.ok && data.status === 'success' && data.profile) {
      applyActivityResponse(data);
      return {
        status: 'success',
        refNo: data.refNo,
        suggestedFee: data.suggestedFee,
        autoSms: data.autoSms,
      };
    }
    return { status: data.status || 'error', message: data.message || 'আবেদন জমা দেওয়া যায়নি।' };
  } catch {
    return { status: 'error', message: 'নেটওয়ার্ক সমস্যা, আবার চেষ্টা করুন।' };
  }
}

export async function applyJobDirectlyFromProfile(payload: {
  jobId: string;
  notes?: string;
  declarationAccepted: boolean;
}): Promise<{
  status: string;
  message?: string;
  application?: JobApplication;
}> {
  if (!memoryState.token) {
    return { status: 'error', message: 'প্রথমে প্রোফাইলে লগইন করুন।' };
  }
  try {
    const res = await fetch('/api/student/profile/apply-job', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memoryState.token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as Partial<StudentProfileActivityResponse> & {
      status: string;
      message?: string;
      application?: JobApplication;
    };
    if (res.ok && data.status === 'success' && data.profile) {
      applyActivityResponse(data);
      return { status: 'success', application: data.application };
    }
    return { status: data.status || 'error', message: data.message || 'চাকরির আবেদন জমা দেওয়া যায়নি।' };
  } catch {
    return { status: 'error', message: 'নেটওয়ার্ক সমস্যা, আবার চেষ্টা করুন।' };
  }
}

export function logoutStudentAccount() {
  setSessionState({
    token: '',
    profile: null,
    applications: [],
    jobApplications: [],
    certificates: [],
    payments: [],
    loading: false,
  });
}

export function useStudentSession() {
  const [state, setState] = useState<StudentSessionState>(() => memoryState);

  useEffect(() => {
    const listener = () => setState({ ...memoryState });
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const readiness = computeProfileCompleteness(state.profile);

  return {
    ...state,
    isLoggedIn: Boolean(state.token && state.profile),
    readiness,
    login: loginStudentAccount,
    register: registerStudentAccount,
    refresh: refreshStudentProfile,
    saveProfile: saveStudentProfile,
    applyCourseFromProfile: applyCourseDirectlyFromProfile,
    applyJobFromProfile: applyJobDirectlyFromProfile,
    logout: logoutStudentAccount,
  };
}

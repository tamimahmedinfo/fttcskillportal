import { useCallback, useEffect, useRef, useState } from 'react';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import {
  applyCloudDiffBatch,
  buildAdminAutoSyncCollections,
  syncSiteSettingsToCloud,
  type CloudCollectionKey,
} from './firebaseBackend';
import type {
  AdmissionBatch,
  AdmissionExamResultRecord,
  ApplicationRecord,
  CertificateRecord,
  ClassRoutineItem,
  CourseItem,
  EventCalendarItem,
  ExamScheduleItem,
  FacultyMember,
  JobApplication,
  JobCircularRecord,
  JobPosting,
  NoticeItem,
  PaymentRecord,
  SiteSettings,
  StudentMarkRecord,
  SupportTicket,
} from '../types';

export interface AutoSyncDashboardSnapshot {
  applications?: ApplicationRecord[];
  courses?: CourseItem[];
  batches?: AdmissionBatch[];
  notices?: NoticeItem[];
  jobs?: JobPosting[];
  jobCirculars?: JobCircularRecord[];
  jobApplications?: JobApplication[];
  certificates?: CertificateRecord[];
  faculty?: FacultyMember[];
  tickets?: SupportTicket[];
  marks?: StudentMarkRecord[];
  admissionResults?: AdmissionExamResultRecord[];
  payments?: PaymentRecord[];
  settings?: SiteSettings;
}

export type AutoSyncStatus =
  | 'disconnected'
  | 'paused'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'error';

const AUTO_SYNC_PREF_KEY = 'fenchuganjttc:auto-cloud-sync-enabled';
export const AUTO_SYNC_PREF_EVENT = 'fenchuganjttc:auto-cloud-sync-pref';

export function getAutoSyncEnabled(): boolean {
  try {
    const raw = localStorage.getItem(AUTO_SYNC_PREF_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function setAutoSyncEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_SYNC_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(AUTO_SYNC_PREF_EVENT, { detail: enabled }));
}

function stableHash(value: unknown): string {
  const skip = new Set(['updatedAt', 'createdAtServer']);
  const normalize = (v: unknown): unknown => {
    if (v === null || v === undefined) return null;
    if (typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(normalize);
    const obj = v as Record<string, unknown>;
    // Ignore Firestore FieldValue sentinels like serverTimestamp()
    if ('_methodName' in obj) return null;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      if (skip.has(key)) continue;
      out[key] = normalize(obj[key]);
    }
    return out;
  };
  try {
    const str = JSON.stringify(normalize(value));
    // Fast FNV-1a 32-bit hash + length suffix
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `${(h >>> 0).toString(36)}_${str.length}`;
  } catch {
    return String(Date.now());
  }
}

function hashSettings(settings: SiteSettings): string {
  const compact: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(settings)) {
    if (typeof v === 'string' && /^data:/i.test(v)) continue;
    compact[k] = typeof v === 'string' ? v.slice(0, 500) : v;
  }
  return stableHash(compact);
}

interface UseAdminAutoCloudSyncArgs {
  token: string | null;
  data: AutoSyncDashboardSnapshot | null;
  firebaseUid: string | null;
  isCloudAdmin: boolean;
}

export interface UseAdminAutoCloudSyncResult {
  enabled: boolean;
  status: AutoSyncStatus;
  lastSyncedAt: string | null;
  lastSyncedOps: number;
  lastError: string | null;
  setEnabled: (next: boolean) => void;
  triggerSyncNow: () => Promise<void>;
  markSettingsSynced: (settings: SiteSettings) => void;
}

export function useAdminAutoCloudSync({
  token,
  data,
  firebaseUid,
  isCloudAdmin,
}: UseAdminAutoCloudSyncArgs): UseAdminAutoCloudSyncResult {
  const [enabled, setEnabledState] = useState<boolean>(() => getAutoSyncEnabled());
  const [status, setStatus] = useState<AutoSyncStatus>('disconnected');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncedOps, setLastSyncedOps] = useState<number>(0);
  const [lastError, setLastError] = useState<string | null>(null);

  const syncedDocHashesRef = useRef<Map<string, string>>(new Map());
  const syncedIdsByColRef = useRef<Map<CloudCollectionKey, Set<string>>>(new Map());
  const syncedSettingsHashRef = useRef<string | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const queuedRef = useRef<boolean>(false);
  const extraFetchedRef = useRef<boolean>(false);
  const latestDataRef = useRef<AutoSyncDashboardSnapshot | null>(data);
  const latestTokenRef = useRef<string | null>(token);

  latestDataRef.current = data;
  latestTokenRef.current = token;

  useEffect(() => {
    const onPrefChange = (ev: Event) => {
      const custom = ev as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') {
        setEnabledState(custom.detail);
      } else {
        setEnabledState(getAutoSyncEnabled());
      }
    };
    window.addEventListener(AUTO_SYNC_PREF_EVENT, onPrefChange);
    return () => window.removeEventListener(AUTO_SYNC_PREF_EVENT, onPrefChange);
  }, []);

  // Reset tracked diffs if admin logs out or changes account
  useEffect(() => {
    if (!firebaseUid || !isCloudAdmin) {
      syncedDocHashesRef.current.clear();
      syncedIdsByColRef.current.clear();
      syncedSettingsHashRef.current = null;
      extraFetchedRef.current = false;
      setStatus('disconnected');
    } else if (!enabled) {
      setStatus('paused');
    }
  }, [firebaseUid, isCloudAdmin, enabled]);

  const setEnabled = useCallback((next: boolean) => {
    setAutoSyncEnabled(next);
    setEnabledState(next);
  }, []);

  const markSettingsSynced = useCallback((settings: SiteSettings) => {
    syncedSettingsHashRef.current = hashSettings(settings);
  }, []);

  const runDiffSync = useCallback(async (forceExtraFetch = false) => {
    const currentData = latestDataRef.current;
    const currentToken = latestTokenRef.current;
    if (!firebaseUid || !isCloudAdmin || !currentData || !currentToken) return;
    if (!getAutoSyncEnabled()) {
      setStatus('paused');
      return;
    }

    if (inFlightRef.current) {
      queuedRef.current = true;
      return;
    }

    inFlightRef.current = true;
    queuedRef.current = false;
    setLastError(null);

    try {
      let events: EventCalendarItem[] | undefined;
      let routines: ClassRoutineItem[] | undefined;
      let exams: ExamScheduleItem[] | undefined;

      // Fetch events, routines, and exams on first connect (or explicit sync)
      if (!extraFetchedRef.current || forceExtraFetch) {
        const headers = { Authorization: `Bearer ${currentToken}` };
        const [evRes, rtRes, exRes] = await Promise.all([
          fetch('/api/admin/events', { headers }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch('/api/admin/routines', { headers }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch('/api/admin/exams', { headers }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (Array.isArray(evRes?.events)) events = evRes.events;
        if (Array.isArray(rtRes?.routines)) routines = rtRes.routines;
        if (Array.isArray(exRes?.exams)) exams = exRes.exams;
        extraFetchedRef.current = true;
      }

      const upserts: Array<{
        collectionName: CloudCollectionKey;
        docId: string;
        data: Record<string, unknown>;
      }> = [];
      const deletes: Array<{ collectionName: CloudCollectionKey; docId: string }> = [];
      const nextHashUpdates: Array<[string, string]> = [];
      const nextIdSets: Array<[CloudCollectionKey, Set<string>]> = [];

      const collections = buildAdminAutoSyncCollections({
        courses: currentData.courses || [],
        batches: currentData.batches || [],
        notices: currentData.notices || [],
        events,
        jobs: currentData.jobs || [],
        jobCirculars: currentData.jobCirculars || [],
        faculty: currentData.faculty || [],
        routines,
        exams,
        admissionResults: currentData.admissionResults || [],
        courseResults: currentData.marks || [],
        applications: currentData.applications || [],
        payments: currentData.payments || [],
        certificates: currentData.certificates || [],
        tickets: currentData.tickets || [],
        jobApplications: currentData.jobApplications || [],
        maxApplications: 100,
      });

      for (const col of collections) {
        const currentIds = new Set<string>();
        for (const item of col.docs) {
          currentIds.add(item.docId);
          const key = `${col.colName}/${item.docId}`;
          const nextHash = stableHash(item.data);
          if (syncedDocHashesRef.current.get(key) !== nextHash) {
            upserts.push({ collectionName: col.colName, docId: item.docId, data: item.data });
            nextHashUpdates.push([key, nextHash]);
          }
        }

        const prevIds = syncedIdsByColRef.current.get(col.colName);
        if (col.allowDeletes && prevIds && prevIds.size > 0) {
          const removed: string[] = [];
          for (const prevId of prevIds) {
            if (!currentIds.has(prevId)) removed.push(prevId);
          }
          // Safety guard: avoid accidental silent mass wipe if a collection suddenly drops to 0
          const isSuspiciousMassWipe = currentIds.size === 0 && removed.length > 5;
          if (!isSuspiciousMassWipe) {
            for (const docId of removed) {
              deletes.push({ collectionName: col.colName, docId });
            }
          }
        }
        nextIdSets.push([col.colName, currentIds]);
      }

      let settingsChanged = false;
      let nextSettingsHash: string | null = null;
      if (currentData.settings) {
        nextSettingsHash = hashSettings(currentData.settings);
        if (syncedSettingsHashRef.current !== nextSettingsHash) {
          settingsChanged = true;
        }
      }

      const totalOps = upserts.length + deletes.length + (settingsChanged ? 1 : 0);
      if (totalOps === 0) {
        setStatus((prev) => (prev === 'disconnected' || prev === 'paused' ? 'synced' : prev));
        return;
      }

      setStatus('syncing');

      if (settingsChanged && currentData.settings) {
        await syncSiteSettingsToCloud(currentData.settings, firebaseUid);
        syncedSettingsHashRef.current = nextSettingsHash;
      }

      if (upserts.length > 0 || deletes.length > 0) {
        await applyCloudDiffBatch(upserts, deletes);
        for (const [k, h] of nextHashUpdates) {
          syncedDocHashesRef.current.set(k, h);
        }
        for (const d of deletes) {
          syncedDocHashesRef.current.delete(`${d.collectionName}/${d.docId}`);
        }
        for (const [colName, ids] of nextIdSets) {
          syncedIdsByColRef.current.set(colName, ids);
        }
      }

      setLastSyncedOps(totalOps);
      setLastSyncedAt(
        new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })
      );
      setStatus('synced');
    } catch (error) {
      const msg = formatFirestoreErrorMessage(error, 'অটো-সিঙ্ক ব্যর্থ হয়েছে');
      setLastError(msg);
      setStatus('error');
    } finally {
      inFlightRef.current = false;
      if (queuedRef.current) {
        queuedRef.current = false;
        window.setTimeout(() => {
          void runDiffSync(false);
        }, 600);
      }
    }
  }, [firebaseUid, isCloudAdmin]);

  // Debounced auto-sync whenever admin dashboard data updates
  useEffect(() => {
    if (!firebaseUid || !isCloudAdmin || !token || !data) {
      return;
    }
    if (!enabled) {
      setStatus('paused');
      return;
    }

    const timer = window.setTimeout(() => {
      void runDiffSync(false);
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [data, token, firebaseUid, isCloudAdmin, enabled, runDiffSync]);

  const triggerSyncNow = useCallback(async () => {
    await runDiffSync(true);
  }, [runDiffSync]);

  return {
    enabled,
    status,
    lastSyncedAt,
    lastSyncedOps,
    lastError,
    setEnabled,
    triggerSyncNow,
    markSettingsSynced,
  };
}

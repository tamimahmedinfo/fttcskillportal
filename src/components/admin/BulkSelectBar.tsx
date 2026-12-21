import { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';

export interface BulkDeleteResult {
  deletedCount: number;
  failedCount: number;
  lastError?: string;
  cancelled?: boolean;
}

export function useBulkSelection(visibleIds: string[]) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const visibleSet = useMemo(() => new Set(visibleIds), [visibleIds]);

  // Drop stale selections whenever the list changes
  useEffect(() => {
    setSelectedIds((prev) => {
      const next = prev.filter((id) => visibleSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [visibleSet]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSet.has(id));

  const toggleOne = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const toggleAll = useCallback(() => {
    setSelectedIds((prev) => {
      const currentlyAll = visibleIds.length > 0 && visibleIds.every((id) => prev.includes(id));
      return currentlyAll ? [] : [...visibleIds];
    });
  }, [visibleIds]);

  const clear = useCallback(() => setSelectedIds([]), []);

  return {
    selectedIds,
    selectedSet,
    selectedCount: selectedIds.length,
    allSelected,
    toggleOne,
    toggleAll,
    clear,
  };
}

export async function confirmAndRunBulkDelete(options: {
  token: string;
  ids: string[];
  labelBn: string;
  getUrl: (id: string) => string;
  method?: 'DELETE' | 'POST';
  getBody?: (id: string) => unknown;
  warningText?: string;
}): Promise<BulkDeleteResult> {
  const { token, ids, labelBn, getUrl, method = 'DELETE', getBody, warningText } = options;
  if (!token || ids.length === 0) {
    return { deletedCount: 0, failedCount: 0, cancelled: true };
  }

  const confirm = await Swal.fire({
    icon: 'warning',
    title: `নির্বাচিত ${ids.length}টি ${labelBn} মুছবেন?`,
    text: warningText || 'নির্বাচিত তথ্যগুলো স্থায়ীভাবে মুছে যাবে। এই কাজটি আর ফিরিয়ে আনা যাবে না।',
    showCancelButton: true,
    confirmButtonText: `হ্যাঁ, ${ids.length}টি মুছুন`,
    cancelButtonText: 'বাতিল',
    confirmButtonColor: '#b42318',
  });
  if (!confirm.isConfirmed) {
    return { deletedCount: 0, failedCount: 0, cancelled: true };
  }

  let deletedCount = 0;
  let failedCount = 0;
  let lastError: string | undefined;

  for (const id of ids) {
    try {
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
      const init: RequestInit = { method, headers };
      if (getBody) {
        headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(getBody(id));
      }
      const res = await fetch(getUrl(id), init);
      if (res.ok) {
        deletedCount += 1;
      } else {
        failedCount += 1;
        const json = (await res.json().catch(() => ({}))) as { message?: string };
        lastError = json.message || `HTTP ${res.status}`;
        if (res.status === 401 || res.status === 403) {
          break;
        }
      }
    } catch {
      failedCount += 1;
      lastError = 'সার্ভারে সংযোগ করা যায়নি।';
    }
  }

  if (deletedCount > 0 && failedCount === 0) {
    await Swal.fire({
      icon: 'success',
      title: `${deletedCount}টি ${labelBn} মুছে ফেলা হয়েছে`,
      confirmButtonColor: '#0c3b2e',
    });
  } else if (deletedCount > 0 && failedCount > 0) {
    await Swal.fire({
      icon: 'warning',
      title: `${deletedCount}টি মুছে ফেলা হয়েছে, ${failedCount}টি ব্যর্থ`,
      text: lastError,
      confirmButtonColor: '#0c3b2e',
    });
  } else {
    await Swal.fire({
      icon: 'error',
      title: 'মুছে ফেলা যায়নি',
      text: lastError || 'নির্বাচিত রেকর্ডগুলো মুছে ফেলা সম্ভব হয়নি।',
      confirmButtonColor: '#0c3b2e',
    });
  }

  return { deletedCount, failedCount, lastError };
}

interface BulkSelectBarProps {
  totalCount: number;
  selectedCount: number;
  allSelected: boolean;
  onToggleAll: () => void;
  onClear: () => void;
  onDeleteSelected: () => void;
  deleting?: boolean;
  labelBn?: string;
  compact?: boolean;
}

export function BulkSelectBar({
  totalCount,
  selectedCount,
  allSelected,
  onToggleAll,
  onClear,
  onDeleteSelected,
  deleting = false,
  labelBn = 'রেকর্ড',
  compact = false,
}: BulkSelectBarProps) {
  if (totalCount === 0) return null;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border ${
        selectedCount > 0
          ? 'bg-[#fff5f4] border-[#f4c3bd]'
          : 'bg-[#f6f8f6] border-[var(--line)]'
      } ${compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-xs'}`}
    >
      <label className="inline-flex items-center gap-2 font-bold text-[var(--ink)] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={allSelected}
          onChange={onToggleAll}
          className="w-4 h-4 accent-[var(--green-900)] cursor-pointer"
        />
        <span>
          সব নির্বাচন করুন ({totalCount})
          {selectedCount > 0 && (
            <span className="ml-1.5 text-[var(--bad)] tabular-nums">
              · {selectedCount}টি নির্বাচিত
            </span>
          )}
        </span>
      </label>

      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={deleting}
            onClick={onClear}
            className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white text-[var(--muted)] font-bold cursor-pointer disabled:opacity-50"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onDeleteSelected}
            className="px-3 py-1 rounded-lg border border-[#f4c3bd] bg-[var(--bad)] text-white font-bold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <i className="bi bi-trash3" aria-hidden="true"></i>
            <span>
              {deleting ? 'মুছছে...' : `নির্বাচিত ${selectedCount}টি ${labelBn} মুছুন`}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

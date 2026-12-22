import { useMemo, useState } from 'react';
import { sanitizePhoneInput } from '../../utils/bengaliText';
import Swal from 'sweetalert2';
import {
  BulkSelectBar,
  confirmAndRunBulkDelete,
  useBulkSelection,
} from './BulkSelectBar';
import { AdminPresetQaSection } from './AdminPresetQaSection';
import type {
  FacultyMember,
  SupportTicket,
  TicketPriority,
  TicketStatus,
} from '../../types';

interface AdminTicketsSectionProps {
  token: string;
  tickets: SupportTicket[];
  faculty: FacultyMember[];
  onRefresh: () => Promise<void>;
  onDownloadCsv: (filename: string, headers: string[], rows: unknown[][]) => void;
}

const CATEGORIES = [
  'ভর্তি ও প্রবেশপত্র',
  'তথ্য সংশোধন',
  'সনদপত্র',
  'জব পোর্টাল',
  'অন্যান্য',
];

const STATUS_TABS: Array<'সব' | TicketStatus> = [
  'সব',
  'খোলা',
  'প্রক্রিয়াধীন',
  'সমাধানকৃত',
  'বন্ধ',
];

export function AdminTicketsSection({
  token,
  tickets,
  faculty,
  onRefresh,
  onDownloadCsv,
}: AdminTicketsSectionProps) {
  const [activeTab, setActiveTab] = useState<'tickets' | 'presets'>('tickets');
  const [statusFilter, setStatusFilter] = useState<'সব' | TicketStatus>('সব');
  const [priorityFilter, setPriorityFilter] = useState<'সব' | TicketPriority>('সব');
  const [categoryFilter, setCategoryFilter] = useState('সব');
  const [search, setSearch] = useState('');

  // Reply / manage modal
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [editStatus, setEditStatus] = useState<TicketStatus>('খোলা');
  const [editPriority, setEditPriority] = useState<TicketPriority>('সাধারণ');
  const [editAssignedTo, setEditAssignedTo] = useState('');
  const [editReply, setEditReply] = useState('');
  const [saving, setSaving] = useState(false);

  // Create internal ticket modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newRef, setNewRef] = useState('');
  const [newCategory, setNewCategory] = useState(CATEGORIES[0]);
  const [newPriority, setNewPriority] = useState<TicketPriority>('সাধারণ');
  const [newSubject, setNewSubject] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [creating, setCreating] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const filtered = useMemo(
    () =>
      tickets.filter((t) => {
        const okSt = statusFilter === 'সব' || t.status === statusFilter;
        const okPr = priorityFilter === 'সব' || t.priority === priorityFilter;
        const okCat = categoryFilter === 'সব' || t.category === categoryFilter;
        const q = search.trim().toLowerCase();
        const okQ =
          !q ||
          t.ticketNo.toLowerCase().includes(q) ||
          t.applicantName.toLowerCase().includes(q) ||
          t.mobile.includes(q) ||
          (t.refNo || '').toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q);
        return okSt && okPr && okCat && okQ;
      }),
    [tickets, statusFilter, priorityFilter, categoryFilter, search]
  );

  const visibleTicketIds = useMemo(() => filtered.map((t) => t.id), [filtered]);
  const ticketSelection = useBulkSelection(visibleTicketIds);

  function openManageModal(t: SupportTicket) {
    setActiveTicket(t);
    setEditStatus(t.status);
    setEditPriority(t.priority);
    setEditAssignedTo(t.assignedTo || '');
    setEditReply(t.adminReply || '');
  }

  async function handleSaveTicket(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!activeTicket) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/tickets/${encodeURIComponent(activeTicket.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: editStatus,
          priority: editPriority,
          assignedTo: editAssignedTo,
          adminReply: editReply,
        }),
      });
      if (res.ok) {
        setActiveTicket(null);
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'টিকেট আপডেট হয়েছে',
          text: 'উত্তর এবং অবস্থা সংরক্ষিত হয়েছে।',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateInternalTicket(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newName.trim() || !newSubject.trim() || !newMessage.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/admin/tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          applicantName: newName.trim(),
          mobile: newMobile.trim(),
          refNo: newRef.trim() || undefined,
          category: newCategory,
          priority: newPriority,
          subject: newSubject.trim(),
          message: newMessage.trim(),
        }),
      });
      if (res.ok) {
        setShowCreateModal(false);
        setNewName('');
        setNewMobile('');
        setNewRef('');
        setNewSubject('');
        setNewMessage('');
        await onRefresh();
        await Swal.fire({
          icon: 'success',
          title: 'নতুন টিকেট নিবন্ধিত হয়েছে',
          confirmButtonColor: '#0c3b2e',
        });
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteTicket(t: SupportTicket) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `${t.ticketNo} মুছে ফেলবেন?`,
      text: 'টিকেটটি স্থায়ীভাবে মুছে যাবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    await fetch(`/api/admin/tickets/${encodeURIComponent(t.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (activeTicket?.id === t.id) setActiveTicket(null);
    await onRefresh();
  }

  async function handleBulkDeleteTickets() {
    if (ticketSelection.selectedCount === 0) return;
    setBulkDeleting(true);
    try {
      const deletedSet = new Set(ticketSelection.selectedIds);
      const result = await confirmAndRunBulkDelete({
        token,
        ids: ticketSelection.selectedIds,
        labelBn: 'টিকেট',
        getUrl: (id) => `/api/admin/tickets/${encodeURIComponent(id)}`,
      });
      if (!result.cancelled && result.deletedCount > 0) {
        if (activeTicket && deletedSet.has(activeTicket.id)) {
          setActiveTicket(null);
        }
        ticketSelection.clear();
        await onRefresh();
      }
    } finally {
      setBulkDeleting(false);
    }
  }

  const openCount = tickets.filter((t) => t.status === 'খোলা').length;
  const inProgressCount = tickets.filter((t) => t.status === 'প্রক্রিয়াধীন').length;
  const resolvedCount = tickets.filter((t) => t.status === 'সমাধানকৃত' || t.status === 'বন্ধ').length;

  return (
    <div className="space-y-5">
      {/* Top Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-[#eef1ec] p-1 rounded-xl w-fit border border-[var(--line)]">
        <button
          type="button"
          onClick={() => setActiveTab('tickets')}
          className={`px-4 py-2 rounded-lg text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap flex items-center gap-1.5 transition-colors ${
            activeTab === 'tickets'
              ? 'bg-white text-[var(--green-900)] shadow-sm'
              : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          <i className="bi bi-ticket-detailed-fill" aria-hidden="true"></i>
          <span>সাপোর্ট টিকেট ({tickets.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('presets')}
          className={`px-4 py-2 rounded-lg text-xs font-extrabold border-0 cursor-pointer whitespace-nowrap flex items-center gap-1.5 transition-colors ${
            activeTab === 'presets'
              ? 'bg-white text-[var(--green-900)] shadow-sm'
              : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          <i className="bi bi-question-circle-fill" aria-hidden="true"></i>
          <span>প্রিসেট প্রশ্নোত্তর (সহায়তা)</span>
        </button>
      </div>

      {activeTab === 'presets' ? (
        <AdminPresetQaSection token={token} />
      ) : (
        <>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">মোট টিকেট</p>
          <p className="text-2xl font-extrabold text-[var(--green-900)] tabular-nums mt-1">
            {tickets.length}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">খোলা (অপেক্ষমাণ)</p>
          <p className="text-2xl font-extrabold text-[var(--bad)] tabular-nums mt-1">
            {openCount}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">প্রক্রিয়াধীন</p>
          <p className="text-2xl font-extrabold text-[var(--warn)] tabular-nums mt-1">
            {inProgressCount}
          </p>
        </div>
        <div className="bg-white border border-[var(--line)] rounded-[var(--r)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">সমাধানকৃত / বন্ধ</p>
          <p className="text-2xl font-extrabold text-[var(--ok)] tabular-nums mt-1">
            {resolvedCount}
          </p>
        </div>
      </div>

      {/* Main Tickets Panel */}
      <section className="card-box space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="card-heading">হেল্পডেস্ক ও সহায়তা টিকেট ({filtered.length})</h2>
            <p className="text-xs text-[var(--muted)]">
              প্রশিক্ষণার্থী ও আবেদনকারীদের প্রশ্ন, তথ্য সংশোধন ও অভিযোগের সমাধান করুন
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="px-3.5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
            >
              <i className="bi bi-plus-lg mr-1" aria-hidden="true"></i>নতুন টিকেট যোগ
            </button>
            <button
              type="button"
              onClick={() =>
                onDownloadCsv(
                  'fenchuganjttc-support-tickets.csv',
                  [
                    'Ticket No',
                    'Name',
                    'Mobile',
                    'Roll No',
                    'Category',
                    'Subject',
                    'Priority',
                    'Status',
                    'Assigned To',
                    'Admin Reply',
                    'Updated At',
                  ],
                  filtered.map((t) => [
                    t.ticketNo,
                    t.applicantName,
                    t.mobile,
                    t.refNo || '',
                    t.category,
                    t.subject,
                    t.priority,
                    t.status,
                    t.assignedTo || '',
                    t.adminReply || '',
                    t.updatedAt,
                  ])
                )
              }
              className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <i className="bi bi-filetype-csv" aria-hidden="true"></i>
              <span>CSV ডাউনলোড</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 bg-[#eef1ec] p-1 rounded-xl w-fit">
            {STATUS_TABS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border-0 cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-[var(--green-900)] shadow-sm'
                    : 'bg-transparent text-[var(--muted)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="অগ্রাধিকার ফিল্টার"
              className="border-[1.5px] border-[#c8d1c9] rounded-xl bg-[#fafbf9] px-3 py-2 text-xs font-bold"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'সব' | TicketPriority)}
            >
              <option value="সব">সকল অগ্রাধিকার</option>
              <option value="জরুরি">জরুরি</option>
              <option value="উচ্চ">উচ্চ</option>
              <option value="সাধারণ">সাধারণ</option>
            </select>
            <select
              aria-label="বিষয়শ্রেণি ফিল্টার"
              className="border-[1.5px] border-[#c8d1c9] rounded-xl bg-[#fafbf9] px-3 py-2 text-xs font-bold"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="সব">সকল ধরন</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="টিকেট, নাম, মোবাইল বা রোল..."
              className="form-control min-h-[38px] py-1.5 text-sm w-full sm:w-56 min-w-0"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <BulkSelectBar
          totalCount={filtered.length}
          selectedCount={ticketSelection.selectedCount}
          allSelected={ticketSelection.allSelected}
          onToggleAll={ticketSelection.toggleAll}
          onClear={ticketSelection.clear}
          onDeleteSelected={() => void handleBulkDeleteTickets()}
          deleting={bulkDeleting}
          labelBn="টিকেট"
          compact
        />

        {filtered.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-[var(--line)] rounded-xl text-xs text-[var(--muted)]">
            নির্বাচিত ফিল্টারে কোনো টিকেট পাওয়া যায়নি।
          </div>
        ) : (
          <div className="divide-y divide-[#eef1ec]">
            {filtered.map((t) => (
              <div
                key={t.id}
                className={`py-4 px-2 -mx-2 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                  ticketSelection.selectedSet.has(t.id) ? 'bg-[#fff5f4]' : ''
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    aria-label={`${t.ticketNo} নির্বাচন`}
                    checked={ticketSelection.selectedSet.has(t.id)}
                    onChange={() => ticketSelection.toggleOne(t.id)}
                    className="mt-1 w-4 h-4 accent-[var(--green-900)] cursor-pointer shrink-0"
                  />
                  <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                    <span className="font-extrabold text-[var(--green-900)]">{t.ticketNo}</span>
                    <span className="text-[var(--muted)]">·</span>
                    <span className="font-semibold text-[var(--muted)]">{t.category}</span>
                    <span className="text-[var(--muted)]">·</span>
                    <span
                      className={`font-bold ${
                        t.priority === 'জরুরি'
                          ? 'text-[var(--bad)]'
                          : t.priority === 'উচ্চ'
                            ? 'text-[var(--warn)]'
                            : 'text-[var(--muted)]'
                      }`}
                    >
                      অগ্রাধিকার: {t.priority}
                    </span>
                    <span className="text-[var(--muted)]">·</span>
                    <span
                      className={`font-extrabold ${
                        t.status === 'সমাধানকৃত'
                          ? 'text-[var(--ok)]'
                          : t.status === 'খোলা'
                            ? 'text-[var(--bad)]'
                            : t.status === 'প্রক্রিয়াধীন'
                              ? 'text-[var(--warn)]'
                              : 'text-[var(--muted)]'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>

                  <p className="font-extrabold text-sm text-[var(--ink)]">{t.subject}</p>
                  <p className="text-xs text-[#4b584f] leading-relaxed line-clamp-2">
                    {t.message}
                  </p>
                  <p className="text-xs text-[var(--muted)] tabular-nums">
                    প্রেরক: <strong>{t.applicantName}</strong> ({t.mobile || '—'})
                    {t.refNo ? ` · রোল: ${t.refNo}` : ''}
                    {t.assignedTo ? ` · দায়িত্বপ্রাপ্ত: ${t.assignedTo}` : ''} · আপডেট: {t.updatedAt}
                  </p>
                  {t.adminReply && (
                    <p className="text-xs text-[var(--green-700)] font-semibold pt-0.5">
                      প্রশাসনের উত্তর: {t.adminReply}
                    </p>
                  )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openManageModal(t)}
                    className="px-3.5 py-2 rounded-lg bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap"
                  >
                    উত্তর ও পরিচালনা
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTicket(t)}
                    className="px-2.5 py-2 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                  >
                    মুছুন
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Manage & Reply Modal */}
      {activeTicket && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveTicket(e)}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <p className="text-xs font-extrabold text-[var(--green-700)] tabular-nums">
                  {activeTicket.ticketNo} · {activeTicket.category}
                </p>
                <h3 className="text-base font-extrabold text-[var(--ink)]">{activeTicket.subject}</h3>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setActiveTicket(null)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--paper)] border border-[var(--line)] space-y-1.5 text-xs">
              <p className="text-[var(--muted)] tabular-nums">
                প্রেরক: <strong className="text-[var(--ink)]">{activeTicket.applicantName}</strong> ·
                মোবাইল: <strong className="text-[var(--ink)]">{activeTicket.mobile || '—'}</strong>
                {activeTicket.refNo ? ` · রোল: ${activeTicket.refNo}` : ''}
              </p>
              <p className="text-sm text-[var(--ink)] leading-relaxed pt-1">{activeTicket.message}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="tkStatus">
                  টিকেটের অবস্থা
                </label>
                <select
                  id="tkStatus"
                  className="form-select"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as TicketStatus)}
                >
                  <option value="খোলা">খোলা</option>
                  <option value="প্রক্রিয়াধীন">প্রক্রিয়াধীন</option>
                  <option value="সমাধানকৃত">সমাধানকৃত</option>
                  <option value="বন্ধ">বন্ধ</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="tkPriority">
                  অগ্রাধিকার
                </label>
                <select
                  id="tkPriority"
                  className="form-select"
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value as TicketPriority)}
                >
                  <option value="সাধারণ">সাধারণ</option>
                  <option value="উচ্চ">উচ্চ</option>
                  <option value="জরুরি">জরুরি</option>
                </select>
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="tkAssign">
                দায়িত্বপ্রাপ্ত কর্মকর্তা / প্রশিক্ষক
              </label>
              <select
                id="tkAssign"
                className="form-select"
                value={editAssignedTo}
                onChange={(e) => setEditAssignedTo(e.target.value)}
              >
                <option value="">-- নির্ধারিত নয় --</option>
                {faculty.map((f) => (
                  <option key={f.id} value={f.nameBn}>
                    {f.nameBn} ({f.designation})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label" htmlFor="tkReply">
                অফিসিয়াল উত্তর / সমাধান বিবরণ
              </label>
              <textarea
                id="tkReply"
                rows={3}
                placeholder="আবেদনকারী ট্র্যাকিং পেজ থেকে এই উত্তরটি দেখতে পাবেন..."
                className="form-control"
                value={editReply}
                onChange={(e) => setEditReply(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setActiveTicket(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
              >
                {saving ? 'সংরক্ষণ হচ্ছে...' : 'উত্তর সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Internal Ticket Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleCreateInternalTicket(e)}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="text-base font-extrabold text-[var(--ink)]">
                অফিস ডেস্ক থেকে নতুন টিকেট নিবন্ধন
              </h3>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setShowCreateModal(false)}
                className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer"
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ntName">
                  আবেদনকারীর নাম <span className="req">*</span>
                </label>
                <input
                  id="ntName"
                  type="text"
                  required
                  className="form-control"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ntMobile">
                  মোবাইল নম্বর
                </label>
                <input
                  id="ntMobile"
                  type="tel"
                  inputMode="tel"
                  maxLength={16}
                  placeholder="01XXXXXXXXX"
                  className="form-control"
                  value={newMobile}
                  onChange={(e) => setNewMobile(sanitizePhoneInput(e.target.value))}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="form-label" htmlFor="ntRef">
                  রোল নং (যদি থাকে)
                </label>
                <input
                  id="ntRef"
                  type="text"
                  placeholder="DBP-101"
                  className="form-control"
                  value={newRef}
                  onChange={(e) => setNewRef(e.target.value.toUpperCase())}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="ntCat">
                  ধরন
                </label>
                <select
                  id="ntCat"
                  className="form-select"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="ntPri">
                  অগ্রাধিকার
                </label>
                <select
                  id="ntPri"
                  className="form-select"
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as TicketPriority)}
                >
                  <option value="সাধারণ">সাধারণ</option>
                  <option value="উচ্চ">উচ্চ</option>
                  <option value="জরুরি">জরুরি</option>
                </select>
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="ntSub">
                বিষয় <span className="req">*</span>
              </label>
              <input
                id="ntSub"
                type="text"
                required
                className="form-control"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
              />
            </div>

            <div>
              <label className="form-label" htmlFor="ntMsg">
                বিস্তারিত বিবরণ <span className="req">*</span>
              </label>
              <textarea
                id="ntMsg"
                rows={3}
                required
                className="form-control"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer"
              >
                {creating ? 'সংরক্ষণ হচ্ছে...' : 'টিকেট নিবন্ধন করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
        </>
      )}
    </div>
  );
}

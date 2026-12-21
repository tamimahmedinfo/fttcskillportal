import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import {
  ALL_MAIL_LABELS,
  ALLOWED_MAIL_ATTACHMENT_MIMES,
  MAX_MAIL_ATTACHMENTS_PER_MSG,
  MAX_MAIL_ATTACHMENT_BYTES,
} from '../data/internalMail';
import { getSafeInitials } from '../utils/bengaliText';
import { PushNotificationBanner } from './PushNotificationBanner';
import type {
  InternalMailDirectoryEntry,
  InternalMailFolderCounts,
  InternalMailViewItem,
  MailAttachment,
  MailFolder,
  MailLabel,
  MailParticipant,
} from '../types';

interface InternalMailClientProps {
  token: string;
  mode: 'admin' | 'trainer' | 'student';
  onUnreadCountChange?: (count: number) => void;
}

const FOLDER_LIST: Array<{ id: MailFolder; label: string; icon: string }> = [
  { id: 'inbox', label: 'ইনবক্স', icon: 'bi-inbox-fill' },
  { id: 'starred', label: 'তারকাচিহ্নিত', icon: 'bi-star-fill' },
  { id: 'sent', label: 'প্রেরিত', icon: 'bi-send-fill' },
  { id: 'drafts', label: 'খসড়া', icon: 'bi-file-earmark-text-fill' },
  { id: 'archive', label: 'আর্কাইভ', icon: 'bi-archive-fill' },
  { id: 'trash', label: 'ট্র্যাশ', icon: 'bi-trash-fill' },
];

const LABEL_BADGE_MAP: Record<MailLabel, string> = {
  সাধারণ: 'bg-[#f4f6f3] text-[#3e4b43] border-[#dce3dd]',
  ভর্তি: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  'পরীক্ষা ও ফলাফল': 'bg-indigo-50 text-indigo-900 border-indigo-200',
  পেমেন্ট: 'bg-sky-50 text-sky-900 border-sky-200',
  উপস্থিতি: 'bg-amber-50 text-amber-900 border-amber-200',
  জরুরি: 'bg-red-50 text-red-800 border-red-200',
  'অফিশিয়াল নোটিশ': 'bg-[#eaf6f0] text-[#0c3b2e] border-[#9fd4b6]',
};

const EMPTY_COUNTS: InternalMailFolderCounts = {
  inbox: 0,
  unreadInbox: 0,
  starred: 0,
  sent: 0,
  drafts: 0,
  archive: 0,
  trash: 0,
};

function formatMailTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay) {
    return date.toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

function safeDownloadAttachment(att: MailAttachment) {
  if (!att.dataUrl.startsWith('data:')) return;
  const link = document.createElement('a');
  link.href = att.dataUrl;
  link.download = att.name || 'attachment';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function InternalMailClient({
  token,
  mode,
  onUnreadCountChange,
}: InternalMailClientProps) {
  const [me, setMe] = useState<MailParticipant | null>(null);
  const [folder, setFolder] = useState<MailFolder>('inbox');
  const [items, setItems] = useState<InternalMailViewItem[]>([]);
  const [counts, setCounts] = useState<InternalMailFolderCounts>(EMPTY_COUNTS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [labelFilter, setLabelFilter] = useState<string>('সব');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [activeItem, setActiveItem] = useState<InternalMailViewItem | null>(null);
  const [threadMessages, setThreadMessages] = useState<InternalMailViewItem[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  // Compose state
  const [composeOpen, setComposeOpen] = useState(false);
  const [directory, setDirectory] = useState<InternalMailDirectoryEntry[]>([]);
  const [dirSearch, setDirSearch] = useState('');
  const [draftId, setDraftId] = useState<string | undefined>(undefined);
  const [replyThreadId, setReplyThreadId] = useState<string | undefined>(undefined);
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [label, setLabel] = useState<MailLabel>('সাধারণ');
  const [attachments, setAttachments] = useState<MailAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const [draftAutoSaveState, setDraftAutoSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSavedDraftSigRef = useRef<string>('');

  const syncCounts = useCallback(
    (next: InternalMailFolderCounts) => {
      setCounts(next);
      onUnreadCountChange?.(next.unreadInbox);
    },
    [onUnreadCountChange]
  );

  const loadSummary = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/mail/summary', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        me?: MailParticipant;
        counts?: InternalMailFolderCounts;
      };
      if (json.me) setMe(json.me);
      if (json.counts) syncCounts(json.counts);
    } catch {
      // Ignore transient summary poll errors
    }
  }, [token, syncCounts]);

  const loadDirectory = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/mail/directory', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = (await res.json()) as { directory?: InternalMailDirectoryEntry[] };
      setDirectory(Array.isArray(json.directory) ? json.directory : []);
    } catch {
      // Ignore
    }
  }, [token]);

  const loadMessages = useCallback(
    async (targetFolder = folder, opts?: { silent?: boolean }) => {
      if (!token) return;
      const silent = Boolean(opts?.silent);
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const qs = new URLSearchParams({
          folder: targetFolder,
          q: appliedSearch,
          label: labelFilter === 'সব' ? '' : labelFilter,
          unreadOnly: unreadOnly ? '1' : '0',
        });
        const res = await fetch(`/api/mail/messages?${qs.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = (await res.json()) as {
          items?: InternalMailViewItem[];
          counts?: InternalMailFolderCounts;
          message?: string;
        };
        if (!res.ok) {
          if (!silent) setError(json.message || 'মেইল তালিকা লোড করা যায়নি।');
          return;
        }
        setItems(Array.isArray(json.items) ? json.items : []);
        if (json.counts) syncCounts(json.counts);
      } catch {
        if (!silent) setError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token, folder, appliedSearch, labelFilter, unreadOnly, syncCounts]
  );

  useEffect(() => {
    void loadSummary();
    void loadDirectory();
  }, [loadSummary, loadDirectory]);

  useEffect(() => {
    setSelectedIds([]);
    void loadMessages(folder);
  }, [folder, appliedSearch, labelFilter, unreadOnly, loadMessages]);

  useEffect(() => {
    if (!token) return;
    const silentSync = () => {
      if (document.visibilityState === 'hidden') return;
      void loadSummary();
      void loadMessages(folder, { silent: true });
    };
    const timer = window.setInterval(silentSync, 15000);
    window.addEventListener('focus', silentSync);
    document.addEventListener('visibilitychange', silentSync);
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string } | null;
      if (data?.type === 'TTC_PUSH_RECEIVED') {
        silentSync();
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', silentSync);
      document.removeEventListener('visibilitychange', silentSync);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [token, folder, loadSummary, loadMessages]);

  async function openMessage(item: InternalMailViewItem) {
    if (item.isDraft && item.isSender) {
      openComposeWithDraft(item);
      return;
    }
    setActiveItem(item);
    setLoadingThread(true);
    try {
      const [threadRes] = await Promise.all([
        fetch(`/api/mail/threads/${encodeURIComponent(item.threadId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        !item.state.read
          ? fetch(`/api/mail/messages/${encodeURIComponent(item.id)}/state`, {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ read: true }),
            })
              .then((r) => r.json())
              .then((json: { counts?: InternalMailFolderCounts }) => {
                if (json.counts) syncCounts(json.counts);
                setItems((prev) =>
                  prev.map((m) =>
                    m.id === item.id ? { ...m, state: { ...m.state, read: true } } : m
                  )
                );
                setActiveItem((prev) =>
                  prev && prev.id === item.id
                    ? { ...prev, state: { ...prev.state, read: true } }
                    : prev
                );
              })
              .catch(() => {})
          : Promise.resolve(),
      ]);
      if (threadRes.ok) {
        const json = (await threadRes.json()) as { messages?: InternalMailViewItem[] };
        setThreadMessages(Array.isArray(json.messages) ? json.messages : [item]);
      } else {
        setThreadMessages([item]);
      }
    } finally {
      setLoadingThread(false);
    }
  }

  async function patchState(
    item: InternalMailViewItem,
    patch: { read?: boolean; starred?: boolean; archived?: boolean; trashed?: boolean }
  ) {
    try {
      const res = await fetch(`/api/mail/messages/${encodeURIComponent(item.id)}/state`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as {
        state?: InternalMailViewItem['state'];
        counts?: InternalMailFolderCounts;
        message?: string;
      };
      if (!res.ok) {
        await Swal.fire({
          icon: 'error',
          title: 'আপডেট ব্যর্থ',
          text: json.message || 'বার্তার অবস্থা পরিবর্তন করা যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }
      if (json.counts) syncCounts(json.counts);
      if (patch.archived !== undefined || patch.trashed !== undefined) {
        setActiveItem((prev) => (prev?.id === item.id ? null : prev));
      } else if (json.state) {
        setActiveItem((prev) => (prev?.id === item.id ? { ...prev, state: json.state! } : prev));
      }
      await loadMessages(folder);
    } catch {
      // Ignore
    }
  }

  async function handlePermanentDelete(item: InternalMailViewItem) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'স্থায়ীভাবে মুছে ফেলবেন?',
      text: 'শুধু আপনার মেইলবক্স থেকে বার্তাটি স্থায়ীভাবে মুছে যাবে।',
      showCancelButton: true,
      confirmButtonText: 'হ্যাঁ, মুছুন',
      cancelButtonText: 'বাতিল',
      confirmButtonColor: '#b42318',
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/mail/messages/${encodeURIComponent(item.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const json = (await res.json()) as { counts?: InternalMailFolderCounts };
      if (json.counts) syncCounts(json.counts);
      if (activeItem?.id === item.id) setActiveItem(null);
      await loadMessages(folder);
    }
  }

  async function handleBulkAction(patch: { read?: boolean; archived?: boolean; trashed?: boolean }) {
    if (selectedIds.length === 0) return;
    const res = await fetch('/api/mail/messages/bulk-state', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ids: selectedIds, ...patch }),
    });
    if (res.ok) {
      const json = (await res.json()) as { counts?: InternalMailFolderCounts };
      if (json.counts) syncCounts(json.counts);
      setSelectedIds([]);
      setActiveItem(null);
      await loadMessages(folder);
    }
  }

  function resetCompose() {
    setDraftId(undefined);
    setReplyThreadId(undefined);
    setSelectedRecipientIds([]);
    setSubject('');
    setBody('');
    setLabel('সাধারণ');
    setAttachments([]);
    setDirSearch('');
    setDraftAutoSaveState('idle');
    lastSavedDraftSigRef.current = '';
  }

  function openNewCompose() {
    resetCompose();
    setComposeOpen(true);
    void loadDirectory();
  }

  function openComposeWithDraft(item: InternalMailViewItem) {
    resetCompose();
    const initialSubject = item.subject === '(বিষয়হীন খসড়া)' ? '' : item.subject;
    const initialRecipients = item.recipients.map((r) => r.id);
    setDraftId(item.id);
    setSelectedRecipientIds(initialRecipients);
    setSubject(initialSubject);
    setBody(item.body);
    setLabel(item.label);
    setAttachments(item.attachments || []);
    lastSavedDraftSigRef.current = JSON.stringify({
      recipientIds: [...initialRecipients].sort(),
      subject: initialSubject.trim(),
      body: item.body.trim(),
      label: item.label,
      attachmentCount: (item.attachments || []).length,
    });
    setComposeOpen(true);
    void loadDirectory();
  }

  function openReply(item: InternalMailViewItem) {
    resetCompose();
    setReplyThreadId(item.threadId);
    const targetId = item.isSender ? item.recipients[0]?.id : item.sender.id;
    const initialRecipients = targetId ? [targetId] : [];
    const initialSubject = item.subject.startsWith('Re:') ? item.subject : `Re: ${item.subject}`;
    if (targetId) setSelectedRecipientIds(initialRecipients);
    setSubject(initialSubject);
    setLabel(item.label);
    lastSavedDraftSigRef.current = JSON.stringify({
      recipientIds: [...initialRecipients].sort(),
      subject: initialSubject.trim(),
      body: '',
      label: item.label,
      attachmentCount: 0,
    });
    setComposeOpen(true);
    void loadDirectory();
  }

  function openForward(item: InternalMailViewItem) {
    resetCompose();
    const initialSubject = item.subject.startsWith('Fwd:') ? item.subject : `Fwd: ${item.subject}`;
    const initialBody = `\n\n--- ফরওয়ার্ডকৃত বার্তা ---\nপ্রেরক: ${item.sender.displayName} <${item.sender.internalAddress}>\nতারিখ: ${new Date(item.createdAt).toLocaleString('bn-BD')}\nবিষয়: ${item.subject}\n\n${item.body}`;
    setSubject(initialSubject);
    setBody(initialBody);
    setLabel(item.label);
    setAttachments(item.attachments || []);
    lastSavedDraftSigRef.current = JSON.stringify({
      recipientIds: [],
      subject: initialSubject.trim(),
      body: initialBody.trim(),
      label: item.label,
      attachmentCount: (item.attachments || []).length,
    });
    setComposeOpen(true);
    void loadDirectory();
  }

  useEffect(() => {
    if (!composeOpen || sending || !token) return;
    const trimmedSub = subject.trim();
    const trimmedBody = body.trim();
    if (!trimmedSub && !trimmedBody) return;
    const sig = JSON.stringify({
      recipientIds: [...selectedRecipientIds].sort(),
      subject: trimmedSub,
      body: trimmedBody,
      label,
      attachmentCount: attachments.length,
    });
    if (sig === lastSavedDraftSigRef.current) return;

    const timer = window.setTimeout(async () => {
      setDraftAutoSaveState('saving');
      try {
        const res = await fetch('/api/mail/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            draftId,
            threadId: replyThreadId,
            recipientIds: selectedRecipientIds,
            subject: trimmedSub,
            body: trimmedBody,
            label,
            isDraft: true,
            attachments: attachments.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              dataUrl: a.dataUrl,
            })),
          }),
        });
        if (!res.ok) {
          setDraftAutoSaveState('error');
          return;
        }
        const json = (await res.json()) as {
          mail?: { id?: string };
          counts?: InternalMailFolderCounts;
        };
        if (json.mail?.id) setDraftId(json.mail.id);
        if (json.counts) syncCounts(json.counts);
        lastSavedDraftSigRef.current = sig;
        setDraftAutoSaveState('saved');
      } catch {
        setDraftAutoSaveState('error');
      }
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [
    composeOpen,
    sending,
    token,
    draftId,
    replyThreadId,
    selectedRecipientIds,
    subject,
    body,
    label,
    attachments,
    syncCounts,
  ]);

  function toggleRecipient(id: string) {
    setSelectedRecipientIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleAttachmentSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    for (const file of files) {
      if (attachments.length >= MAX_MAIL_ATTACHMENTS_PER_MSG) {
        void Swal.fire({
          icon: 'warning',
          title: 'সীমা পূর্ণ',
          text: `একটি বার্তায় সর্বোচ্চ ${MAX_MAIL_ATTACHMENTS_PER_MSG}টি ফাইল যুক্ত করা যাবে।`,
          confirmButtonColor: '#0c3b2e',
        });
        break;
      }
      if (!ALLOWED_MAIL_ATTACHMENT_MIMES.has(file.type.toLowerCase())) {
        void Swal.fire({
          icon: 'warning',
          title: 'ফাইল ফরম্যাট সমর্থিত নয়',
          text: 'শুধু PNG, JPG, WEBP, PDF অথবা TXT ফাইল যুক্ত করা যাবে।',
          confirmButtonColor: '#0c3b2e',
        });
        continue;
      }
      if (file.size > MAX_MAIL_ATTACHMENT_BYTES) {
        void Swal.fire({
          icon: 'warning',
          title: 'ফাইল বড়',
          text: `প্রতিটি ফাইল সর্বোচ্চ ${Math.round(MAX_MAIL_ATTACHMENT_BYTES / 1024)} KB হতে পারবে।`,
          confirmButtonColor: '#0c3b2e',
        });
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (!dataUrl) return;
        setAttachments((prev) => {
          if (prev.length >= MAX_MAIL_ATTACHMENTS_PER_MSG) return prev;
          return [
            ...prev,
            {
              id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              name: file.name,
              mimeType: file.type,
              sizeBytes: file.size,
              dataUrl,
            },
          ];
        });
      };
      reader.readAsDataURL(file);
    }
  }

  async function handleSendMail(isDraft: boolean) {
    if (!isDraft && selectedRecipientIds.length === 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'প্রাপক নির্বাচন করুন',
        text: 'কমপক্ষে একজন প্রাপক বা গ্রুপ নির্বাচন করুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    if (!isDraft && (!subject.trim() || !body.trim())) {
      await Swal.fire({
        icon: 'warning',
        title: 'তথ্য অসম্পূর্ণ',
        text: 'বিষয় এবং মূল বার্তা উভয়ই লিখুন।',
        confirmButtonColor: '#0c3b2e',
      });
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/mail/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          draftId,
          threadId: replyThreadId,
          recipientIds: selectedRecipientIds,
          subject: subject.trim(),
          body: body.trim(),
          label,
          isDraft,
          attachments: attachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            dataUrl: a.dataUrl,
          })),
        }),
      });
      const json = (await res.json()) as {
        status?: string;
        message?: string;
        counts?: InternalMailFolderCounts;
      };
      if (!res.ok) {
        await Swal.fire({
          icon: 'error',
          title: 'ব্যর্থ হয়েছে',
          text: json.message || 'বার্তা পাঠানো যায়নি।',
          confirmButtonColor: '#0c3b2e',
        });
        return;
      }
      if (json.counts) syncCounts(json.counts);
      setComposeOpen(false);
      resetCompose();
      const targetFolder: MailFolder = isDraft ? 'drafts' : 'sent';
      setFolder(targetFolder);
      await loadMessages(targetFolder);
      await Swal.fire({
        icon: 'success',
        title: isDraft ? 'খসড়া সংরক্ষিত' : 'মেইল পাঠানো হয়েছে',
        text: json.message,
        timer: 1800,
        showConfirmButton: false,
      });
    } catch {
      await Swal.fire({
        icon: 'error',
        title: 'সার্ভার ত্রুটি',
        text: 'বার্তা পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
        confirmButtonColor: '#0c3b2e',
      });
    } finally {
      setSending(false);
    }
  }

  const filteredDirectory = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    if (!q) return directory;
    return directory.filter(
      (d) =>
        d.displayName.toLowerCase().includes(q) ||
        d.internalAddress.toLowerCase().includes(q) ||
        d.roleLabelBn.toLowerCase().includes(q) ||
        (d.subtitle || '').toLowerCase().includes(q)
    );
  }, [directory, dirSearch]);

  const broadcastEntries = useMemo(
    () => filteredDirectory.filter((d) => d.kind === 'broadcast'),
    [filteredDirectory]
  );
  const staffEntries = useMemo(
    () =>
      filteredDirectory.filter(
        (d) => d.kind === 'admin' || d.kind === 'staff' || d.kind === 'trainer'
      ),
    [filteredDirectory]
  );
  const studentEntries = useMemo(
    () => filteredDirectory.filter((d) => d.kind === 'student'),
    [filteredDirectory]
  );

  function getFolderCountBadge(fid: MailFolder): number {
    if (fid === 'inbox') return counts.unreadInbox;
    if (fid === 'drafts') return counts.drafts;
    if (fid === 'starred') return counts.starred;
    return 0;
  }

  return (
    <div className="space-y-4 min-w-0 max-w-full overflow-hidden">
      <PushNotificationBanner token={token} showAdmissionToggle={mode === 'student'} />

      {/* Top Mailbox Header */}
      <div className="card-box flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 max-w-full overflow-hidden">
        <div className="min-w-0 max-w-full">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="card-heading mb-0">
              <i className="bi bi-envelope-paper-fill text-[var(--green-700)] mr-1.5" aria-hidden="true"></i>
              অভ্যন্তরীণ মেইল ও মেসেজিং সিস্টেম
            </h2>
            {counts.unreadInbox > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-[var(--bad-bg)] text-[var(--bad)] border border-[#f4c3bd] text-[11px] font-extrabold tabular-nums">
                {counts.unreadInbox}টি অপঠিত
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--muted)] mt-1 break-all">
            আপনার অভ্যন্তরীণ ঠিকানা:{' '}
            <strong className="text-[var(--green-900)]">
              {me?.internalAddress || 'লোড হচ্ছে...'}
            </strong>
            {me?.roleLabelBn ? ` · ${me.roleLabelBn}` : ''}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-0.5">
            {mode === 'student'
              ? 'প্রধান অ্যাডমিন ও প্রশিক্ষকদের সাথে সম্পূর্ণ বিনামূল্যে ও নিরাপদে অভ্যন্তরীণ বার্তা আদান-প্রদান করুন।'
              : mode === 'trainer'
                ? 'অ্যাডমিন, সহকর্মী প্রশিক্ষক এবং আপনার নির্ধারিত কোর্স/ব্যাচের শিক্ষার্থীদের সরাসরি মেইল পাঠান।'
                : 'অ্যাডমিন, স্টাফ, প্রশিক্ষক ও শিক্ষার্থীদের সাথে সম্পূর্ণ নিজস্ব সার্ভারে নিরাপদ ই-মেইল যোগাযোগ করুন।'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadMessages(folder)}
            className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-[var(--paper)] cursor-pointer whitespace-nowrap"
          >
            <i className="bi bi-arrow-clockwise mr-1" aria-hidden="true"></i> রিফ্রেশ
          </button>
          <button
            type="button"
            onClick={openNewCompose}
            className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer hover:bg-[var(--green-700)] transition-colors whitespace-nowrap"
          >
            <i className="bi bi-pencil-square mr-1.5" aria-hidden="true"></i> নতুন মেইল লিখুন
          </button>
        </div>
      </div>

      {/* Main Mail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start min-w-0 max-w-full">
        {/* Folder Navigation */}
        <aside className="lg:col-span-3 card-box p-3 space-y-2 min-w-0 max-w-full overflow-hidden">
          <div className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0 min-w-0 max-w-full">
            {FOLDER_LIST.map((f) => {
              const active = folder === f.id;
              const badge = getFolderCountBadge(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setFolder(f.id);
                    setActiveItem(null);
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer transition-colors whitespace-nowrap shrink-0 lg:w-full ${
                    active
                      ? 'bg-[var(--green-900)] text-white'
                      : 'bg-transparent text-[var(--ink)] hover:bg-[var(--paper)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <i className={`bi ${f.icon}`} aria-hidden="true"></i>
                    <span>{f.label}</span>
                  </span>
                  {badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-extrabold tabular-nums ${
                        active
                          ? 'bg-[var(--amber)] text-[#2a1d00]'
                          : 'bg-[var(--green-50)] text-[var(--green-900)]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden lg:block pt-2 mt-2 border-t border-[var(--line)] text-[11px] text-[var(--muted)] space-y-1">
            <p className="font-bold text-[var(--green-900)]">
              <i className="bi bi-shield-check mr-1" aria-hidden="true"></i>
              ১০০% অভ্যন্তরীণ ও ফ্রি
            </p>
            <p>কোনো বাহ্যিক পেইড মেইল গেটওয়ে ছাড়াই পোর্টালের নিজস্ব স্টোরেজে বার্তা সংরক্ষিত হয়।</p>
          </div>
        </aside>

        {/* Mail List + Reader Split Pane */}
        <section className="lg:col-span-9 space-y-3 min-w-0 max-w-full">
          {/* Toolbar: Search + Filters */}
          <div className="card-box p-3 space-y-2.5 min-w-0 max-w-full">
            <div className="flex flex-col sm:flex-row gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedSearch(searchInput.trim());
                }}
                className="flex flex-1 min-w-0 gap-2"
              >
                <input
                  type="search"
                  placeholder="বিষয়, বার্তা বা প্রেরক খুঁজুন..."
                  className="form-control min-h-[38px] py-1.5 text-xs flex-1 min-w-0"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (!e.target.value.trim()) setAppliedSearch('');
                  }}
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer whitespace-nowrap shrink-0"
                >
                  খুঁজুন
                </button>
              </form>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  aria-label="লেবেল ফিল্টার"
                  className="form-select min-h-[38px] py-1.5 text-xs w-auto"
                  value={labelFilter}
                  onChange={(e) => setLabelFilter(e.target.value)}
                >
                  <option value="সব">সকল লেবেল</option>
                  {ALL_MAIL_LABELS.map((lbl) => (
                    <option key={lbl} value={lbl}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={unreadOnly}
                    onChange={(e) => setUnreadOnly(e.target.checked)}
                    className="accent-[#0c3b2e]"
                  />
                  <span>শুধু অপঠিত</span>
                </label>
              </div>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)] text-xs">
                <span className="font-bold text-[var(--green-900)] tabular-nums">
                  {selectedIds.length}টি বার্তা নির্বাচিত
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleBulkAction({ read: true })}
                    className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white font-bold cursor-pointer"
                  >
                    পঠিত করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkAction({ archived: true })}
                    className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-white font-bold cursor-pointer"
                  >
                    আর্কাইভ
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBulkAction({ trashed: true })}
                    className="px-2.5 py-1 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] font-bold cursor-pointer"
                  >
                    ট্র্যাশে পাঠান
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="px-2.5 py-1 rounded-lg text-[var(--muted)] font-bold bg-transparent border-0 cursor-pointer"
                  >
                    বাতিল
                  </button>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="status-banner st-danger">
              <i className="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
              <span>{error}</span>
            </div>
          )}

          {/* Split View */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start min-w-0 max-w-full">
            {/* Message List */}
            <div
              className={`${
                activeItem ? 'hidden xl:block xl:col-span-5' : 'xl:col-span-12'
              } card-box p-0 overflow-hidden min-w-0 max-w-full`}
            >
              {loading ? (
                <div className="p-8 text-center text-xs text-[var(--muted)]">বার্তা লোড হচ্ছে...</div>
              ) : items.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <i
                    className="bi bi-envelope-open text-3xl text-[#b6c3b9]"
                    aria-hidden="true"
                  ></i>
                  <p className="text-sm font-bold text-[var(--ink)]">
                    এই ফোল্ডারে কোনো বার্তা নেই
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    নতুন বার্তা পাঠাতে উপরের &ldquo;নতুন মেইল লিখুন&rdquo; বাটনে ক্লিক করুন।
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#eef1ec]">
                  {items.map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    const isActive = activeItem?.id === item.id;
                    const isUnread = !item.state.read && !item.isSender;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-start gap-2.5 p-3.5 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#ecf7f1]'
                            : isUnread
                              ? 'bg-[#f8fcf9] hover:bg-[#eff8f3]'
                              : 'bg-white hover:bg-[#fafbf9]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 pt-0.5 shrink-0">
                          <input
                            type="checkbox"
                            aria-label={`${item.subject} নির্বাচন`}
                            checked={isSelected}
                            onChange={(e) => {
                              e.stopPropagation();
                              setSelectedIds((prev) =>
                                prev.includes(item.id)
                                  ? prev.filter((id) => id !== item.id)
                                  : [...prev, item.id]
                              );
                            }}
                            className="accent-[#0c3b2e]"
                          />
                          <button
                            type="button"
                            aria-label={item.state.starred ? 'তারকা সরান' : 'তারকাচিহ্নিত করুন'}
                            onClick={(e) => {
                              e.stopPropagation();
                              void patchState(item, { starred: !item.state.starred });
                            }}
                            className={`bg-transparent border-0 cursor-pointer p-0 text-sm ${
                              item.state.starred ? 'text-[#f59e0b]' : 'text-[#c2ccc4] hover:text-[#f59e0b]'
                            }`}
                          >
                            <i
                              className={`bi ${item.state.starred ? 'bi-star-fill' : 'bi-star'}`}
                              aria-hidden="true"
                            ></i>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => void openMessage(item)}
                          className="text-left flex-1 min-w-0 bg-transparent border-0 p-0 cursor-pointer space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs truncate ${
                                isUnread ? 'font-extrabold text-[var(--green-900)]' : 'font-semibold text-[var(--ink)]'
                              }`}
                            >
                              {item.isSender
                                ? `প্রতি: ${item.broadcastLabel || item.recipients.map((r) => r.displayName).join(', ') || '(খসড়া)'}`
                                : item.sender.displayName}
                            </span>
                            <span className="text-[11px] text-[var(--muted)] whitespace-nowrap shrink-0 tabular-nums">
                              {formatMailTime(item.createdAt)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 min-w-0">
                            {isUnread && (
                              <span
                                className="w-2 h-2 rounded-full bg-[var(--green-700)] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <p
                              className={`text-xs truncate ${
                                isUnread ? 'font-extrabold text-[var(--ink)]' : 'font-semibold text-[#2d3a34]'
                              }`}
                            >
                              {item.subject}
                            </p>
                            {item.threadCount > 1 && (
                              <span className="text-[10.5px] font-bold text-[var(--muted)] shrink-0 tabular-nums">
                                ({item.threadCount})
                              </span>
                            )}
                          </div>

                          <p className="text-[11.5px] text-[var(--muted)] truncate">{item.snippet}</p>

                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                                LABEL_BADGE_MAP[item.label] || LABEL_BADGE_MAP['সাধারণ']
                              }`}
                            >
                              {item.label}
                            </span>
                            {item.isDraft && (
                              <span className="px-1.5 py-0.5 rounded border bg-amber-50 text-amber-900 border-amber-200 text-[10px] font-bold">
                                খসড়া
                              </span>
                            )}
                            {item.attachments && item.attachments.length > 0 && (
                              <span className="text-[10.5px] text-[var(--muted)] font-semibold">
                                <i className="bi bi-paperclip" aria-hidden="true"></i>{' '}
                                {item.attachments.length}
                              </span>
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Thread Reading View */}
            {activeItem && (
              <div className="xl:col-span-7 card-box space-y-4 min-w-0 max-w-full">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[var(--line)]">
                  <div className="space-y-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => setActiveItem(null)}
                      className="xl:hidden inline-flex items-center gap-1 text-xs font-bold text-[var(--green-700)] bg-transparent border-0 p-0 cursor-pointer mb-1"
                    >
                      <i className="bi bi-arrow-left" aria-hidden="true"></i> তালিকায় ফিরুন
                    </button>
                    <h3 className="text-base font-extrabold text-[var(--ink)] break-words">
                      {activeItem.subject}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${
                          LABEL_BADGE_MAP[activeItem.label] || LABEL_BADGE_MAP['সাধারণ']
                        }`}
                      >
                        {activeItem.label}
                      </span>
                      {activeItem.broadcastLabel && (
                        <span className="px-2 py-0.5 rounded-md border bg-sky-50 text-sky-900 border-sky-200 text-[10.5px] font-bold">
                          গ্রুপ: {activeItem.broadcastLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 no-print">
                    <button
                      type="button"
                      title={activeItem.state.starred ? 'তারকা সরান' : 'তারকাচিহ্নিত করুন'}
                      onClick={() =>
                        void patchState(activeItem, { starred: !activeItem.state.starred })
                      }
                      className="w-8 h-8 rounded-lg border border-[var(--line)] bg-white cursor-pointer flex items-center justify-center"
                    >
                      <i
                        className={`bi ${
                          activeItem.state.starred
                            ? 'bi-star-fill text-[#f59e0b]'
                            : 'bi-star text-[var(--muted)]'
                        }`}
                        aria-hidden="true"
                      ></i>
                    </button>
                    {!activeItem.isSender && (
                      <button
                        type="button"
                        title="অপঠিত হিসেবে রাখুন"
                        onClick={() => void patchState(activeItem, { read: false })}
                        className="px-2.5 h-8 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                      >
                        অপঠিত
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void patchState(activeItem, { archived: !activeItem.state.archived })
                      }
                      className="px-2.5 h-8 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                    >
                      {activeItem.state.archived ? 'ইনবক্সে ফিরুন' : 'আর্কাইভ'}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-2.5 h-8 rounded-lg border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                    >
                      <i className="bi bi-printer" aria-hidden="true"></i>
                    </button>
                    {folder === 'trash' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void patchState(activeItem, { trashed: false })}
                          className="px-2.5 h-8 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-bold cursor-pointer"
                        >
                          পুনরুদ্ধার
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePermanentDelete(activeItem)}
                          className="px-2.5 h-8 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                        >
                          স্থায়ীভাবে মুছুন
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void patchState(activeItem, { trashed: true })}
                        className="px-2.5 h-8 rounded-lg border border-[#f4c3bd] bg-[var(--bad-bg)] text-[var(--bad)] text-xs font-bold cursor-pointer"
                      >
                        <i className="bi bi-trash" aria-hidden="true"></i>
                      </button>
                    )}
                  </div>
                </div>

                {loadingThread ? (
                  <p className="text-xs text-[var(--muted)] py-6 text-center">কথোপকথন লোড হচ্ছে...</p>
                ) : (
                  <div className="space-y-4">
                    {(threadMessages.length > 0 ? threadMessages : [activeItem]).map((msg) => (
                      <article
                        key={msg.id}
                        className="border border-[var(--line)] rounded-xl p-4 bg-[#fafbf9] space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-[var(--green-900)] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                              {getSafeInitials(msg.sender.displayName)}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[var(--ink)]">
                                {msg.sender.displayName}{' '}
                                <span className="font-normal text-[var(--muted)]">
                                  ({msg.sender.roleLabelBn})
                                </span>
                              </p>
                              <p className="text-[11px] text-[var(--green-700)] break-all">
                                {msg.sender.internalAddress}
                              </p>
                              <p className="text-[11px] text-[var(--muted)] truncate">
                                প্রতি:{' '}
                                {msg.broadcastLabel
                                  ? `${msg.broadcastLabel} (${msg.recipients.length} জন)`
                                  : msg.recipients.map((r) => r.displayName).join(', ') || '—'}
                              </p>
                            </div>
                          </div>
                          <span className="text-[11px] text-[var(--muted)] whitespace-nowrap tabular-nums">
                            {new Date(msg.createdAt).toLocaleString('bn-BD')}
                          </span>
                        </div>

                        <div className="text-sm text-[#24312a] whitespace-pre-wrap leading-relaxed break-words border-t border-[#e8ede9] pt-3">
                          {msg.body}
                        </div>

                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="pt-2 border-t border-[#e8ede9] space-y-2">
                            <p className="text-[11px] font-bold text-[var(--muted)]">
                              সংযুক্ত ফাইল ({msg.attachments.length}টি)
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {msg.attachments.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => safeDownloadAttachment(att)}
                                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[var(--line)] text-xs font-bold text-[var(--green-900)] hover:bg-[var(--green-50)] cursor-pointer"
                                >
                                  <i className="bi bi-paperclip" aria-hidden="true"></i>
                                  <span className="max-w-[160px] truncate">{att.name}</span>
                                  <span className="text-[10.5px] font-normal text-[var(--muted)] tabular-nums">
                                    ({formatBytes(att.sizeBytes)})
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-3 border-t border-[var(--line)] no-print">
                  <button
                    type="button"
                    onClick={() => openReply(activeItem)}
                    className="px-4 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer hover:bg-[var(--green-700)]"
                  >
                    <i className="bi bi-reply-fill mr-1.5" aria-hidden="true"></i> উত্তর দিন
                  </button>
                  <button
                    type="button"
                    onClick={() => openForward(activeItem)}
                    className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] cursor-pointer hover:bg-[var(--paper)]"
                  >
                    <i className="bi bi-forward-fill mr-1.5" aria-hidden="true"></i> ফরওয়ার্ড
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Compose Mail Modal */}
      {composeOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mail-compose-title"
          onClick={() => setComposeOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[var(--line)] rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-[var(--green-900)] text-white">
              <h3 id="mail-compose-title" className="text-sm font-extrabold">
                <i className="bi bi-pencil-square mr-1.5" aria-hidden="true"></i>
                {replyThreadId ? 'বার্তার উত্তর লিখুন' : draftId ? 'খসড়া সম্পাদনা' : 'নতুন অভ্যন্তরীণ মেইল'}
              </h3>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setComposeOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white border-0 cursor-pointer flex items-center justify-center"
              >
                <i className="bi bi-x-lg text-xs" aria-hidden="true"></i>
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Recipients Picker */}
              <div className="space-y-2">
                <label className="form-label" htmlFor="mailDirSearch">
                  প্রাপক নির্বাচন করুন ({selectedRecipientIds.length}টি নির্বাচিত)
                </label>

                {selectedRecipientIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedRecipientIds.map((rid) => {
                      const entry = directory.find((d) => d.id === rid);
                      return (
                        <span
                          key={rid}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--green-50)] border border-[#b6dfc7] text-xs font-bold text-[var(--green-900)]"
                        >
                          <span>{entry?.displayName || rid}</span>
                          <button
                            type="button"
                            aria-label="প্রাপক সরান"
                            onClick={() => toggleRecipient(rid)}
                            className="bg-transparent border-0 p-0 text-[var(--green-900)] cursor-pointer leading-none"
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}

                <input
                  id="mailDirSearch"
                  type="search"
                  placeholder="নাম, রোল, কোর্স বা অভ্যন্তরীণ ঠিকানা লিখে খুঁজুন..."
                  className="form-control min-h-[38px] py-1.5 text-xs"
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                />

                <div className="max-h-44 overflow-y-auto border border-[var(--line)] rounded-xl p-2 bg-[#fafbf9] space-y-2">
                  {broadcastEntries.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10.5px] font-extrabold text-[var(--green-900)] px-1">
                        গ্রুপ / ব্রডকাস্ট
                      </p>
                      <div className="grid sm:grid-cols-2 gap-1.5">
                        {broadcastEntries.map((entry) => {
                          const selected = selectedRecipientIds.includes(entry.id);
                          return (
                            <button
                              key={entry.id}
                              type="button"
                              onClick={() => toggleRecipient(entry.id)}
                              className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                selected
                                  ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                                  : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--green-50)]'
                              }`}
                            >
                              <span className="flex items-center gap-1 truncate">
                                <i className="bi bi-people-fill shrink-0" aria-hidden="true"></i>
                                <span className="truncate">{entry.displayName}</span>
                              </span>
                              <span
                                className={`block text-[10px] font-normal truncate ${
                                  selected ? 'text-[#cfe3da]' : 'text-[var(--green-700)]'
                                }`}
                              >
                                {entry.internalAddress}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {staffEntries.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10.5px] font-extrabold text-[var(--green-900)] px-1">
                        অ্যাডমিন ও প্রশিক্ষকমণ্ডলী
                      </p>
                      <div className="grid sm:grid-cols-2 gap-1.5">
                        {staffEntries.map((entry) => {
                          const selected = selectedRecipientIds.includes(entry.id);
                          return (
                            <button
                              key={entry.id}
                              type="button"
                              onClick={() => toggleRecipient(entry.id)}
                              className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer ${
                                selected
                                  ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                                  : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--green-50)]'
                              }`}
                            >
                              <span className="font-bold block truncate">{entry.displayName}</span>
                              <span
                                className={`block text-[10px] truncate ${
                                  selected ? 'text-[#cfe3da]' : 'text-[var(--muted)]'
                                }`}
                              >
                                {entry.roleLabelBn}
                              </span>
                              <span
                                className={`block text-[10px] truncate ${
                                  selected ? 'text-[#e5f5ec]' : 'text-[var(--green-700)]'
                                }`}
                              >
                                {entry.internalAddress}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {studentEntries.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10.5px] font-extrabold text-[var(--green-900)] px-1">
                        শিক্ষার্থী / আবেদনকারী ({studentEntries.length})
                      </p>
                      <div className="grid sm:grid-cols-2 gap-1.5">
                        {studentEntries.slice(0, 40).map((entry) => {
                          const selected = selectedRecipientIds.includes(entry.id);
                          return (
                            <button
                              key={entry.id}
                              type="button"
                              onClick={() => toggleRecipient(entry.id)}
                              className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer ${
                                selected
                                  ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                                  : 'bg-white text-[var(--ink)] border-[var(--line)] hover:bg-[var(--green-50)]'
                              }`}
                            >
                              <span className="font-bold block truncate">{entry.displayName}</span>
                              {entry.subtitle && (
                                <span
                                  className={`block text-[10px] truncate ${
                                    selected ? 'text-[#cfe3da]' : 'text-[var(--muted)]'
                                  }`}
                                >
                                  {entry.subtitle}
                                </span>
                              )}
                              <span
                                className={`block text-[10px] truncate ${
                                  selected ? 'text-[#e5f5ec]' : 'text-[var(--green-700)]'
                                }`}
                              >
                                {entry.internalAddress}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {filteredDirectory.length === 0 && (
                    <p className="text-xs text-[var(--muted)] text-center py-3">
                      কোনো প্রাপক পাওয়া যায়নি।
                    </p>
                  )}
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="form-label" htmlFor="mailSubject">
                    বিষয় <span className="req">*</span>
                  </label>
                  <input
                    id="mailSubject"
                    type="text"
                    maxLength={200}
                    placeholder="বার্তার সংক্ষিপ্ত বিষয় লিখুন..."
                    className="form-control"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="mailLabel">
                    ক্যাটাগরি / লেবেল
                  </label>
                  <select
                    id="mailLabel"
                    className="form-select"
                    value={label}
                    onChange={(e) => setLabel(e.target.value as MailLabel)}
                  >
                    {ALL_MAIL_LABELS.map((lbl) => (
                      <option key={lbl} value={lbl}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label" htmlFor="mailBody">
                  মূল বার্তা <span className="req">*</span>
                </label>
                <textarea
                  id="mailBody"
                  rows={6}
                  maxLength={5000}
                  placeholder="আপনার বিস্তারিত বার্তা এখানে লিখুন..."
                  className="form-control"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                <p className="text-[11px] text-[var(--muted)] text-right mt-0.5 tabular-nums">
                  {body.length}/5000
                </p>
              </div>

              {/* Safe File Attachments */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ink)]">
                    ফাইল সংযুক্তি (ঐচ্ছিক, সর্বোচ্চ ২টি, প্রতিটি ≤ 500 KB)
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={attachments.length >= MAX_MAIL_ATTACHMENTS_PER_MSG}
                    className="px-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs font-bold text-[var(--green-900)] cursor-pointer disabled:opacity-50"
                  >
                    <i className="bi bi-paperclip mr-1" aria-hidden="true"></i> ফাইল যুক্ত করুন
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf,text/plain"
                    className="hidden"
                    onChange={handleAttachmentSelect}
                  />
                </div>
                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((att) => (
                      <span
                        key={att.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#fafbf9] border border-[var(--line)] text-xs"
                      >
                        <span className="font-semibold max-w-[160px] truncate">{att.name}</span>
                        <span className="text-[10.5px] text-[var(--muted)] tabular-nums">
                          ({formatBytes(att.sizeBytes)})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) => prev.filter((x) => x.id !== att.id))
                          }
                          className="bg-transparent border-0 p-0 text-[var(--bad)] font-bold cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--line)]">
                <div className="text-[11px] font-semibold min-h-[16px]">
                  {draftAutoSaveState === 'saving' && (
                    <span className="text-[var(--muted)]">
                      <i className="bi bi-arrow-repeat mr-1" aria-hidden="true"></i>
                      খসড়া সংরক্ষণ হচ্ছে...
                    </span>
                  )}
                  {draftAutoSaveState === 'saved' && (
                    <span className="text-[#059669]">
                      <i className="bi bi-cloud-check-fill mr-1" aria-hidden="true"></i>
                      স্বয়ংক্রিয় খসড়া সংরক্ষিত
                    </span>
                  )}
                  {draftAutoSaveState === 'error' && (
                    <span className="text-[var(--warn)]">
                      স্বয়ংক্রিয় সংরক্ষণ হয়নি
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setComposeOpen(false)}
                    className="px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold cursor-pointer"
                  >
                    বাতিল
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSendMail(true)}
                    className="px-4 py-2 rounded-xl border border-[#b6dfc7] bg-[var(--green-50)] text-[var(--green-900)] text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    খসড়া সংরক্ষণ
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSendMail(false)}
                    className="px-5 py-2 rounded-xl bg-[var(--green-900)] text-white text-xs font-bold border-0 cursor-pointer disabled:opacity-60"
                  >
                    <i className="bi bi-send-fill mr-1.5" aria-hidden="true"></i>
                    {sending ? 'পাঠানো হচ্ছে...' : 'মেইল পাঠান'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

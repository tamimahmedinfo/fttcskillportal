import type {
  InternalMailDirectoryEntry,
  InternalMailFolderCounts,
  InternalMailMessage,
  InternalMailViewItem,
  MailAttachment,
  MailFolder,
  MailLabel,
  MailRecipientState,
  MailUserKind,
} from '../types.ts';

export const ALL_MAIL_LABELS: MailLabel[] = [
  'সাধারণ',
  'ভর্তি',
  'পরীক্ষা ও ফলাফল',
  'পেমেন্ট',
  'উপস্থিতি',
  'জরুরি',
  'অফিশিয়াল নোটিশ',
];

export const ALLOWED_MAIL_ATTACHMENT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
]);

export const MAX_MAIL_ATTACHMENT_BYTES = 500 * 1024; // 500 KB per file
export const MAX_MAIL_ATTACHMENTS_PER_MSG = 2;
export const MAX_MAIL_SUBJECT_LEN = 200;
export const MAX_MAIL_BODY_LEN = 5000;
export const MAX_STUDENT_RECIPIENTS = 10;

export function buildInternalAddress(kind: MailUserKind, identifier: string): string {
  const clean = String(identifier || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'user';
  if (kind === 'admin') return `${clean}@fenchuganjttc.internal`;
  if (kind === 'trainer') return `${clean}@trainer.fenchuganjttc.internal`;
  if (kind === 'staff') return `${clean}@staff.fenchuganjttc.internal`;
  return `${clean}@student.fenchuganjttc.internal`;
}

export function normalizeMailLabel(value: unknown): MailLabel {
  const str = String(value || '').trim();
  return (ALL_MAIL_LABELS as string[]).includes(str) ? (str as MailLabel) : 'সাধারণ';
}

export function makeDefaultRecipientState(read = false): MailRecipientState {
  return {
    read,
    starred: false,
    archived: false,
    trashed: false,
    deletedPermanently: false,
  };
}

export function buildMailSnippet(body: string, maxLen = 110): string {
  const flat = String(body || '').replace(/\s+/g, ' ').trim();
  if (flat.length <= maxLen) return flat;
  return `${flat.slice(0, maxLen).trim()}…`;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((base64.length * 3) / 4);
}

export function sanitizeMailAttachment(raw: unknown, idx = 0): MailAttachment | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as { name?: unknown; mimeType?: unknown; dataUrl?: unknown };
  const dataUrl = String(item.dataUrl || '').trim();
  if (!dataUrl.startsWith('data:')) return null;
  const mimeMatch = dataUrl.match(/^data:([a-zA-Z0-9.+/-]+);base64,/);
  const detectedMime = mimeMatch ? mimeMatch[1].toLowerCase() : '';
  const declaredMime = String(item.mimeType || detectedMime).toLowerCase().trim();
  const mime = ALLOWED_MAIL_ATTACHMENT_MIMES.has(detectedMime) ? detectedMime : '';
  if (!mime || (declaredMime && declaredMime !== mime && !ALLOWED_MAIL_ATTACHMENT_MIMES.has(declaredMime))) {
    return null;
  }
  const sizeBytes = estimateDataUrlBytes(dataUrl);
  if (sizeBytes <= 0 || sizeBytes > MAX_MAIL_ATTACHMENT_BYTES) {
    return null;
  }
  const cleanName =
    String(item.name || `attachment-${idx + 1}`)
      .replace(/[\\/:*?"<>|\r\n]+/g, '_')
      .trim()
      .slice(0, 80) || `attachment-${idx + 1}`;
  return {
    id: `att-${Date.now()}-${idx}`,
    name: cleanName,
    mimeType: mime,
    sizeBytes,
    dataUrl,
  };
}

export function sanitizeMailAttachments(rawList: unknown): MailAttachment[] {
  if (!Array.isArray(rawList)) return [];
  const out: MailAttachment[] = [];
  for (let i = 0; i < rawList.length && out.length < MAX_MAIL_ATTACHMENTS_PER_MSG; i++) {
    const clean = sanitizeMailAttachment(rawList[i], i);
    if (clean) out.push(clean);
  }
  return out;
}

export function getParticipantMailState(
  msg: InternalMailMessage,
  userId: string
): MailRecipientState | null {
  if (msg.sender.id === userId) {
    return msg.senderState || makeDefaultRecipientState(true);
  }
  if (msg.isDraft) return null;
  const isRecipient = msg.recipients.some((r) => r.id === userId);
  if (!isRecipient) return null;
  return msg.recipientStates[userId] || makeDefaultRecipientState(false);
}

export function isUserInMailMessage(msg: InternalMailMessage, userId: string): boolean {
  if (msg.sender.id === userId) return true;
  if (msg.isDraft) return false;
  return msg.recipients.some((r) => r.id === userId);
}

export function doesMessageBelongToFolder(
  msg: InternalMailMessage,
  userId: string,
  folder: MailFolder
): boolean {
  const isSender = msg.sender.id === userId;
  const isRecipient = !msg.isDraft && msg.recipients.some((r) => r.id === userId);
  if (!isSender && !isRecipient) return false;

  const state = getParticipantMailState(msg, userId);
  if (!state || state.deletedPermanently) return false;

  if (folder === 'drafts') {
    return isSender && msg.isDraft && !state.trashed;
  }
  if (msg.isDraft) return false;

  if (folder === 'trash') {
    return Boolean(state.trashed);
  }
  if (state.trashed) return false;

  if (folder === 'starred') {
    return Boolean(state.starred);
  }
  if (folder === 'archive') {
    return Boolean(state.archived);
  }
  if (folder === 'sent') {
    return isSender && !state.archived;
  }
  // inbox
  return isRecipient && !state.archived;
}

export function computeMailFolderCounts(
  messages: InternalMailMessage[],
  userId: string
): InternalMailFolderCounts {
  let inbox = 0;
  let unreadInbox = 0;
  let starred = 0;
  let sent = 0;
  let drafts = 0;
  let archive = 0;
  let trash = 0;

  for (const msg of messages) {
    if (doesMessageBelongToFolder(msg, userId, 'inbox')) {
      inbox++;
      const state = getParticipantMailState(msg, userId);
      if (state && !state.read) unreadInbox++;
    }
    if (doesMessageBelongToFolder(msg, userId, 'starred')) starred++;
    if (doesMessageBelongToFolder(msg, userId, 'sent')) sent++;
    if (doesMessageBelongToFolder(msg, userId, 'drafts')) drafts++;
    if (doesMessageBelongToFolder(msg, userId, 'archive')) archive++;
    if (doesMessageBelongToFolder(msg, userId, 'trash')) trash++;
  }

  return { inbox, unreadInbox, starred, sent, drafts, archive, trash };
}

export function filterAndSortMailbox(
  messages: InternalMailMessage[],
  userId: string,
  folder: MailFolder,
  opts?: { q?: string; label?: string; unreadOnly?: boolean }
): InternalMailViewItem[] {
  const query = String(opts?.q || '').trim().toLowerCase();
  const labelFilter = String(opts?.label || '').trim();
  const unreadOnly = Boolean(opts?.unreadOnly);

  const threadCounts = new Map<string, number>();
  for (const m of messages) {
    if (isUserInMailMessage(m, userId)) {
      const st = getParticipantMailState(m, userId);
      if (st && !st.deletedPermanently) {
        threadCounts.set(m.threadId, (threadCounts.get(m.threadId) || 0) + 1);
      }
    }
  }

  const matched: InternalMailViewItem[] = [];
  for (const msg of messages) {
    if (!doesMessageBelongToFolder(msg, userId, folder)) continue;
    const state = getParticipantMailState(msg, userId);
    if (!state) continue;
    if (labelFilter && labelFilter !== 'সব' && msg.label !== labelFilter) continue;
    if (unreadOnly && state.read) continue;
    if (query) {
      const haystack = [
        msg.subject,
        msg.body,
        msg.label,
        msg.sender.displayName,
        msg.sender.internalAddress,
        msg.broadcastLabel || '',
        ...msg.recipients.map((r) => `${r.displayName} ${r.internalAddress}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) continue;
    }

    matched.push({
      id: msg.id,
      threadId: msg.threadId,
      subject: msg.subject,
      body: msg.body,
      snippet: buildMailSnippet(msg.body),
      label: msg.label,
      sender: msg.sender,
      recipients: msg.recipients,
      broadcastLabel: msg.broadcastLabel,
      attachments: msg.attachments,
      isDraft: msg.isDraft,
      isSender: msg.sender.id === userId,
      createdAt: msg.createdAt,
      updatedAt: msg.updatedAt,
      state,
      threadCount: threadCounts.get(msg.threadId) || 1,
    });
  }

  return matched.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function canSenderUseBroadcast(
  senderKind: MailUserKind,
  broadcastType: InternalMailDirectoryEntry['broadcastType'],
  targetId: string | undefined,
  allowedCourseIds: string[] = [],
  allowedBatchIds: string[] = []
): boolean {
  if (!broadcastType) return true;
  if (senderKind === 'student') return false;
  if (senderKind === 'admin' || senderKind === 'staff') return true;
  // trainer: can only broadcast to assigned courses or batches (plus all_trainers)
  if (broadcastType === 'all_trainers') return true;
  if (broadcastType === 'all_staff' || broadcastType === 'all_students') return false;
  if (broadcastType === 'course_students') {
    return Boolean(targetId && allowedCourseIds.includes(targetId));
  }
  if (broadcastType === 'batch_students') {
    return Boolean(targetId && allowedBatchIds.includes(targetId));
  }
  return false;
}

export function isValidMailFolder(value: unknown): MailFolder {
  const s = String(value || 'inbox').trim().toLowerCase();
  if (
    s === 'inbox' ||
    s === 'starred' ||
    s === 'sent' ||
    s === 'drafts' ||
    s === 'archive' ||
    s === 'trash'
  ) {
    return s;
  }
  return 'inbox';
}

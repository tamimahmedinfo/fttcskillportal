import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInternalAddress,
  canSenderUseBroadcast,
  computeMailFolderCounts,
  filterAndSortMailbox,
  makeDefaultRecipientState,
  sanitizeMailAttachment,
} from './internalMail';
import type { InternalMailMessage, MailParticipant } from '../types';

const ADMIN: MailParticipant = {
  id: 'admin:super_admin',
  kind: 'admin',
  displayName: 'প্রধান অ্যাডমিন',
  internalAddress: 'admin@fenchuganjttc.internal',
  roleLabelBn: 'প্রধান অ্যাডমিন',
};

const TRAINER: MailParticipant = {
  id: 'staff:usr-1',
  kind: 'trainer',
  displayName: 'তানভীর আহমেদ',
  internalAddress: 'tanvir@trainer.fenchuganjttc.internal',
  roleLabelBn: 'প্রশিক্ষক',
};

const STUDENT: MailParticipant = {
  id: 'student:01711111111',
  kind: 'student',
  displayName: 'মোঃ করিম',
  internalAddress: 'elw-101@student.fenchuganjttc.internal',
  roleLabelBn: 'প্রশিক্ষণার্থী',
};

test('buildInternalAddress formats clean role-scoped internal addresses', () => {
  assert.equal(buildInternalAddress('admin', 'admin'), 'admin@fenchuganjttc.internal');
  assert.equal(buildInternalAddress('trainer', 'Tanvir Ahmed'), 'tanvir-ahmed@trainer.fenchuganjttc.internal');
  assert.equal(buildInternalAddress('staff', 'acc_01'), 'acc_01@staff.fenchuganjttc.internal');
  assert.equal(buildInternalAddress('student', 'DBP-101'), 'dbp-101@student.fenchuganjttc.internal');
});

test('sanitizeMailAttachment accepts safe PDF/PNG and blocks SVG/HTML/oversized payloads', () => {
  const safePng = sanitizeMailAttachment({
    name: 'proof.png',
    mimeType: 'image/png',
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  });
  assert.ok(safePng);
  assert.equal(safePng?.mimeType, 'image/png');

  const blockedSvg = sanitizeMailAttachment({
    name: 'xss.svg',
    mimeType: 'image/svg+xml',
    dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
  });
  assert.equal(blockedSvg, null);

  const blockedHtml = sanitizeMailAttachment({
    name: 'bad.html',
    mimeType: 'text/html',
    dataUrl: 'data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4=',
  });
  assert.equal(blockedHtml, null);

  const big = 'A'.repeat(750 * 1024);
  const tooLarge = sanitizeMailAttachment({
    name: 'huge.txt',
    mimeType: 'text/plain',
    dataUrl: `data:text/plain;base64,${big}`,
  });
  assert.equal(tooLarge, null);
});

test('folder counts and filtering keep per-recipient state isolated', () => {
  const msgs: InternalMailMessage[] = [
    {
      id: 'm1',
      threadId: 't1',
      subject: 'ক্লাস রুটিন আপডেট',
      body: 'রবিবার সকাল ৯টায় প্র্যাকটিক্যাল ক্লাস শুরু হবে।',
      label: 'অফিশিয়াল নোটিশ',
      sender: ADMIN,
      recipients: [TRAINER, STUDENT],
      isDraft: false,
      createdAt: '2026-12-19T08:00:00.000Z',
      updatedAt: '2026-12-19T08:00:00.000Z',
      senderState: makeDefaultRecipientState(true),
      recipientStates: {
        [TRAINER.id]: { ...makeDefaultRecipientState(true), starred: true },
        [STUDENT.id]: { ...makeDefaultRecipientState(false), trashed: false },
      },
    },
    {
      id: 'm2',
      threadId: 't2',
      subject: 'খসড়া বার্তা',
      body: 'এটি খসড়া।',
      label: 'সাধারণ',
      sender: ADMIN,
      recipients: [STUDENT],
      isDraft: true,
      createdAt: '2026-12-19T09:00:00.000Z',
      updatedAt: '2026-12-19T09:00:00.000Z',
      senderState: makeDefaultRecipientState(true),
      recipientStates: {},
    },
  ];

  // Admin sees 1 sent, 1 draft, 0 inbox
  const adminCounts = computeMailFolderCounts(msgs, ADMIN.id);
  assert.equal(adminCounts.sent, 1);
  assert.equal(adminCounts.drafts, 1);
  assert.equal(adminCounts.inbox, 0);

  // Trainer read & starred m1, cannot see admin draft m2
  const trainerCounts = computeMailFolderCounts(msgs, TRAINER.id);
  assert.equal(trainerCounts.inbox, 1);
  assert.equal(trainerCounts.unreadInbox, 0);
  assert.equal(trainerCounts.starred, 1);
  assert.equal(trainerCounts.drafts, 0);

  // Student still has m1 unread in inbox
  const studentCounts = computeMailFolderCounts(msgs, STUDENT.id);
  assert.equal(studentCounts.inbox, 1);
  assert.equal(studentCounts.unreadInbox, 1);

  const searchRes = filterAndSortMailbox(msgs, STUDENT.id, 'inbox', { q: 'প্র্যাকটিক্যাল' });
  assert.equal(searchRes.length, 1);
  assert.equal(searchRes[0].id, 'm1');
});

test('canSenderUseBroadcast enforces strict student/trainer/admin broadcast permissions', () => {
  // Students can never broadcast
  assert.equal(canSenderUseBroadcast('student', 'all_students', undefined), false);
  assert.equal(canSenderUseBroadcast('student', 'all_staff', undefined), false);
  assert.equal(canSenderUseBroadcast('student', 'course_students', 'elw'), false);

  // Trainers can broadcast only to assigned courses/batches and all_trainers
  assert.equal(canSenderUseBroadcast('trainer', 'all_students', undefined, ['elw'], ['b1']), false);
  assert.equal(canSenderUseBroadcast('trainer', 'all_staff', undefined, ['elw'], ['b1']), false);
  assert.equal(canSenderUseBroadcast('trainer', 'course_students', 'elw', ['elw'], ['b1']), true);
  assert.equal(canSenderUseBroadcast('trainer', 'course_students', 'welding', ['elw'], ['b1']), false);
  assert.equal(canSenderUseBroadcast('trainer', 'batch_students', 'b1', ['elw'], ['b1']), true);
  assert.equal(canSenderUseBroadcast('trainer', 'batch_students', 'b2', ['elw'], ['b1']), false);

  // Admins and staff can broadcast broadly including all_staff
  assert.equal(canSenderUseBroadcast('admin', 'all_students', undefined), true);
  assert.equal(canSenderUseBroadcast('admin', 'all_staff', undefined), true);
  assert.equal(canSenderUseBroadcast('staff', 'all_staff', undefined), true);
  assert.equal(canSenderUseBroadcast('admin', 'course_students', 'welding'), true);
});

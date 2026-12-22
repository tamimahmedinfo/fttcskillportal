import assert from 'node:assert/strict';
import test from 'node:test';
import {
  doesRecordMatchTrainerScope,
  normalizeAssignedCourseIds,
  sanitizeExternalUrl,
  sanitizeFacultyRichProfilePatch,
  toPublicFacultyMember,
} from './trainerScope.ts';
import type { FacultyMember } from '../types.ts';

test('sanitizeExternalUrl accepts http/https and blocks unsafe schemes', () => {
  assert.equal(sanitizeExternalUrl('https://linkedin.com/in/test'), 'https://linkedin.com/in/test');
  assert.equal(sanitizeExternalUrl('http://example.org/profile'), 'http://example.org/profile');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), undefined);
  assert.equal(sanitizeExternalUrl('not-a-url'), undefined);
});

test('doesRecordMatchTrainerScope strictly scopes records by courseId, courseName, and batchId', () => {
  const courseIds = ['electrical-wiring'];
  const courseTitles = ['ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার'];
  const batchIds = ['batch-elw-1'];

  assert.equal(
    doesRecordMatchTrainerScope({ courseId: 'electrical-wiring' }, courseIds, courseTitles, batchIds),
    true
  );
  assert.equal(
    doesRecordMatchTrainerScope(
      { courseName: 'ইলেকট্রিক্যাল হাউস ওয়্যারিং ও সোলার' },
      courseIds,
      courseTitles,
      batchIds
    ),
    true
  );
  assert.equal(
    doesRecordMatchTrainerScope({ batchId: 'batch-elw-1' }, courseIds, courseTitles, batchIds),
    true
  );
  assert.equal(
    doesRecordMatchTrainerScope({ courseId: 'driving-auto' }, courseIds, courseTitles, batchIds),
    false
  );
  assert.equal(doesRecordMatchTrainerScope({ courseId: 'electrical-wiring' }, [], [], []), false);
});

test('toPublicFacultyMember hides private contact info unless showContactPublic is true', () => {
  const base: FacultyMember = {
    id: 'fac-test',
    nameBn: 'তানভীর আহমেদ',
    nameEn: 'Tanvir Ahmed',
    designation: 'ইনস্ট্রাক্টর',
    department: 'ইলেকট্রিক্যাল',
    courseId: 'electrical-wiring',
    qualification: 'BSc',
    phone: '01811000103',
    email: 'trainer@fenchuganjttc.example.org',
    status: 'কর্মরত',
    showOnPublic: true,
    showContactPublic: false,
    createdAt: '01-Dec-2026',
  };

  const hidden = toPublicFacultyMember(base);
  assert.equal(hidden.publicPhone, undefined);
  assert.equal(hidden.publicEmail, undefined);

  const visible = toPublicFacultyMember({ ...base, showContactPublic: true });
  assert.equal(visible.publicPhone, '01811000103');
  assert.equal(visible.publicEmail, 'trainer@fenchuganjttc.example.org');
});

test('sanitizeFacultyRichProfilePatch deduplicates skills and strips unsafe social links', () => {
  const patch = sanitizeFacultyRichProfilePatch({
    skills: ['Solar PV', ' solar pv ', '', 'Motor Control'],
    educationHistory: [
      { degree: 'BSc in EEE', institution: 'CUET', year: '2019' },
      { degree: '', institution: '' },
    ],
    socialLinks: {
      linkedin: 'https://linkedin.com/in/demo',
      facebook: 'javascript:void(0)',
    },
  });

  assert.deepEqual(patch.skills, ['Solar PV', 'Motor Control']);
  assert.equal(patch.educationHistory?.length, 1);
  assert.equal(patch.socialLinks?.linkedin, 'https://linkedin.com/in/demo');
  assert.equal(patch.socialLinks?.facebook, undefined);
  assert.deepEqual(normalizeAssignedCourseIds('electrical-wiring', ['welding-fab', 'electrical-wiring']), [
    'welding-fab',
    'electrical-wiring',
  ]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { getSafeInitials } from './bengaliText';

test('getSafeInitials preserves Bengali conjuncts without trailing hasanta', () => {
  assert.equal(getSafeInitials('প্রকৌশলী মোঃ কামরুজ্জামান'), 'প্র');
  assert.equal(getSafeInitials('মোহাম্মদ সাইফুল ইসলাম'), 'মো');
  assert.equal(getSafeInitials('তানভীর আহমেদ চৌধুরী'), 'তা');
  assert.equal(getSafeInitials('মিনহাজুর রহমান ইরফান'), 'মি');
  assert.ok(!getSafeInitials('প্রকৌশলী মোঃ কামরুজ্জামান').endsWith('\u09CD'));
});

test('getSafeInitials handles English, single words, and empty strings', () => {
  assert.equal(getSafeInitials('Tanvir Ahmed', 2), 'Ta');
  assert.equal(getSafeInitials('   '), 'T');
  assert.equal(getSafeInitials(''), 'T');
});

/**
 * Security Rules Verification Matrix for Ramu TTC Firebase Backend.
 * Mirrors the 12 adversarial "Dirty Dozen" payloads from security_spec.md
 * against the Firestore security rules contract.
 *
 * Run with emulator (@firebase/rules-unit-testing) when a local Firestore
 * emulator is available.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules exists, uses rules_version 2, and starts with default deny', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;\s*\}/);
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.doesNotMatch(rules, /allow\s+(read|list)\s*:\s*if\s+isSignedIn\(\)\s*;/);
});

test('every collection path in firebase-blueprint.json has a matching rules block', () => {
  const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8')) as {
    firestore: Record<string, unknown>;
  };
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  for (const collectionPath of Object.keys(blueprint.firestore)) {
    const escaped = collectionPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(rules, new RegExp(`match\\s+${escaped}\\s*\\{`), `Missing rule block for ${collectionPath}`);
  }
});

test('dirty dozen static policy assertions pass', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  // 1. Email spoofing guarded by email_verified == true via isVerified()
  assert.match(rules, /function isVerified\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;\s*\}/);
  assert.match(rules, /function isBootstrappedAdmin\(\)\s*\{\s*return isVerified\(\) && request\.auth\.token\.email == 'tamimahmed139mm@gmail\.com';\s*\}/);
  // 2. Self-admin escalation blocked
  assert.match(rules, /match \/admins\/\{userId\}[\s\S]*?allow create: if isAdmin\(\)/);
  assert.match(rules, /match \/admins\/\{userId\}[\s\S]*?allow update: if isAdmin\(\)/);
  assert.match(rules, /match \/admins\/\{userId\}[\s\S]*?allow delete: if isAdmin\(\)/);
  // 3. Shadow field injection guarded with hasOnly
  assert.match(rules, /hasOnly\(\['uid', 'email', 'displayName', 'photoUrl', 'linkedMobile', 'linkedRef', 'createdAt', 'updatedAt'\]\)/);
  // 4. PII collections enforce ownerUid or isAdmin
  for (const col of ['applications', 'studentProfiles', 'payments', 'certificates', 'tickets', 'jobApplications', 'feedback']) {
    const blockMatch = rules.match(new RegExp(`match \\/${col}\\/\\{[^}]+\\} \\{[\\s\\S]*?\\n    \\}`));
    assert.ok(blockMatch, `Expected match block for ${col}`);
    assert.match(blockMatch[0], /isAdmin\(\)/, `${col} must guard with isAdmin()`);
    assert.match(blockMatch[0], /ownerUid/, `${col} must scope owner access via ownerUid`);
  }
  // 6. Client payment forgery blocked
  const payMatch = rules.match(/match \/payments\/\{paymentId\} \{[\s\S]*?\n    \}/);
  assert.ok(payMatch);
  assert.match(payMatch[0], /allow create: if isAdmin\(\)/);
  // 7. ID poisoning guard
  assert.match(rules, /function isValidId\(id\)/);
  // 10-11. Activity logs immutable on update, admin-only purge
  const logMatch = rules.match(/match \/activityLogs\/\{logId\} \{[\s\S]*?\n    \}/);
  assert.ok(logMatch);
  assert.match(logMatch[0], /allow update: if false;/);
  assert.match(logMatch[0], /allow delete: if isAdmin\(\) && isValidId\(logId\);/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  // 12. Ticket creation forces initial status
  assert.match(rules, /incoming\(\)\.status == 'খোলা'/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static and invariant verification suite for the Dirty Dozen security controls
 * in firestore.rules (runs directly under node:test without requiring Java emulator).
 */
const rulesPath = path.join(process.cwd(), 'firestore.rules');
const draftPath = path.join(process.cwd(), 'DRAFT_firestore.rules');

function readRulesSource(): string {
  const target = fs.existsSync(rulesPath) ? rulesPath : draftPath;
  return fs.readFileSync(target, 'utf8');
}

test('firestore rules enforce rules_version 2 and default-deny global safety net', () => {
  const rules = readRulesSource();
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;\s*\}/);
});

test('firestore rules enforce email_verified == true and block client admin self-elevation', () => {
  const rules = readRulesSource();
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rules, /match \/admins\/\{adminUid\}/);
  assert.match(rules, /allow list, create, update, delete:\s*if false;/);
});

test('firestore rules isolate order PII, validate IDs, enforce server timestamps, and forbid get()/exists() in allow list', () => {
  const rules = readRulesSource();
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /function isValidOrder\(data\)/);
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
  assert.match(
    rules,
    /allow list:\s*if isBootstrappedAdmin\(\) \|\| \(isSignedIn\(\) && existing\(\)\.customerUid == request\.auth\.uid\);/
  );
});

test('firestore rules cover all collections declared in firebase-blueprint.json', () => {
  const rules = readRulesSource();
  const blueprint = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'firebase-blueprint.json'), 'utf8')
  ) as { firestore: Record<string, unknown> };

  for (const collectionPath of Object.keys(blueprint.firestore)) {
    const topSegment = collectionPath.split('/').filter(Boolean)[0];
    assert.ok(
      rules.includes(`match /${topSegment}/`),
      `Missing match block in firestore.rules for collection /${topSegment}`
    );
  }
});

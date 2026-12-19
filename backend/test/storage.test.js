import test from 'node:test';
import assert from 'node:assert/strict';
import { validateImageUpload, buildStorageKey } from '../src/storage.js';

const MAX = 5 * 1024 * 1024;

test('validateImageUpload accepts allowed image types under max size', () => {
  assert.deepEqual(validateImageUpload({ contentType: 'image/png', sizeBytes: 1024 }, MAX), {
    ok: true,
  });
  assert.deepEqual(validateImageUpload({ contentType: 'image/webp', sizeBytes: 2048 }, MAX), {
    ok: true,
  });
});

test('validateImageUpload rejects non-images, empty files, and oversized uploads', () => {
  assert.equal(validateImageUpload({ contentType: 'application/pdf', sizeBytes: 100 }, MAX).ok, false);
  assert.equal(validateImageUpload({ contentType: 'image/jpeg', sizeBytes: 0 }, MAX).ok, false);
  assert.equal(validateImageUpload({ contentType: 'image/jpeg', sizeBytes: MAX + 1 }, MAX).ok, false);
});

test('buildStorageKey namespaces by partyId and preserves mapped extension', () => {
  const key = buildStorageKey('party-123', 'photo.something', 'image/png');
  assert.match(key, /^parties\/party-123\/[0-9a-f-]+\.png$/);
});

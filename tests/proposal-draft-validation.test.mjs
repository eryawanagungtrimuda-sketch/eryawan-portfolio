import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeText,
  containsCampaignMetadata,
  hasPackageScopeConflict,
} from '../lib/proposal-draft-validation.mjs';

test('normalizeText trims whitespace and normalizes Windows line endings', () => {
  assert.equal(normalizeText('  Baris pertama\r\nBaris kedua  '), 'Baris pertama\nBaris kedua');
});

test('campaign metadata detection is case-insensitive and ignores missing values', () => {
  assert.equal(containsCampaignMetadata('Sumber promo: instagram-feed', ['instagram-feed', null]), true);
  assert.equal(containsCampaignMetadata('Proposal desain interior', [null, undefined, '']), false);
  assert.equal(containsCampaignMetadata('Nama kampanye biasa', ['kampanye-rahasia']), false);
});

test('Opsi 1 rejects claims that include 3D or technical working drawings', () => {
  assert.equal(hasPackageScopeConflict('Paket ini mencakup 3D Modeling dan render 3D.', 'opsi-1'), true);
  assert.equal(hasPackageScopeConflict('Paket ini termasuk gambar kerja teknis.', 'opsi-1'), true);
  assert.equal(hasPackageScopeConflict('Paket ini mencakup layout dan moodboard.', 'opsi-1'), false);
});

test('Opsi 2 rejects claims that working drawings are included', () => {
  assert.equal(hasPackageScopeConflict('Gambar kerja sudah termasuk dalam paket.', 'opsi-2'), true);
  assert.equal(hasPackageScopeConflict('Paket mencakup gambar kerja.', 'opsi-2'), true);
  assert.equal(hasPackageScopeConflict('Paket ini tidak mencakup gambar kerja.', 'opsi-2'), false);
});

test('packages without a defined conflict rule are not rejected by this narrow check', () => {
  assert.equal(hasPackageScopeConflict('Paket mencakup gambar kerja.', 'opsi-3'), false);
});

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
  assert.equal(containsCampaignMetadata('Sumber: IG', ['IG']), false);
});

test('campaign metadata detection rejects internal tracking terminology without stored values', () => {
  assert.equal(containsCampaignMetadata('Nilai utm_campaign tidak boleh ditampilkan.', []), true);
  assert.equal(containsCampaignMetadata('Nilai UTM Source tidak boleh ditampilkan.', []), true);
  assert.equal(containsCampaignMetadata('Catatan internal: metadata tracking promosi.', []), true);
  assert.equal(containsCampaignMetadata('Konteks promosi digunakan untuk atribusi kampanye.', []), true);
  assert.equal(containsCampaignMetadata('Sumber kampanye: Instagram.', []), true);
  assert.equal(containsCampaignMetadata('Medium promosi: social.', []), true);
  assert.equal(containsCampaignMetadata('Konten kampanye: promo akhir tahun.', []), true);
  assert.equal(containsCampaignMetadata('Klien ingin membuat kampanye promosi untuk produk baru.', []), false);
  assert.equal(containsCampaignMetadata('Tim klien merancang konten promosi untuk peluncuran produk.', []), false);
  assert.equal(containsCampaignMetadata('Proposal desain interior untuk kebutuhan hunian.', []), false);
});


test('stored campaign values avoid generic-word false positives and match distinctive values as whole terms', () => {
  assert.equal(containsCampaignMetadata('Proposal desain interior untuk kebutuhan hunian.', ['interior']), false);
  assert.equal(containsCampaignMetadata('Rencana desain interior modern.', ['interior']), false);
  assert.equal(containsCampaignMetadata('Proposal menyambut Lebaran.', ['lebaran']), true);
  assert.equal(containsCampaignMetadata('Proposal desain interior.', ['desain']), false);
  assert.equal(containsCampaignMetadata('Konten Instagram untuk portofolio.', ['instagram']), false);
  assert.equal(containsCampaignMetadata('Proposal untuk kampanye instagram-feed.', ['instagram-feed']), true);
  assert.equal(containsCampaignMetadata('Kampanye instagram-feed2026 sedang berjalan.', ['instagram-feed']), false);
  assert.equal(containsCampaignMetadata('Proposal untuk promo akhir tahun.', ['promo akhir tahun']), true);
  assert.equal(containsCampaignMetadata('Proposal desain interior.', ['IG']), false);
});

test('Opsi 1 rejects claims that include 3D or working drawings', () => {
  assert.equal(hasPackageScopeConflict('Paket ini mencakup 3D Modeling dan render 3D.', 'opsi-1'), true);
  assert.equal(hasPackageScopeConflict('Paket ini termasuk gambar kerja teknis.', 'opsi-1'), true);
  assert.equal(hasPackageScopeConflict('Paket ini mencakup gambar kerja.', 'opsi-1'), true);
  assert.equal(hasPackageScopeConflict('Paket ini tidak termasuk gambar kerja teknis.', 'opsi-1'), false);
  assert.equal(hasPackageScopeConflict('Paket ini tidak mencakup gambar kerja.', 'opsi-1'), false);
  assert.equal(hasPackageScopeConflict('Paket ini tidak akan mencakup gambar kerja.', 'opsi-1'), false);
  assert.equal(hasPackageScopeConflict('Paket ini menyertakan gambar kerja teknis.', 'opsi-1'), true);
  assert.equal(hasPackageScopeConflict('Paket ini dilengkapi dengan pemodelan 3D.', 'opsi-1'), true);
  assert.equal(hasPackageScopeConflict('Paket ini tidak akan dilengkapi dengan pemodelan 3D.', 'opsi-1'), false);
  assert.equal(hasPackageScopeConflict('Paket ini tidak akan dilengkapi dengan gambar kerja.', 'opsi-1'), false);
  assert.equal(hasPackageScopeConflict('Paket ini tidak akan menyertakan gambar kerja.', 'opsi-1'), false);
  assert.equal(hasPackageScopeConflict('Paket ini mencakup layout dan moodboard.', 'opsi-1'), false);
});

test('Opsi 2 rejects claims that working drawings are included but permits clear exclusions', () => {
  assert.equal(hasPackageScopeConflict('Gambar kerja sudah termasuk dalam paket.', 'opsi-2'), true);
  assert.equal(hasPackageScopeConflict('Paket mencakup gambar kerja.', 'opsi-2'), true);
  assert.equal(hasPackageScopeConflict('Gambar kerja akan disertakan dalam paket.', 'opsi-2'), true);
  assert.equal(hasPackageScopeConflict('Paket ini menyertakan gambar kerja.', 'opsi-2'), true);
  assert.equal(hasPackageScopeConflict('Paket ini tidak mencakup gambar kerja.', 'opsi-2'), false);
  assert.equal(hasPackageScopeConflict('Gambar kerja tidak termasuk dalam paket.', 'opsi-2'), false);
  assert.equal(hasPackageScopeConflict('Gambar kerja tidak akan disertakan dalam paket.', 'opsi-2'), false);
});

test('Opsi 3 and Opsi 4 reject promises of excluded editable/source files', () => {
  assert.equal(hasPackageScopeConflict('File sumber SketchUp termasuk dalam paket.', 'opsi-3'), true);
  assert.equal(hasPackageScopeConflict('File sumber SketchUp tidak termasuk dalam paket.', 'opsi-3'), false);
  assert.equal(hasPackageScopeConflict('File sumber SketchUp tidak akan termasuk dalam paket.', 'opsi-3'), false);
  assert.equal(hasPackageScopeConflict('Paket ini akan diberikan file AutoCAD.', 'opsi-4'), true);
  assert.equal(hasPackageScopeConflict('File AutoCAD tidak akan diberikan.', 'opsi-4'), false);
  assert.equal(hasPackageScopeConflict('File DWG tidak akan disertakan dalam paket.', 'opsi-3'), false);
  assert.equal(hasPackageScopeConflict('File DWG disertakan dalam hasil akhir.', 'opsi-3'), true);
  assert.equal(hasPackageScopeConflict('Paket menyediakan gambar kerja dalam format PDF.', 'opsi-3'), false);
});

test('Render Animation and undefined package IDs are not rejected by these package-specific checks', () => {
  assert.equal(hasPackageScopeConflict('Video animasi final MP4.', 'render-animation'), false);
  assert.equal(hasPackageScopeConflict('Paket mencakup gambar kerja.', 'unknown'), false);
});

test('Opsi 3 and Opsi 4 reject alternate promises of editable/source files', () => {
  assert.equal(hasPackageScopeConflict('Paket ini menyediakan file sumber SketchUp.', 'opsi-3'), true);
  assert.equal(hasPackageScopeConflict('File AutoCAD tersedia untuk diunduh.', 'opsi-4'), true);
  assert.equal(hasPackageScopeConflict('Paket ini tidak menyediakan file sumber SketchUp.', 'opsi-3'), false);
  assert.equal(hasPackageScopeConflict('File AutoCAD tidak tersedia untuk diunduh.', 'opsi-4'), false);
  assert.equal(hasPackageScopeConflict('File AutoCAD tidak akan tersedia untuk diunduh.', 'opsi-4'), false);
});

test('package scope checks reject explicit promise of working drawings in alternate wording', () => {
  assert.equal(hasPackageScopeConflict('Opsi 2 menyediakan gambar kerja untuk pelaksanaan.', 'opsi-2'), true);
  assert.equal(hasPackageScopeConflict('Opsi 2 tidak menyediakan gambar kerja.', 'opsi-2'), false);
});

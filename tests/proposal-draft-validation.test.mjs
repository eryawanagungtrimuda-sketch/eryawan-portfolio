import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeText,
  containsCampaignMetadata,
  hasPackageScopeConflict,
  expectedAreaPackagePrice,
  containsExpectedRupiahAmount,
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
  assert.equal(hasPackageScopeConflict('File sumber SketchUp tersedia untuk diunduh.', 'opsi-3'), true);
  assert.equal(hasPackageScopeConflict('Paket menyediakan file sumber AutoCAD.', 'opsi-4'), true);
  assert.equal(hasPackageScopeConflict('File sumber SketchUp dapat diunduh setelah proyek selesai.', 'opsi-3'), true);
  assert.equal(hasPackageScopeConflict('File sumber SketchUp tidak tersedia.', 'opsi-3'), false);
  assert.equal(hasPackageScopeConflict('File AutoCAD tidak disediakan.', 'opsi-4'), false);
  assert.equal(hasPackageScopeConflict('File DWG bisa di-download.', 'opsi-3'), true);
  assert.equal(hasPackageScopeConflict('File .skp tersedia untuk diunduh.', 'opsi-3'), true);
  assert.equal(hasPackageScopeConflict('Paket menyediakan file .layout.', 'opsi-3'), true);
  assert.equal(hasPackageScopeConflict('File .dxf disediakan setelah proyek selesai.', 'opsi-4'), true);
  assert.equal(hasPackageScopeConflict('File .dwg tidak termasuk dalam paket.', 'opsi-4'), false);
});

test('Render Animation and undefined package IDs are not rejected by these package-specific checks', () => {
  assert.equal(hasPackageScopeConflict('Video animasi final MP4.', 'render-animation'), false);
  assert.equal(hasPackageScopeConflict('Paket mencakup gambar kerja.', 'unknown'), false);
});

test('area package estimates use fixed rates and minimum fees, only for unambiguous areas', () => {
  assert.equal(expectedAreaPackagePrice('opsi-1', '75 m²'), 1875000);
  assert.equal(expectedAreaPackagePrice('opsi-2', '75'), 3750000);
  assert.equal(expectedAreaPackagePrice('opsi-3', '40 m2'), 6000000);
  assert.equal(expectedAreaPackagePrice('opsi-4', '100'), 15000000);
  assert.equal(expectedAreaPackagePrice('opsi-2', '50–75 m²'), null);
  assert.equal(expectedAreaPackagePrice('render-animation', '75'), null);
  assert.equal(expectedAreaPackagePrice('opsi-2', 'Belum diisi'), null);
});

test('proposal estimate validator accepts Indonesian Rupiah grouping and rejects mismatched amounts', () => {
  assert.equal(containsExpectedRupiahAmount('Estimasi biaya: Rp3.750.000.', 3750000), true);
  assert.equal(containsExpectedRupiahAmount('Estimasi biaya: Rp 3,750,000.', 3750000), true);
  assert.equal(containsExpectedRupiahAmount('Estimasi biaya: Rp3.500.000.', 3750000), false);
  assert.equal(containsExpectedRupiahAmount('Luas 75 m² dan 10 render.', 3750000), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeText,
  filterRoutineProposalExclusions,
  containsCampaignMetadata,
  hasPackageScopeConflict,
  expectedAreaPackagePrice,
  expectedAreaPackagePriceRange,
  containsExpectedRupiahAmount,
} from '../lib/proposal-draft-validation.mjs';

test('normalizeText trims whitespace and normalizes Windows line endings', () => {
  assert.equal(normalizeText('  Baris pertama\r\nBaris kedua  '), 'Baris pertama\nBaris kedua');
});

test('routine proposal exclusions hide source-file policy while preserving service scope exclusions', () => {
  assert.deepEqual(filterRoutineProposalExclusions([
    'Tidak termasuk pemodelan 3D dan render.',
    'Tidak termasuk gambar kerja teknis.',
    'File sumber SketchUp (.skp) dan SketchUp LayOut (.layout) tidak termasuk paket standar.',
    'File AutoCAD (.dwg/.dxf) tidak disediakan.',
    'File sumber sketch up tidak termasuk.',
  ]), [
    'Tidak termasuk pemodelan 3D dan render.',
    'Tidak termasuk gambar kerja teknis.',
  ]);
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

test('Opsi 3 and Opsi 4 reject alternate promises of editable/source files', () => {
  assert.equal(hasPackageScopeConflict('Paket ini menyediakan file sumber SketchUp.', 'opsi-3'), true);
  assert.equal(hasPackageScopeConflict('File AutoCAD tersedia untuk diunduh.', 'opsi-4'), true);
  assert.equal(hasPackageScopeConflict('Paket ini tidak menyediakan file sumber SketchUp.', 'opsi-3'), false);
  assert.equal(hasPackageScopeConflict('File AutoCAD tidak tersedia untuk diunduh.', 'opsi-4'), false);
  assert.equal(hasPackageScopeConflict('File AutoCAD tidak akan tersedia untuk diunduh.', 'opsi-4'), false);
});

test('Opsi 2 rejects a promise of working drawings phrased as menyediakan', () => {
  assert.equal(hasPackageScopeConflict('Opsi 2 menyediakan gambar kerja untuk pelaksanaan.', 'opsi-2'), true);
  assert.equal(hasPackageScopeConflict('Opsi 2 tidak menyediakan gambar kerja.', 'opsi-2'), false);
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

test('area package estimate ranges apply minimum fees at both endpoints', () => {
  assert.deepEqual(expectedAreaPackagePriceRange('opsi-2', '50–100 m²'), {
    minimum: 3000000,
    maximum: 5000000,
  });
  assert.deepEqual(expectedAreaPackagePriceRange('opsi-2', '50-75'), {
    minimum: 3000000,
    maximum: 3750000,
  });
  assert.deepEqual(expectedAreaPackagePriceRange('opsi-3', '50–100 m²'), {
    minimum: 6000000,
    maximum: 10000000,
  });
  assert.equal(expectedAreaPackagePriceRange('opsi-2', 'Belum diisi'), null);
  assert.equal(expectedAreaPackagePriceRange('opsi-2', '100–50 m²'), null);
});

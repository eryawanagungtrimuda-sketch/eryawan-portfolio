export function normalizeText(value) {
  return value.replace(/\r\n/g, '\n').trim();
}

export function filterRoutineProposalExclusions(exclusions) {
  return exclusions.filter((item) => !/file sumber|sketchup|sketch\s*up|\.skp|\.layout|autocad|\.dwg|\.dxf/i.test(item));
}

const INTERNAL_CAMPAIGN_TERMS = [
  /\butm(?:[_\s-]?(?:source|medium|campaign|content))?\b/i,
  /\bmetadata\s+(?:tracking|promosi|kampanye)\b/i,
  /\batribusi\s+(?:promosi|kampanye|tracking)\b/i,
  /\btracking\s+(?:promosi|kampanye|sumber)\b/i,
  /\bkonteks\s+(?:promosi|kampanye)\b/i,
  /\b(?:sumber|medium|konten)\s+(?:kampanye|promosi)\s*[:：]/i,
  /\b(?:kampanye|promosi)\s+(?:sumber|medium|konten|tracking)\s*[:：]/i,
];

const GENERIC_SINGLE_WORD_VALUES = new Set([
  'interior', 'desain', 'rumah', 'hotel', 'cafe', 'coffee',
  'instagram', 'facebook', 'google', 'website', 'referral', 'direct',
  'organik', 'organic', 'whatsapp', 'tiktok', 'pinterest', 'youtube',
  'linkedin', 'email', 'newsletter', 'promosi', 'kampanye',
]);

function isDistinctiveStoredValue(value) {
  const normalized = value.trim().toLocaleLowerCase('id-ID');
  // Avoid false positives for common single-word source/context values.
  // Other specific single-word campaign labels (for example "lebaran") are checked.
  return normalized.length >= 6 && (
    /[\s/_-]/.test(normalized) ||
    /\d/.test(normalized) ||
    !GENERIC_SINGLE_WORD_VALUES.has(normalized)
  );
}

function containsWholeStoredValue(text, value) {
  const escaped = value.trim().toLocaleLowerCase('id-ID')
    .replace(/[.*+?^$()|[\]\\]/g, '\\$&')
    .replace(/{/g, '\\{')
    .replace(/}/g, '\\}');
  const boundaryPattern = new RegExp(
    '(^|[^\\p{L}\\p{N}])' + escaped + '($|[^\\p{L}\\p{N}])',
    'u',
  );
  return boundaryPattern.test(text);
}

export function containsCampaignMetadata(text, values) {
  const normalizedOutput = text.toLocaleLowerCase('id-ID');
  const includesStoredValue = values
    .filter((value) => typeof value === 'string' && isDistinctiveStoredValue(value))
    .some((value) => containsWholeStoredValue(normalizedOutput, value));

  return includesStoredValue || INTERNAL_CAMPAIGN_TERMS.some((pattern) => pattern.test(text));
}


const AREA_PACKAGE_PRICING = {
  'opsi-1': { rate: 25000, minimum: 1500000 },
  'opsi-2': { rate: 50000, minimum: 3000000 },
  'opsi-3': { rate: 100000, minimum: 6000000 },
  'opsi-4': { rate: 150000, minimum: 9000000 },
};


// Calculate both endpoints for an explicitly stated area range, applying the package minimum fee.
export function expectedAreaPackagePriceRange(packageId, areaText) {
  const pricing = AREA_PACKAGE_PRICING[packageId];
  if (!pricing || typeof areaText !== 'string') return null;
  const match = areaText.trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:m²|m2)?\s*[-–—]\s*(\d+(?:[.,]\d+)?)\s*(?:m²|m2|meter persegi)?$/i);
  if (!match) return null;
  const lowerArea = Number(match[1].replace(',', '.'));
  const upperArea = Number(match[2].replace(',', '.'));
  if (!Number.isFinite(lowerArea) || !Number.isFinite(upperArea) || lowerArea <= 0 || upperArea < lowerArea || upperArea > 100000) return null;
  return {
    minimum: Math.max(pricing.rate * lowerArea, pricing.minimum),
    maximum: Math.max(pricing.rate * upperArea, pricing.minimum),
  };
}

// Only calculate when the inquiry contains one unambiguous area value, not a range.
export function expectedAreaPackagePrice(packageId, areaText) {
  const pricing = AREA_PACKAGE_PRICING[packageId];
  if (!pricing || typeof areaText !== 'string') return null;
  const match = areaText.trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:m²|m2|meter persegi)?$/i);
  if (!match) return null;
  const area = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(area) || area <= 0 || area > 100000) return null;
  return Math.max(pricing.rate * area, pricing.minimum);
}

export function containsExpectedRupiahAmount(text, amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return false;
  const digits = String(amount);
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '[\\s.,]?');
  const pattern = new RegExp('Rp\\s*' + grouped + '(?!\\d)', 'i');
  return pattern.test(text);
}

export function hasPackageScopeConflict(text, packageId) {
  const output = text.toLocaleLowerCase('id-ID')
    .replace(/\btidak\s+akan\s+(mencakup|disertai|beserta|termasuk|disertakan|diberikan|tersedia|dilengkapi dengan)\b/g, 'tidak $1')
    .replace(/\btidak\s+akan\s+disertakan\b/g, 'tidak disertakan')
    .replace(/\btidak\s+akan\s+(menyertakan|menyediakan)\b/g, 'tidak $1');
  if (packageId === 'opsi-1') {
    return /(?<!tidak )\b(mencakup|disertai|beserta|menyertakan|menyediakan|dilengkapi dengan)\b.{0,50}\b(pemodelan 3d|3d modeling|render 3d|gambar kerja(?: teknis)?)\b/.test(output)
      || /(?<!tidak )\b(?:termasuk|disertakan|akan disertakan|akan diberikan)\b.{0,50}\b(pemodelan 3d|3d modeling|render 3d|gambar kerja(?: teknis)?)\b/.test(output);
  }
  if (packageId === 'opsi-2') {
    return /\bgambar kerja\s+(?:(?:juga\s+)?(?:sudah\s+)?(?:termasuk|disertakan|akan diberikan)|akan\s+disertakan)\b/.test(output)
      || /(?<!tidak )\b(?:sudah termasuk|mencakup|menyertakan|menyediakan|disertakan|akan diberikan|akan disertakan)\b.{0,40}\bgambar kerja\b/.test(output);
  }

  if (packageId === 'opsi-3' || packageId === 'opsi-4') {
    return /\b(?:file|berkas)\s+(?:sumber\s+)?(?:autocad|sketchup|sketch\s*up|dwg|dxf)\b.{0,40}(?<!tidak )\b(?:termasuk|disertakan|akan diberikan|diberikan|menyediakan|tersedia(?:\s+untuk\s+diunduh)?)\b/.test(output)
      || /(?<!tidak )\b(?:termasuk|disertakan|akan diberikan|diberikan|menyediakan|tersedia(?:\s+untuk\s+diunduh)?)\b.{0,40}\b(?:file|berkas)\s+(?:sumber\s+)?(?:autocad|sketchup|sketch\s*up|dwg|dxf)\b/.test(output);
  }

  return false;
}

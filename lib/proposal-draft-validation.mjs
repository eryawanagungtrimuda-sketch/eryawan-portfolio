export function normalizeText(value) {
  return value.replace(/\r\n/g, '\n').trim();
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

export function hasPackageScopeConflict(text, packageId) {
  const output = text.toLocaleLowerCase('id-ID')
    .replace(/\btidak\s+akan\s+(mencakup|disertai|beserta|termasuk|disertakan|diberikan|dilengkapi dengan)\b/g, 'tidak $1')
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
    const inclusion = '(?:termasuk|disertakan|akan diberikan|diberikan|menyediakan|tersedia(?:\\s+untuk\\s+diunduh)?)';
    return new RegExp('\\\\b(?:file|berkas)\\\\s+(?:sumber\\\\s+)?(?:autocad|sketchup|sketch\\\\s*up)\\\\b.{0,40}(?<!tidak )\\\\b' + inclusion + '\\\\b').test(output)
      || new RegExp('(?<!tidak )\\\\b' + inclusion + '\\\\b.{0,40}\\\\b(?:file|berkas)\\\\s+(?:sumber\\\\s+)?(?:autocad|sketchup|sketch\\\\s*up)\\\\b').test(output)
      || new RegExp('\\\\b(?:file|berkas)\\\\s+(?:dwg|dxf)\\\\b.{0,40}(?<!tidak )\\\\b' + inclusion + '\\\\b').test(output)
      || new RegExp('(?<!tidak )\\\\b' + inclusion + '\\\\b.{0,40}\\\\b(?:file|berkas)\\\\s+(?:dwg|dxf)\\\\b').test(output);
  }
  return false;
}

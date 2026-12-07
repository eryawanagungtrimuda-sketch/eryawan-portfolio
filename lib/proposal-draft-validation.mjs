export function normalizeText(value) {
  return value.replace(/\r\n/g, '\n').trim();
}

export function containsCampaignMetadata(text, values) {
  const normalizedOutput = text.toLocaleLowerCase('id-ID');
  return values
    .filter((value) => typeof value === 'string' && value.trim().length >= 4)
    .some((value) => normalizedOutput.includes(value.trim().toLocaleLowerCase('id-ID')));
}

export function hasPackageScopeConflict(text, packageId) {
  const output = text.toLocaleLowerCase('id-ID').replace(/\btidak\s+akan\s+(mencakup|disertai|beserta|termasuk|disertakan|diberikan)\b/g, 'tidak $1');
  if (packageId === 'opsi-1') {
    return /(?<!tidak )\b(mencakup|disertai|beserta)\b.{0,50}\b(pemodelan 3d|3d modeling|render 3d|gambar kerja(?: teknis)?)\b/.test(output)
      || /(?<!tidak )\btermasuk\b.{0,50}\b(pemodelan 3d|3d modeling|render 3d|gambar kerja(?: teknis)?)\b/.test(output);
  }
  if (packageId === 'opsi-2') {
    return /\bgambar kerja\s+(?:juga\s+)?(?:sudah\s+)?(?:termasuk|disertakan|akan diberikan)\b/.test(output)
      || /(?<!tidak )\b(?:sudah termasuk|mencakup|disertakan|akan diberikan)\b.{0,40}\bgambar kerja\b/.test(output);
  }
  if (packageId === 'opsi-3' || packageId === 'opsi-4') {
    return /\b(?:file|berkas)\s+(?:sumber\s+)?(?:autocad|sketchup|sketch\s*up)\b.{0,40}(?<!tidak )\b(?:termasuk|disertakan|akan diberikan|diberikan)\b/.test(output)
      || /(?<!tidak )\b(?:termasuk|disertakan|akan diberikan|diberikan)\b.{0,40}\b(?:file|berkas)\s+(?:sumber\s+)?(?:autocad|sketchup|sketch\s*up)\b/.test(output)
      || /\b(?:file|berkas)\s+(?:dwg|dxf)\b.{0,40}(?<!tidak )\b(?:termasuk|disertakan|akan diberikan|diberikan)\b/.test(output)
      || /(?<!tidak )\b(?:termasuk|disertakan|akan diberikan|diberikan)\b.{0,40}\b(?:file|berkas)\s+(?:dwg|dxf)\b/.test(output);
  }
  return false;
}

export function normalizeText(value: string): string;
export function containsCampaignMetadata(
  text: string,
  values: Array<string | null | undefined>,
): boolean;
export function hasPackageScopeConflict(text: string, packageId: string | null): boolean;

export function normalizeText(value: string): string;
export function filterRoutineProposalExclusions(exclusions: string[]): string[];
export function containsCampaignMetadata(
  text: string,
  values: Array<string | null | undefined>,
): boolean;
export function hasPackageScopeConflict(text: string, packageId: string | null): boolean;
export function expectedAreaPackagePrice(packageId: string, areaText: string): number | null;
export function expectedAreaPackagePriceRange(packageId: string, areaText: string): { minimum: number; maximum: number } | null;
export function containsExpectedRupiahAmount(text: string, amount: number): boolean;

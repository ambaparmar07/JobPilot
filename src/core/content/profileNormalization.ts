import { CandidateProfile } from "../types/profile";
import { CustomQuestion } from "../types/question";

export interface NormalizedContentProfile extends CandidateProfile {
  customFieldsMap: Record<string, string>;
}

/**
 * Normalizes custom fields by merging saved custom fields with default custom fields,
 * de-duplicating case-insensitively by key (saved takes priority).
 */
export function mergeCustomFields(
  savedCustoms: CustomQuestion[] = [],
  defaultCustoms: CustomQuestion[] = []
): CustomQuestion[] {
  const merged: CustomQuestion[] = [...savedCustoms];
  for (const defItem of defaultCustoms) {
    if (!defItem || !defItem.key) continue;
    const exists = merged.some(
      (c) => c && c.key && c.key.toLowerCase() === defItem.key.toLowerCase()
    );
    if (!exists) {
      merged.push(defItem);
    }
  }
  return merged;
}

/**
 * Builds a fast lookup dictionary for custom fields where keys are lowercased.
 */
export function buildCustomFieldsMap(customFields: CustomQuestion[] = []): Record<string, string> {
  const map: Record<string, string> = {};
  for (const field of customFields) {
    if (field && field.key) {
      map[field.key.toLowerCase().trim()] = field.value ?? "";
    }
  }
  return map;
}

/**
 * Prepares and normalizes a candidate profile for content script autofill.
 * Faithfully mirrors the legacy fallback rules in scripts/content.js:
 * - Merges userProfile over base profile.
 * - Merges customFields case-insensitively.
 * - Falls back to defaultProfile for experienceDetails, previousCompany, middleName, and mobile.
 */
export function normalizeContentProfile(
  savedProfile?: Partial<CandidateProfile> | null,
  defaultProfile?: Partial<CandidateProfile> | null
): NormalizedContentProfile {
  const base = defaultProfile ? { ...defaultProfile } : {};
  const saved = savedProfile ? { ...savedProfile } : {};

  const savedCustoms = saved.customFields || [];
  const defaultCustoms = base.customFields || [];
  const mergedCustoms = mergeCustomFields(savedCustoms, defaultCustoms);

  const result: CandidateProfile = {
    ...base,
    ...saved,
    customFields: mergedCustoms,
  };

  if (!result.experienceDetails && base.experienceDetails) {
    result.experienceDetails = base.experienceDetails;
  }
  if (!result.previousCompany && base.previousCompany) {
    result.previousCompany = base.previousCompany;
  }
  if (result.middleName === undefined && base.middleName !== undefined) {
    result.middleName = base.middleName;
  }
  if (!result.mobile && base.mobile) {
    result.mobile = base.mobile;
  } else if (!result.mobile && result.phone) {
    result.mobile = result.phone;
  }

  const customFieldsMap = buildCustomFieldsMap(mergedCustoms);

  return {
    ...result,
    customFieldsMap,
  };
}

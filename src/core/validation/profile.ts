import type { CandidateProfile, WorkExperienceEntry, EducationEntry } from "../types/profile.js";
import type { CustomQuestion } from "../types/question.js";
import { isRecord, isString, isSerializableMetadata, type ValidationResult } from "./common.js";
import { validateCustomQuestion } from "./question.js";

/**
 * List of known string-typed profile fields.
 * Any of these, if present on the profile, MUST be a string.
 */
export const KNOWN_PROFILE_STRING_FIELDS: readonly string[] = [
  // PersonalInfo
  "firstName",
  "middleName",
  "lastName",
  "fullName",
  "email",
  "phone",
  "mobile",
  "phoneRaw",
  "phoneCountryCode",
  "dob",
  // LocationInfo
  "street",
  "city",
  "state",
  "country",
  "currentLocation",
  "currentAddress",
  "postalCode",
  // SocialLinks
  "linkedin",
  "github",
  "portfolio",
  "otherWebsite",
  // WorkExperience
  "currentTitle",
  "currentCompany",
  "previousCompany",
  "pastCompany",
  "employer",
  "startDateCurrent",
  "experienceYears",
  "experienceMonths",
  "totalExperience",
  "relevantExperience",
  "primaryRole",
  "organisationType",
  "experienceDetails",
  "workExperience",
  "skills",
  "headline",
  "summary",
  "coverLetter",
  // EducationInfo
  "highestQualification",
  "highestDegree",
  "degree",
  "major",
  "university",
  "educationCity",
  "educationStartYear",
  "graduationYear",
  "completionYear",
  "educationGpa",
  // CompensationInfo
  "currentSalary",
  "currentSalaryLocal",
  "currentSalaryUSD",
  "expectedSalary",
  "expectedSalaryLocal",
  "expectedSalaryUSD",
  "desiredSalary",
  "currentCtc",
  "expectedCtc",
  "salaryCurrency",
  "salaryPeriod",
  // PreferencesAndScreeners
  "noticePeriod",
  "availabilityToStart",
  "startDate",
  "experienceLevel",
  "cityCountry",
  "authorizedToWork",
  "requireSponsorship",
  "gender",
  "pronouns",
  "willingToRelocate",
  "remotePreference",
  "internshipType",
  "commitmentMonths",
  "unpaidStipendWilling",
  "hasOwnDevice",
  "entrepreneurshipInterest",
  "globalProfessionalInterest",
  "referrer",
  "howHeard",
  "reasonForLeaving",
  "whyThisCompany",
  "strengths",
  "weaknesses",
  // EmailTemplateInfo
  "emailSubject",
  "emailBody",
  "resumeFileName",
  "customResumeBase64",
  "customResumeName",
];

const KNOWN_STRING_FIELDS_SET = new Set(KNOWN_PROFILE_STRING_FIELDS);

/**
 * Validates an unknown value as a CandidateProfile.
 *
 * Rules:
 * - Must be a non-null object (not array, not primitive).
 * - Known string fields must be string if present (rejects number, boolean, array, object).
 * - customFields must be an array if present, and every element must pass validateCustomQuestion.
 * - Extra properties (for legacy backward compatibility) must be JSON-serializable (no functions, symbols).
 */
export function validateCandidateProfile(input: unknown): ValidationResult<CandidateProfile> {
  const errors: string[] = [];

  if (!isRecord(input)) {
    return {
      success: false,
      errors: ["CandidateProfile must be a non-null object"],
    };
  }

  const validProfile: CandidateProfile = {};

  // Validate known string fields
  for (const field of KNOWN_PROFILE_STRING_FIELDS) {
    const val = input[field];
    if (val !== undefined && val !== null) {
      if (!isString(val)) {
        errors.push(`CandidateProfile.${field} must be a string if provided`);
      } else {
        (validProfile as Record<string, unknown>)[field] = val;
      }
    }
  }

  // Validate customFields
  if (input.customFields !== undefined && input.customFields !== null) {
    if (!Array.isArray(input.customFields)) {
      errors.push("CandidateProfile.customFields must be an array if provided");
    } else {
      const validCustoms: CustomQuestion[] = [];
      for (let i = 0; i < input.customFields.length; i++) {
        const item = input.customFields[i];
        const res = validateCustomQuestion(item);
        if (!res.success) {
          errors.push(`CandidateProfile.customFields[${i}] is invalid: ${res.errors.join("; ")}`);
        } else {
          validCustoms.push(res.data);
        }
      }
      validProfile.customFields = validCustoms;
    }
  }

  // Validate workExperienceEntries
  if (input.workExperienceEntries !== undefined && input.workExperienceEntries !== null) {
    if (!Array.isArray(input.workExperienceEntries)) {
      errors.push("CandidateProfile.workExperienceEntries must be an array of objects if provided");
    } else {
      const validEntries: WorkExperienceEntry[] = [];
      for (let i = 0; i < input.workExperienceEntries.length; i++) {
        const item = input.workExperienceEntries[i];
        if (!isRecord(item)) {
          errors.push(`CandidateProfile.workExperienceEntries[${i}] must be an object`);
        } else {
          validEntries.push({
            company: isString(item.company) ? item.company : undefined,
            jobTitle: isString(item.jobTitle)
              ? item.jobTitle
              : isString(item.role)
                ? item.role
                : undefined,
            role: isString(item.role)
              ? item.role
              : isString(item.jobTitle)
                ? item.jobTitle
                : undefined,
            employmentType: isString(item.employmentType) ? item.employmentType : undefined,
            startDate: isString(item.startDate) ? item.startDate : undefined,
            endDate: isString(item.endDate) ? item.endDate : undefined,
            dates: isString(item.dates) ? item.dates : undefined,
            isCurrent: typeof item.isCurrent === "boolean" ? item.isCurrent : undefined,
            location: isString(item.location) ? item.location : undefined,
            description: isString(item.description) ? item.description : undefined,
            achievements: isString(item.achievements) ? item.achievements : undefined,
          });
        }
      }
      validProfile.workExperienceEntries = validEntries;
    }
  }

  // Validate educationEntries
  if (input.educationEntries !== undefined && input.educationEntries !== null) {
    if (!Array.isArray(input.educationEntries)) {
      errors.push("CandidateProfile.educationEntries must be an array of objects if provided");
    } else {
      const validEduEntries: EducationEntry[] = [];
      for (let i = 0; i < input.educationEntries.length; i++) {
        const item = input.educationEntries[i];
        if (!isRecord(item)) {
          errors.push(`CandidateProfile.educationEntries[${i}] must be an object`);
        } else {
          validEduEntries.push({
            institution: isString(item.institution)
              ? item.institution
              : isString(item.university)
                ? item.university
                : undefined,
            university: isString(item.university)
              ? item.university
              : isString(item.institution)
                ? item.institution
                : undefined,
            degree: isString(item.degree) ? item.degree : undefined,
            fieldOfStudy: isString(item.fieldOfStudy)
              ? item.fieldOfStudy
              : isString(item.major)
                ? item.major
                : undefined,
            major: isString(item.major)
              ? item.major
              : isString(item.fieldOfStudy)
                ? item.fieldOfStudy
                : undefined,
            startMonth: isString(item.startMonth) ? item.startMonth : undefined,
            startYear: isString(item.startYear) ? item.startYear : undefined,
            endMonth: isString(item.endMonth) ? item.endMonth : undefined,
            endYear: isString(item.endYear) ? item.endYear : undefined,
            isCurrent: typeof item.isCurrent === "boolean" ? item.isCurrent : undefined,
            startDate: isString(item.startDate) ? item.startDate : undefined,
            endDate: isString(item.endDate) ? item.endDate : undefined,
            graduationYear: isString(item.graduationYear) ? item.graduationYear : undefined,
            gpa: isString(item.gpa) ? item.gpa : undefined,
            coursework: isString(item.coursework) ? item.coursework : undefined,
          });
        }
      }
      validProfile.educationEntries = validEduEntries;
    }
  }

  // Handle email draft boolean flags if present
  if (typeof input.emailDraftIsAiGenerated === "boolean") {
    validProfile.emailDraftIsAiGenerated = input.emailDraftIsAiGenerated;
  }
  if (typeof input.emailDraftIsCustomEdited === "boolean") {
    validProfile.emailDraftIsCustomEdited = input.emailDraftIsCustomEdited;
  }

  // Validate extra arbitrary keys for legacy backward compatibility
  for (const [key, val] of Object.entries(input)) {
    if (
      key === "customFields" ||
      key === "workExperienceEntries" ||
      key === "educationEntries" ||
      key === "emailDraftIsAiGenerated" ||
      key === "emailDraftIsCustomEdited" ||
      KNOWN_STRING_FIELDS_SET.has(key)
    ) {
      continue;
    }
    if (val !== undefined) {
      if (!isSerializableMetadata(val)) {
        errors.push(
          `CandidateProfile.${key} contains a non-serializable value (functions, symbols are prohibited)`
        );
      } else {
        (validProfile as Record<string, unknown>)[key] = val;
      }
    }
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  return { success: true, data: validProfile };
}

/**
 * Type guard for CandidateProfile.
 */
export function isCandidateProfile(input: unknown): input is CandidateProfile {
  return validateCandidateProfile(input).success;
}

/**
 * Safe Migration for existing / legacy profiles.
 * Synthesizes dynamic workExperienceEntries and educationEntries if only flat scalar fields exist.
 */
export function migrateProfile(profile: CandidateProfile): CandidateProfile {
  const migrated: CandidateProfile = { ...profile };

  // 1. Synthesize workExperienceEntries if absent but scalar work experience exists
  if (
    (!migrated.workExperienceEntries || migrated.workExperienceEntries.length === 0) &&
    (migrated.currentCompany || migrated.currentTitle || migrated.workExperience)
  ) {
    migrated.workExperienceEntries = [
      {
        company: migrated.currentCompany || "",
        jobTitle: migrated.currentTitle || "",
        role: migrated.currentTitle || "",
        startDate: migrated.startDateCurrent || "",
        isCurrent: true,
        description: migrated.experienceDetails || migrated.workExperience || "",
      },
    ];
  }

  // 2. Synthesize educationEntries if absent but scalar education exists
  if (
    (!migrated.educationEntries || migrated.educationEntries.length === 0) &&
    (migrated.university || migrated.degree || migrated.highestDegree)
  ) {
    migrated.educationEntries = [
      {
        institution: migrated.university || "",
        university: migrated.university || "",
        degree: migrated.degree || migrated.highestDegree || migrated.highestQualification || "",
        fieldOfStudy: migrated.major || "",
        major: migrated.major || "",
        startDate: migrated.educationStartYear || "",
        graduationYear: migrated.graduationYear || migrated.completionYear || "",
        gpa: migrated.educationGpa || "",
      },
    ];
  }

  // 3. Synchronize legacy scalar fields from structured workExperienceEntries (source of truth)
  if (migrated.workExperienceEntries && migrated.workExperienceEntries.length > 0) {
    const currentEntry =
      migrated.workExperienceEntries.find((e) => e.isCurrent) || migrated.workExperienceEntries[0];
    if (currentEntry.company) {
      migrated.currentCompany = currentEntry.company;
    }
    const title = currentEntry.jobTitle || currentEntry.role;
    if (title) {
      migrated.currentTitle = title;
    }
  }

  // 4. Synchronize legacy scalar fields from structured educationEntries (source of truth)
  if (migrated.educationEntries && migrated.educationEntries.length > 0) {
    const firstEdu = migrated.educationEntries[0];
    const inst = firstEdu.institution || firstEdu.university;
    if (inst) {
      migrated.university = inst;
    }
    if (firstEdu.degree) {
      migrated.degree = firstEdu.degree;
      if (!migrated.highestDegree) migrated.highestDegree = firstEdu.degree;
      if (!migrated.highestQualification) migrated.highestQualification = firstEdu.degree;
    }
    const major = firstEdu.fieldOfStudy || firstEdu.major;
    if (major) {
      migrated.major = major;
    }
    if (firstEdu.graduationYear) {
      migrated.graduationYear = firstEdu.graduationYear;
    }
    if (firstEdu.gpa) {
      migrated.educationGpa = firstEdu.gpa;
    }
  }

  return migrated;
}

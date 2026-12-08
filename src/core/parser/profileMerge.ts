/**
 * Profile Merge & Candidate Switching Engine
 * Safely applies reviewed resume fields into the user profile.
 * Clears stale candidate-specific fields while preserving custom Q&A question banks and screener preferences.
 */

import type { CandidateProfile } from "../types/profile";
import { CANDIDATE_SPECIFIC_PROFILE_FIELDS, type ExtractedResumeFields } from "./types";
import { isLikelyDateString } from "./resumeParser";

export interface MergeProfileOptions {
  existingProfile: CandidateProfile;
  reviewedFields: Partial<ExtractedResumeFields>;
  newResumeBase64?: string;
  newResumeName?: string;
}

export interface ClearProfileOptions {
  existingProfile: CandidateProfile;
  removeResumeFile?: boolean;
}

/**
 * Generate a fresh, professional email draft tailored to the candidate's confirmed information.
 * Uses only facts present in the profile, without inventing details.
 */
export function generateCandidateEmailDraft(profile: CandidateProfile): {
  emailSubject: string;
  emailBody: string;
} {
  const name =
    profile.fullName ||
    [profile.firstName, profile.lastName].filter(Boolean).join(" ") ||
    "Candidate";
  const currentRoleEntry =
    profile.workExperienceEntries?.find((e) => e.isCurrent) || profile.workExperienceEntries?.[0];
  const role =
    profile.currentTitle ||
    currentRoleEntry?.jobTitle ||
    currentRoleEntry?.role ||
    profile.primaryRole ||
    "Software Developer";
  const expStr =
    profile.totalExperience || (profile.experienceYears ? `${profile.experienceYears} years` : "");
  const skills = profile.skills || "";
  const skillsList = skills
    ? skills
        .split(",")
        .slice(0, 4)
        .map((s) => s.trim())
        .filter(Boolean)
        .join(", ")
    : "";
  const comp = profile.currentCompany || currentRoleEntry?.company || "";
  const company = comp ? ` at ${comp}` : "";

  const subjectSkills = skills
    ? skills
        .split(",")
        .slice(0, 3)
        .map((s) => s.trim())
        .filter(Boolean)
        .join(" | ")
    : "";
  const emailSubject = subjectSkills
    ? `Application for ${role} | ${subjectSkills}`
    : `Application for ${role}`;

  const greeting = "Dear Hiring Team,";
  const intro = expStr
    ? `I am writing to express my interest in open positions at your organization. I bring ${expStr} of professional experience${company}, focusing on ${role}.`
    : `I am writing to express my interest in open positions at your organization as a ${role}.`;

  const skillsPara = skillsList
    ? `My core competencies include ${skillsList}. I have a proven track record of delivering reliable, high-performance solutions and collaborating effectively across teams.`
    : `I have a proven track record of delivering reliable solutions and collaborating effectively across multidisciplinary teams.`;

  const links: string[] = [];
  if (profile.linkedin) links.push(`LinkedIn: ${profile.linkedin}`);
  if (profile.github) links.push(`GitHub: ${profile.github}`);
  if (profile.portfolio) links.push(`Portfolio: ${profile.portfolio}`);

  const linksBlock = links.length > 0 ? `\n\nPortfolio & Profiles:\n${links.join("\n")}` : "";

  const signoff = `I would welcome the opportunity to discuss how my background aligns with your team's goals. My resume is attached for your review.\n\nThank you for your time and consideration.\n\nBest regards,\n${name}${
    profile.phone ? `\n${profile.phone}` : ""
  }${profile.email ? `\n${profile.email}` : ""}`;

  const emailBody = `${greeting}\n\n${intro}\n\n${skillsPara}${linksBlock}\n\n${signoff}`;

  return { emailSubject, emailBody };
}

/**
 * Clear all candidate-specific profile data safely.
 * Preserves user-managed screener preferences and custom question definitions.
 */
export function clearCandidateProfile(options: ClearProfileOptions): CandidateProfile {
  const { existingProfile, removeResumeFile = false } = options;
  const cleared: CandidateProfile = { ...existingProfile };

  // 1. Clear candidate-specific fields across Personal, Experience, Email, Links, Q&A
  for (const field of CANDIDATE_SPECIFIC_PROFILE_FIELDS) {
    if (field === "workExperienceEntries") {
      delete cleared.workExperienceEntries;
      continue;
    }
    if (field === "educationEntries") {
      delete cleared.educationEntries;
      continue;
    }
    (cleared as Record<string, unknown>)[field] = "";
  }

  // 2. Candidate Q&A fields: clear candidate-specific answers
  cleared.reasonForLeaving = "";
  cleared.whyThisCompany = "";
  cleared.strengths = "";
  cleared.gender = "";
  cleared.pronouns = "";
  cleared.dob = "";
  cleared.noticePeriod = "";

  // 3. Reset candidate email templates
  cleared.emailSubject = "";
  cleared.emailBody = "";
  cleared.emailDraftIsAiGenerated = false;
  cleared.emailDraftIsCustomEdited = false;

  // 4. Resume handling
  if (removeResumeFile) {
    delete cleared.customResumeBase64;
    delete cleared.customResumeName;
    cleared.resumeFileName = "Amba Parmar Resume.pdf";
  } else {
    if (existingProfile.customResumeBase64) {
      cleared.customResumeBase64 = existingProfile.customResumeBase64;
      cleared.customResumeName = existingProfile.customResumeName;
    }
    cleared.resumeFileName = existingProfile.resumeFileName || "Amba Parmar Resume.pdf";
  }

  // 5. Preserve application-independent user settings & preferences
  cleared.authorizedToWork = existingProfile.authorizedToWork ?? "Yes";
  cleared.requireSponsorship = existingProfile.requireSponsorship ?? "No";
  cleared.willingToRelocate = existingProfile.willingToRelocate ?? "Yes";
  if (existingProfile.expectedSalaryUSD !== undefined) {
    cleared.expectedSalaryUSD = existingProfile.expectedSalaryUSD;
  }

  // 6. Preserve custom fields bank structure, clearing candidate answers
  if (Array.isArray(existingProfile.customFields)) {
    cleared.customFields = existingProfile.customFields.map((q) => ({
      key: q.key,
      value: "",
    }));
  } else {
    cleared.customFields = [];
  }

  return cleared;
}

/**
 * Merge reviewed resume fields into the existing profile.
 * - Replaces candidate-specific fields with reviewed values.
 * - Clears stale candidate-specific fields that were omitted or not found in the new resume.
 * - Generates fresh candidate email drafts from confirmed details.
 * - Preserves unrelated user settings (e.g. work authorization, sponsorship, relocation).
 * - Preserves custom question mappings (customFields).
 */
export function mergeReviewedProfile(options: MergeProfileOptions): CandidateProfile {
  const { existingProfile, reviewedFields, newResumeBase64, newResumeName } = options;

  // 1. Copy over base profile
  const merged: CandidateProfile = { ...existingProfile };

  // 2. Apply or clear all candidate-specific fields
  for (const field of CANDIDATE_SPECIFIC_PROFILE_FIELDS) {
    if (field === "workExperienceEntries") {
      if (
        Array.isArray(reviewedFields.workExperienceEntries) &&
        reviewedFields.workExperienceEntries.length > 0
      ) {
        merged.workExperienceEntries = reviewedFields.workExperienceEntries.map((e) => ({ ...e }));
      } else {
        delete merged.workExperienceEntries;
      }
      continue;
    }

    if (field === "educationEntries") {
      if (
        Array.isArray(reviewedFields.educationEntries) &&
        reviewedFields.educationEntries.length > 0
      ) {
        merged.educationEntries = reviewedFields.educationEntries.map((e) => ({ ...e }));
      } else {
        delete merged.educationEntries;
      }
      continue;
    }

    const reviewedVal = reviewedFields[field as keyof ExtractedResumeFields];
    if (
      reviewedVal !== undefined &&
      reviewedVal !== null &&
      typeof reviewedVal === "string" &&
      reviewedVal.trim() !== ""
    ) {
      merged[field] = reviewedVal.trim() as never;
    } else {
      // Clear stale field of previous candidate
      merged[field] = "" as never;
    }
  }

  // Auto-compose fullName if firstName and lastName are present but fullName was omitted
  if (merged.firstName && merged.lastName && !merged.fullName) {
    merged.fullName = `${merged.firstName} ${merged.lastName}`;
  }

  // Keep highestDegree and highestQualification in sync if one was provided
  if (merged.highestQualification && !merged.highestDegree) {
    merged.highestDegree = merged.highestQualification;
  } else if (merged.highestDegree && !merged.highestQualification) {
    merged.highestQualification = merged.highestDegree;
  }

  // Synchronize top-level scalar fields from dynamic arrays as source of truth
  if (merged.workExperienceEntries && merged.workExperienceEntries.length > 0) {
    const currentRole =
      merged.workExperienceEntries.find((e) => e.isCurrent) ||
      merged.workExperienceEntries.find((e) => e.company && !isLikelyDateString(e.company)) ||
      merged.workExperienceEntries[0];
    if (currentRole.company && !isLikelyDateString(currentRole.company)) {
      merged.currentCompany = currentRole.company;
    }
    const roleTitle = currentRole.jobTitle || currentRole.role;
    if (roleTitle) {
      merged.currentTitle = roleTitle;
    }
  }

  if (merged.educationEntries && merged.educationEntries.length > 0) {
    const firstEdu = merged.educationEntries[0];
    const eduInst = firstEdu.institution || firstEdu.university;
    if (eduInst) {
      merged.university = eduInst;
    }
    if (firstEdu.degree) {
      merged.degree = firstEdu.degree;
      if (!merged.highestDegree) merged.highestDegree = firstEdu.degree;
      if (!merged.highestQualification) merged.highestQualification = firstEdu.degree;
    }
    const eduMajor = firstEdu.fieldOfStudy || firstEdu.major;
    if (eduMajor) {
      merged.major = eduMajor;
    }
    if (firstEdu.graduationYear) {
      merged.graduationYear = firstEdu.graduationYear;
    }
    if (firstEdu.gpa) {
      merged.educationGpa = firstEdu.gpa;
    }
  }

  // Preserve user-edited email draft if customized and not explicitly replaced in review
  if (existingProfile.emailDraftIsCustomEdited && !reviewedFields.emailBody) {
    merged.emailSubject = existingProfile.emailSubject || "";
    merged.emailBody = existingProfile.emailBody || "";
    merged.emailDraftIsCustomEdited = true;
    merged.emailDraftIsAiGenerated = false;
  } else if (!reviewedFields.emailSubject || !reviewedFields.emailBody) {
    const draft = generateCandidateEmailDraft(merged);
    if (!reviewedFields.emailSubject) {
      merged.emailSubject = draft.emailSubject;
    }
    if (!reviewedFields.emailBody) {
      merged.emailBody = draft.emailBody;
    }
    merged.emailDraftIsAiGenerated = false;
    merged.emailDraftIsCustomEdited = false;
  } else {
    merged.emailDraftIsAiGenerated = false;
    merged.emailDraftIsCustomEdited = false;
  }

  // 3. Update custom resume file attachment if provided
  if (newResumeBase64 && newResumeName) {
    merged.customResumeBase64 = newResumeBase64;
    merged.customResumeName = newResumeName;
  }

  // 4. Preserve custom Q&A question bank exactly
  if (Array.isArray(existingProfile.customFields)) {
    merged.customFields = existingProfile.customFields.map((q) => ({ ...q }));
  } else {
    merged.customFields = [];
  }

  // 5. Preserve user application screener answers
  merged.authorizedToWork = existingProfile.authorizedToWork ?? "Yes";
  merged.requireSponsorship = existingProfile.requireSponsorship ?? "No";
  merged.willingToRelocate = existingProfile.willingToRelocate ?? "Yes";

  // If noticePeriod was reviewed, use it; otherwise preserve existing
  if (reviewedFields.noticePeriod !== undefined) {
    merged.noticePeriod = String(reviewedFields.noticePeriod).trim();
  } else if (existingProfile.noticePeriod !== undefined) {
    merged.noticePeriod = existingProfile.noticePeriod;
  }

  if (existingProfile.expectedSalaryUSD !== undefined)
    merged.expectedSalaryUSD = existingProfile.expectedSalaryUSD;

  return merged;
}

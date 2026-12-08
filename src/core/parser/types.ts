/**
 * Types and interfaces for Resume Parsing and PDF Extraction.
 */

import type { CandidateProfile, WorkExperienceEntry, EducationEntry } from "../types/profile";

export interface PdfPageText {
  pageNumber: number;
  text: string;
}

export interface PdfExtractionResult {
  success: boolean;
  text: string;
  pages: PdfPageText[];
  pageCount: number;
  isScannedOrEmpty: boolean;
  error?: string;
}

export interface ExtractedResumeFields {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  city?: string;
  state?: string;
  country?: string;
  street?: string;
  postalCode?: string;
  currentAddress?: string;
  currentLocation?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  currentTitle?: string;
  currentCompany?: string;
  experienceYears?: string;
  experienceMonths?: string;
  totalExperience?: string;
  relevantExperience?: string;
  noticePeriod?: string;
  currentCtc?: string;
  expectedCtc?: string;
  salaryCurrency?: string;
  salaryPeriod?: string;
  skills?: string;
  summary?: string;
  university?: string;
  degree?: string;
  major?: string;
  highestQualification?: string;
  graduationYear?: string;
  educationGpa?: string;
  workExperience?: string;
  experienceDetails?: string;
  workExperienceEntries?: WorkExperienceEntry[];
  educationEntries?: EducationEntry[];
  emailSubject?: string;
  emailBody?: string;
}

export type FieldDetectionStatus = "detected" | "uncertain" | "empty";

export interface ResumeParseResult {
  fields: ExtractedResumeFields;
  detectionStatus: Record<keyof ExtractedResumeFields, FieldDetectionStatus>;
  detectedCount: number;
  uncertainCount?: number;
  rawText: string;
}

/**
 * Candidate-specific fields that belong exclusively to one candidate's resume.
 * When switching resumes, any of these fields that were not detected in the new resume
 * must be cleared rather than retaining the previous candidate's stale data.
 */
export const CANDIDATE_SPECIFIC_PROFILE_FIELDS: readonly (keyof CandidateProfile)[] = [
  "firstName",
  "middleName",
  "lastName",
  "fullName",
  "email",
  "phone",
  "mobile",
  "phoneRaw",
  "dob",
  "street",
  "city",
  "state",
  "country",
  "currentLocation",
  "currentAddress",
  "postalCode",
  "linkedin",
  "github",
  "portfolio",
  "otherWebsite",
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
  "workExperienceEntries",
  "skills",
  "headline",
  "summary",
  "coverLetter",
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
  "educationEntries",
  "currentCtc",
  "expectedCtc",
  "salaryCurrency",
  "salaryPeriod",
  "emailSubject",
  "emailBody",
  "reasonForLeaving",
  "whyThisCompany",
  "strengths",
];

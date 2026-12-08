/**
 * Extension entrypoint for Resume Parser
 * Exposes window.ResumeParser on the sidepanel / popup window.
 */

import { extractTextFromPdf } from "../core/parser/pdfExtractor";
import {
  parseResumeText,
  extractEducationEntries,
  extractWorkExperienceEntries,
} from "../core/parser/resumeParser";
import {
  mergeReviewedProfile,
  clearCandidateProfile,
  generateCandidateEmailDraft,
  type MergeProfileOptions,
  type ClearProfileOptions,
} from "../core/parser/profileMerge";
import { AiAssistantService } from "../core/ai/assistant";
import type { PdfExtractionResult, ResumeParseResult } from "../core/parser/types";
import type { CandidateProfile, WorkExperienceEntry, EducationEntry } from "../core/types/profile";

export interface ResumeParserAPI {
  extractTextFromPdf(data: ArrayBuffer | Uint8Array): Promise<PdfExtractionResult>;
  parseResumeText(rawText: string): ResumeParseResult;
  mergeReviewedProfile(options: MergeProfileOptions): CandidateProfile;
  clearCandidateProfile(options: ClearProfileOptions): CandidateProfile;
  generateCandidateEmailDraft(profile: CandidateProfile): {
    emailSubject: string;
    emailBody: string;
  };
  extractWorkExperienceEntries(sections: Record<string, string[]>): WorkExperienceEntry[];
  extractEducationEntries(sections: Record<string, string[]>): EducationEntry[];
  aiAssistant: AiAssistantService;
}

const aiAssistantInstance = new AiAssistantService();

export const ResumeParser: ResumeParserAPI = {
  extractTextFromPdf,
  parseResumeText,
  mergeReviewedProfile,
  clearCandidateProfile,
  generateCandidateEmailDraft,
  extractWorkExperienceEntries,
  extractEducationEntries,
  aiAssistant: aiAssistantInstance,
};

declare global {
  interface Window {
    ResumeParser?: ResumeParserAPI;
    JobPilotResumeParser?: ResumeParserAPI;
  }
}

if (typeof window !== "undefined") {
  window.ResumeParser = ResumeParser;
  window.JobPilotResumeParser = ResumeParser;
}

export default ResumeParser;

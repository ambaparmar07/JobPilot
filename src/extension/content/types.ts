import { CandidateProfile } from "../../core/types/profile";
import { NormalizedContentProfile } from "../../core/content/profileNormalization";

export interface ContentRuntimeState {
  currentProfile: NormalizedContentProfile;
  isGmail: boolean;
  isInjected: boolean;
}

export type ContentInboundMessage =
  | { action: "AUTOFILL_NOW" | "AUTOFILL" }
  | { action: "UPDATE_PROFILE"; profile?: Partial<CandidateProfile> }
  | { action: "EXTRACT_PAGE_EMAILS" }
  | { action: "FIND_EMAILS" }
  | { action: string; [key: string]: unknown };

export interface MessageResponseResult {
  status?: string;
  filledCount?: number;
  emails?: unknown[];
  error?: string;
  [key: string]: unknown;
}

/**
 * Background Service Worker Message Contracts and Shared Types.
 *
 * Models existing runtime message contracts between background.js,
 * content.js, and popup.js without altering the wire protocol.
 */

import type { LegacyEmailMatch, LegacyRankedEmail } from "../email/legacyAdapter.js";

// ---------------------------------------------------------------------------
// Inbound Messages to Background Service Worker
// ---------------------------------------------------------------------------

export interface SmartScanWebsiteRequest {
  action: "SMART_SCAN_WEBSITE";
  tabUrl: string;
  tabId?: number | null;
}

export interface CrawlUrlCandidateInfo {
  href?: string;
  text?: string;
  type?: string;
  score?: number;
}

export interface CrawlUrlRequest {
  action: "CRAWL_URL";
  url: string;
  candidateInfo?: CrawlUrlCandidateInfo;
}

export interface TriggerAutofillAllFramesRequest {
  action: "TRIGGER_AUTOFILL_ALL_FRAMES";
}

export type BackgroundInboundMessage =
  SmartScanWebsiteRequest | CrawlUrlRequest | TriggerAutofillAllFramesRequest;

// ---------------------------------------------------------------------------
// Outbound Messages from Background Service Worker
// ---------------------------------------------------------------------------

export interface AutofillNowMessage {
  action: "AUTOFILL_NOW";
}

export interface ExtractPageEmailsMessage {
  action: "EXTRACT_PAGE_EMAILS";
}

export type BackgroundOutboundMessage = AutofillNowMessage | ExtractPageEmailsMessage;

// ---------------------------------------------------------------------------
// Response Shapes
// ---------------------------------------------------------------------------

export interface SmartScanSuccessResponse {
  domain: string;
  baseDomain: string;
  total: number;
  emails: LegacyRankedEmail[];
}

export interface SmartScanErrorResponse {
  error: string;
  emails: LegacyRankedEmail[];
}

export type SmartScanResponse = SmartScanSuccessResponse | SmartScanErrorResponse;

export interface CrawlUrlSuccessResponse {
  emails: LegacyEmailMatch[];
  url: string;
  html: string;
}

export interface CrawlUrlErrorResponse {
  error: string;
  emails: LegacyEmailMatch[];
}

export type CrawlUrlResponse = CrawlUrlSuccessResponse | CrawlUrlErrorResponse;

export interface ExtractPageEmailsResponse {
  emails?: LegacyEmailMatch[];
}

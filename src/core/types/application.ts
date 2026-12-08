export type ApplicationStatus =
  "saved" | "applied" | "interviewing" | "rejected" | "offered" | "accepted" | "withdrawn";

export interface JobApplication {
  id: string;
  jobTitle: string;
  companyName: string;
  jobUrl?: string;
  source?: string;
  status: ApplicationStatus;
  appliedDate?: string;
  createdAt: string;
  updatedAt: string;
  notes?: string;
  metadata?: Record<string, unknown>;
}

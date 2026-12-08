import { describe, it, expect } from "vitest";
import {
  validateJobApplication,
  isJobApplication,
} from "../../../src/core/validation/application.js";
import type { ApplicationStatus } from "../../../src/core/types/application.js";

describe("JobApplication Runtime Validation", () => {
  const validApp = {
    id: "app-001",
    jobTitle: "Senior React Native Engineer",
    companyName: "Acme Tech",
    status: "applied" as ApplicationStatus,
    createdAt: "2026-10-04T10:00:00.000Z",
    updatedAt: "2026-10-04T10:00:00.000Z",
  };

  it("validates a minimal valid application", () => {
    const result = validateJobApplication(validApp);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.id).toBe("app-001");
      expect(result.data.jobTitle).toBe("Senior React Native Engineer");
      expect(result.data.companyName).toBe("Acme Tech");
      expect(result.data.status).toBe("applied");
      expect(result.data.createdAt).toBe("2026-10-04T10:00:00.000Z");
      expect(result.data.updatedAt).toBe("2026-10-04T10:00:00.000Z");
    }
    expect(isJobApplication(validApp)).toBe(true);
  });

  it("validates a full application with all optional fields", () => {
    const full = {
      ...validApp,
      jobUrl: "https://jobs.lever.co/acme/123",
      source: "Lever",
      appliedDate: "2026-10-04T10:05:00.000Z",
      notes: "Followed up via recruiter email",
      metadata: { matchScore: 95, tags: ["mobile", "remote"] },
    };
    const result = validateJobApplication(full);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.jobUrl).toBe("https://jobs.lever.co/acme/123");
      expect(result.data.source).toBe("Lever");
      expect(result.data.appliedDate).toBe("2026-10-04T10:05:00.000Z");
      expect(result.data.notes).toBe("Followed up via recruiter email");
      expect(result.data.metadata).toEqual({ matchScore: 95, tags: ["mobile", "remote"] });
    }
  });

  it("validates every allowed ApplicationStatus union member", () => {
    const statuses: ApplicationStatus[] = [
      "saved",
      "applied",
      "interviewing",
      "rejected",
      "offered",
      "accepted",
      "withdrawn",
    ];

    for (const status of statuses) {
      const res = validateJobApplication({ ...validApp, status });
      expect(res.success).toBe(true);
    }
  });

  it("rejects invalid status", () => {
    const res = validateJobApplication({ ...validApp, status: "pending_review" });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.errors[0]).toContain("status must be one of");
    }
  });

  it("rejects non-object input (null, primitive, array)", () => {
    expect(validateJobApplication(null).success).toBe(false);
    expect(validateJobApplication(undefined).success).toBe(false);
    expect(validateJobApplication("string").success).toBe(false);
    expect(validateJobApplication([]).success).toBe(false);
  });

  it("rejects missing or empty id", () => {
    const res1 = validateJobApplication({ ...validApp, id: "" });
    expect(res1.success).toBe(false);

    const res2 = validateJobApplication({ ...validApp, id: undefined });
    expect(res2.success).toBe(false);
  });

  it("rejects missing or empty jobTitle", () => {
    const res = validateJobApplication({ ...validApp, jobTitle: "   " });
    expect(res.success).toBe(false);
  });

  it("rejects missing or empty companyName", () => {
    const res = validateJobApplication({ ...validApp, companyName: "" });
    expect(res.success).toBe(false);
  });

  it("rejects invalid createdAt / updatedAt timestamps", () => {
    const res1 = validateJobApplication({ ...validApp, createdAt: "not-a-date" });
    expect(res1.success).toBe(false);

    const res2 = validateJobApplication({ ...validApp, updatedAt: 123456789 });
    expect(res2.success).toBe(false);
  });

  it("rejects invalid appliedDate if provided", () => {
    const res = validateJobApplication({ ...validApp, appliedDate: "invalid-date-string" });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.errors[0]).toContain("appliedDate must be a valid ISO 8601 date string");
    }
  });

  it("rejects non-string optional fields (jobUrl, source, notes)", () => {
    expect(validateJobApplication({ ...validApp, jobUrl: 123 }).success).toBe(false);
    expect(validateJobApplication({ ...validApp, source: true }).success).toBe(false);
    expect(validateJobApplication({ ...validApp, notes: ["an array"] }).success).toBe(false);
  });

  it("rejects non-serializable metadata", () => {
    const res = validateJobApplication({
      ...validApp,
      metadata: { callback: () => {} },
    });
    expect(res.success).toBe(false);
  });
});

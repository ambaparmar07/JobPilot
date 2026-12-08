import { describe, it, expect } from "vitest";
import { AiAssistantService } from "../../../src/core/ai/assistant";
import { LegacyFormMatcher } from "../../../src/core/matcher/legacyAdapter";
import { mergeReviewedProfile } from "../../../src/core/parser/profileMerge";
import type { CandidateProfile } from "../../../src/core/types/profile";

describe("Part A & B: Q&A Isolation, Profile Separation & Email Preservation", () => {
  const assistant = new AiAssistantService();

  const candidateA: CandidateProfile = {
    fullName: "Alice Morgan",
    firstName: "Alice",
    lastName: "Morgan",
    email: "alice@example.com",
    currentTitle: "Lead Frontend Engineer",
    currentCompany: "Alpha Tech",
    skills: "React, TypeScript, Next.js",
    summary: "Senior Frontend Engineer with 8 years of experience building design systems.",
    reasonForLeaving: "Seeking broader architectural leadership opportunities.",
    whyThisCompany: "Excited by your enterprise design system initiatives.",
    strengths: "Deep design systems expertise, component library architecture.",
    emailDraftIsCustomEdited: true,
    emailSubject: "Custom Subject: Application from Alice Morgan",
    emailBody: "Dear Hiring Team, I customized this personal message specifically.",
  };

  it("1. Ensures professional summary NEVER becomes the default reason for leaving", async () => {
    const profileWithoutReason: CandidateProfile = {
      fullName: "Bob Smith",
      currentTitle: "Backend Developer",
      skills: "Python, Django",
      summary: "Backend engineer focused on distributed microservices and database optimization.",
      reasonForLeaving: "", // Empty reason
    };

    const res = await assistant.answerQuestion({
      question: "Why do you want to leave your current company?",
      profile: profileWithoutReason,
    });

    expect(res.content).toBe("");
    expect(res.content).not.toContain("Backend engineer focused on");
    expect(res.missingFields).toContain("reasonForLeaving");
  });

  it("2. FormMatcher correctly maps reason-for-leaving field questions to reasonForLeaving, not summary", () => {
    const questions = [
      "Why do you want to leave your current company?",
      "Reason for leaving current employer",
      "Why are you leaving?",
      "Why looking to leave?",
      "Reason for change",
    ];

    for (const q of questions) {
      const match = LegacyFormMatcher.matchContext(q, candidateA);
      expect(match).not.toBeNull();
      expect(match?.key).toBe("reasonForLeaving");
      expect(match?.value).toBe("Seeking broader architectural leadership opportunities.");
    }
  });

  it("3. FormMatcher preserves distinct mappings for whyThisCompany, strengths, and summary", () => {
    const whyMatch = LegacyFormMatcher.matchContext("Why do you want to work here?", candidateA);
    expect(whyMatch?.key).toBe("whyThisCompany");
    expect(whyMatch?.value).toBe(candidateA.whyThisCompany);

    const strengthMatch = LegacyFormMatcher.matchContext(
      "What are your greatest strengths?",
      candidateA
    );
    expect(strengthMatch?.key).toBe("strengths");
    expect(strengthMatch?.value).toBe(candidateA.strengths);

    const summaryMatch = LegacyFormMatcher.matchContext(
      "Professional Summary / About You",
      candidateA
    );
    expect(summaryMatch?.key).toBe("summary");
    expect(summaryMatch?.value).toBe(candidateA.summary);
  });

  it("4. When importing a new candidate resume, prior candidate Q&A answers are not retained without review", () => {
    const candidateBReviewed = {
      fullName: "Bob Vance",
      firstName: "Bob",
      lastName: "Vance",
      email: "bob@vance.com",
      skills: "Refrigeration, Sales",
      // reasonForLeaving, whyThisCompany, strengths omitted/empty in new resume
    };

    const merged = mergeReviewedProfile({
      existingProfile: candidateA,
      reviewedFields: candidateBReviewed,
    });

    expect(merged.fullName).toBe("Bob Vance");
    expect(merged.reasonForLeaving).toBe("");
    expect(merged.whyThisCompany).toBe("");
    expect(merged.strengths).toBe("");
    expect(merged.reasonForLeaving).not.toBe(candidateA.reasonForLeaving);
  });

  it("5. Does not overwrite custom-edited email drafts silently during profile merge", () => {
    const updateWithSameCandidate = {
      skills: "React, TypeScript, Next.js, GraphQL", // updated skills
    };

    const merged = mergeReviewedProfile({
      existingProfile: candidateA,
      reviewedFields: updateWithSameCandidate,
    });

    // Custom draft is preserved
    expect(merged.emailDraftIsCustomEdited).toBe(true);
    expect(merged.emailSubject).toBe("Custom Subject: Application from Alice Morgan");
    expect(merged.emailBody).toBe(
      "Dear Hiring Team, I customized this personal message specifically."
    );
  });
});

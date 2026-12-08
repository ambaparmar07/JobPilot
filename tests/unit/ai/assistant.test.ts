import { describe, it, expect } from "vitest";
import { AiAssistantService } from "../../../src/core/ai/assistant";
import type { CandidateProfile } from "../../../src/core/types/profile";

describe("AiAssistantService - Grounded Draft Engine & Guardrails", () => {
  const assistant = new AiAssistantService();

  const confirmedProfile: CandidateProfile = {
    firstName: "Elena",
    lastName: "Rostova",
    fullName: "Elena Rostova",
    email: "elena.r@cloudops.dev",
    phone: "+1 (415) 555-0199",
    currentTitle: "Cloud Solutions Architect",
    currentCompany: "Skyline Cloud",
    totalExperience: "7 years",
    skills: "Kubernetes, Terraform, AWS, Go, Python",
    authorizedToWork: "Yes",
    requireSponsorship: "No",
    willingToRelocate: "Yes",
    noticePeriod: "30 days",
    currentCtc: "$165,000",
    expectedCtc: "$185,000",
    linkedin: "https://linkedin.com/in/elenarostova",
    github: "https://github.com/elenarostova",
  };

  const minimalProfile: CandidateProfile = {
    firstName: "Sam",
    lastName: "Fisher",
    email: "sam.fisher@stealth.io",
  };

  it("1. drafts email tailored to candidate profile and flags draft status requiring review", async () => {
    const result = await assistant.draftEmail({
      profile: confirmedProfile,
      companyName: "Acme Cloud Corp",
      jobTitle: "Senior Cloud Engineer",
    });

    expect(result.isDraft).toBe(true);
    expect(result.requiresReview).toBe(true);
    expect(result.content.subject).toContain(
      "Application for Senior Cloud Engineer at Acme Cloud Corp"
    );
    expect(result.content.body).toContain("Elena Rostova");
    expect(result.content.body).toContain("7 years");
    expect(result.content.body).toContain("Kubernetes");
    expect(result.content.body).toContain("https://linkedin.com/in/elenarostova");
    expect(result.sourceFactsUsed).toContain("fullName");
    expect(result.sourceFactsUsed).toContain("skills");
  });

  it("2. does NOT fabricate CTC or notice period when missing from profile", async () => {
    // Missing CTC
    const ctcResult = await assistant.answerQuestion({
      question: "What is your current CTC and expected CTC?",
      profile: minimalProfile,
    });

    expect(ctcResult.content).toBe("");
    expect(ctcResult.missingFields).toContain("currentCtc");
    expect(ctcResult.requiresReview).toBe(true);

    // Missing Notice Period
    const noticeResult = await assistant.answerQuestion({
      question: "What is your notice period?",
      profile: minimalProfile,
    });

    expect(noticeResult.content).toBe("");
    expect(noticeResult.missingFields).toContain("noticePeriod");
  });

  it("3. answers CTC, notice, work auth from confirmed facts when present", async () => {
    const ctcResult = await assistant.answerQuestion({
      question: "What is your current CTC?",
      profile: confirmedProfile,
    });
    expect(ctcResult.content).toBe("$165,000");

    const expectedResult = await assistant.answerQuestion({
      question: "What is your expected salary?",
      profile: confirmedProfile,
    });
    expect(expectedResult.content).toBe("$185,000");

    const noticeResult = await assistant.answerQuestion({
      question: "What is your notice period?",
      profile: confirmedProfile,
    });
    expect(noticeResult.content).toBe("30 days");

    const authResult = await assistant.answerQuestion({
      question: "Are you authorized to work in the United States?",
      profile: confirmedProfile,
    });
    expect(authResult.content).toBe("Yes");
  });

  it("4. drafts professional responses for common application questions using confirmed candidate facts and isolates reason for leaving", async () => {
    const whyResult = await assistant.answerQuestion({
      question: "Why do you want to work here?",
      profile: confirmedProfile,
      companyName: "Stripe",
    });

    expect(whyResult.isDraft).toBe(true);
    expect(whyResult.content).toContain("Stripe");
    expect(whyResult.content).toContain("Cloud Solutions Architect");
    expect(whyResult.content).toContain("Kubernetes");

    const strengthsResult = await assistant.answerQuestion({
      question: "What are your key strengths?",
      profile: confirmedProfile,
    });

    expect(strengthsResult.isDraft).toBe(true);
    expect(strengthsResult.content).toContain("Kubernetes, Terraform");

    // Profile with summary but no reason for leaving must NOT leak summary into reason for leaving
    const profileWithSummary: CandidateProfile = {
      ...confirmedProfile,
      summary:
        "Experienced Cloud Architect specializing in distributed systems and high availability.",
      reasonForLeaving: "",
    };

    const reasonMissingResult = await assistant.answerQuestion({
      question: "What is your reason for leaving your current company?",
      profile: profileWithSummary,
    });
    // Never copy summary into reason for leaving
    expect(reasonMissingResult.content).toBe("");
    expect(reasonMissingResult.content).not.toContain("Experienced Cloud Architect");
    expect(reasonMissingResult.missingFields).toContain("reasonForLeaving");

    // When reasonForLeaving is explicitly user-provided, use it
    const profileWithReason: CandidateProfile = {
      ...profileWithSummary,
      reasonForLeaving:
        "Seeking broader technical scope and leadership impact in scalable cloud infrastructure.",
    };

    const reasonApprovedResult = await assistant.answerQuestion({
      question: "Why do you want to leave current company?",
      profile: profileWithReason,
    });
    expect(reasonApprovedResult.content).toBe(
      "Seeking broader technical scope and leadership impact in scalable cloud infrastructure."
    );
    expect(reasonApprovedResult.sourceFactsUsed).toContain("reasonForLeaving");
  });
});

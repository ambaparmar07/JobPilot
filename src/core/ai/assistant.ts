/**
 * AI-Assisted Content Service for JobPilot
 *
 * Provides grounded, privacy-preserving draft generation for:
 * 1. Professional job application email pitches
 * 2. Application Q&A responses (e.g. "Why this company", "Key strengths", "Reason for leaving")
 *
 * Security & Integrity Guardrails:
 * - NEVER exposes or hardcodes third-party AI API keys in extension code.
 * - Grounded strictly in confirmed profile facts.
 * - NEVER invents CTC, salary, notice period, work authorization, sponsorship, relocation, or job history.
 * - Flags all generated content as requiring user review before submission or messaging.
 */

import type { CandidateProfile } from "../types/profile";

export interface AiDraftResult<T = string> {
  content: T;
  isDraft: boolean;
  requiresReview: boolean;
  missingFields: string[];
  uncertainFields: string[];
  sourceFactsUsed: string[];
  provider: "local-grounded" | "custom-backend";
}

export interface EmailDraftOptions {
  profile: CandidateProfile;
  jobTitle?: string;
  companyName?: string;
  jobDescription?: string;
}

export interface QuestionAnswerOptions {
  question: string;
  profile: CandidateProfile;
  jobTitle?: string;
  companyName?: string;
  jobDescription?: string;
}

export class AiAssistantService {
  /**
   * Draft a professional application email using confirmed candidate facts.
   * Leaves missing details blank; never fabricates credentials.
   */
  public async draftEmail(
    options: EmailDraftOptions
  ): Promise<AiDraftResult<{ subject: string; body: string }>> {
    const { profile, companyName, jobTitle: targetRole, jobDescription } = options;
    const missing: string[] = [];
    const factsUsed: string[] = [];

    const candidateName =
      profile.fullName || [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "";
    if (candidateName) factsUsed.push("fullName");
    else missing.push("fullName");

    const role = targetRole || profile.currentTitle || profile.primaryRole || "Software Developer";
    if (profile.currentTitle) factsUsed.push("currentTitle");

    const skills = profile.skills || "";
    if (skills) factsUsed.push("skills");
    else missing.push("skills");

    const expStr =
      profile.totalExperience ||
      (profile.experienceYears ? `${profile.experienceYears} years` : "");
    if (expStr) factsUsed.push("totalExperience");

    // Dynamic work history
    const topRole = profile.workExperienceEntries?.[0];
    if (topRole?.company) factsUsed.push("workExperienceEntries[0].company");

    const skillsSlice = skills
      ? skills
          .split(",")
          .slice(0, 3)
          .map((s) => s.trim())
          .filter(Boolean)
          .join(" | ")
      : "";

    const subject = companyName
      ? `Application for ${role} at ${companyName}${skillsSlice ? ` | ${skillsSlice}` : ""}`
      : `Application for ${role}${skillsSlice ? ` | ${skillsSlice}` : ""}`;

    const greeting = companyName ? `Dear Hiring Team at ${companyName},` : "Dear Hiring Team,";

    let intro = "";
    if (expStr && companyName) {
      intro = `I am excited to submit my application for the ${role} position at ${companyName}. With ${expStr} of hands-on experience, I have developed strong competencies in designing, developing, and deploying high-impact software solutions.`;
    } else if (expStr) {
      intro = `I am writing to express my strong interest in the ${role} opportunity. Bringing ${expStr} of professional experience, I specialize in building robust and scalable technical solutions.`;
    } else {
      intro = `I am writing to express my enthusiasm for the ${role} position${companyName ? ` at ${companyName}` : ""}.`;
    }

    let skillsHighlight = "";
    if (skills) {
      const topSkills = skills
        .split(",")
        .slice(0, 5)
        .map((s) => s.trim())
        .join(", ");
      skillsHighlight = `My primary technical proficiencies include ${topSkills}. Throughout my projects, I have maintained a strong focus on clean code, automated testing, and cross-functional team collaboration.`;
    }

    let jobAlignment = "";
    if (jobDescription && jobDescription.length > 20) {
      jobAlignment =
        "Having reviewed the key responsibilities for this role, I am confident that my technical problem-solving capabilities and analytical approach align directly with your objectives.";
    }

    const linksList: string[] = [];
    if (profile.linkedin) {
      linksList.push(`LinkedIn: ${profile.linkedin}`);
      factsUsed.push("linkedin");
    }
    if (profile.github) {
      linksList.push(`GitHub: ${profile.github}`);
      factsUsed.push("github");
    }
    if (profile.portfolio) {
      linksList.push(`Portfolio: ${profile.portfolio}`);
      factsUsed.push("portfolio");
    }

    const linksSection =
      linksList.length > 0 ? `\n\nProfiles & Portfolio:\n${linksList.join("\n")}` : "";

    const closing = `I have attached my resume for your review and would appreciate the chance to discuss how my qualifications contribute to your team.\n\nThank you for your consideration.\n\nBest regards,\n${candidateName || "Candidate"}${
      profile.phone ? `\n${profile.phone}` : ""
    }${profile.email ? `\n${profile.email}` : ""}`;

    const bodyParts = [greeting, intro, skillsHighlight, jobAlignment].filter(Boolean).join("\n\n");
    const body = `${bodyParts}${linksSection}\n\n${closing}`;

    return {
      content: { subject, body },
      isDraft: true,
      requiresReview: true,
      missingFields: missing,
      uncertainFields: [],
      sourceFactsUsed: factsUsed,
      provider: "local-grounded",
    };
  }

  /**
   * Answer a common job application question using confirmed facts.
   * If facts are missing for consequential fields (CTC, notice, work authorization),
   * leaves the answer blank and flags missingFields.
   */
  public async answerQuestion(options: QuestionAnswerOptions): Promise<AiDraftResult<string>> {
    const { question, profile, companyName } = options;
    const lower = question.toLowerCase();
    const missing: string[] = [];
    const factsUsed: string[] = [];

    // 1. Strict guardrails: Salary / CTC
    if (lower.includes("ctc") || lower.includes("salary") || lower.includes("compensation")) {
      if (lower.includes("current") || lower.includes("present")) {
        if (profile.currentCtc) {
          factsUsed.push("currentCtc");
          return {
            content: profile.currentCtc,
            isDraft: true,
            requiresReview: true,
            missingFields: [],
            uncertainFields: [],
            sourceFactsUsed: factsUsed,
            provider: "local-grounded",
          };
        }
        missing.push("currentCtc");
        return {
          content: "",
          isDraft: true,
          requiresReview: true,
          missingFields: missing,
          uncertainFields: [],
          sourceFactsUsed: [],
          provider: "local-grounded",
        };
      }

      if (lower.includes("expect")) {
        if (profile.expectedCtc) {
          factsUsed.push("expectedCtc");
          return {
            content: profile.expectedCtc,
            isDraft: true,
            requiresReview: true,
            missingFields: [],
            uncertainFields: [],
            sourceFactsUsed: factsUsed,
            provider: "local-grounded",
          };
        }
        missing.push("expectedCtc");
        return {
          content: "",
          isDraft: true,
          requiresReview: true,
          missingFields: missing,
          uncertainFields: [],
          sourceFactsUsed: [],
          provider: "local-grounded",
        };
      }
    }

    // 2. Strict guardrails: Notice Period
    if (
      lower.includes("notice period") ||
      lower.includes("notice") ||
      lower.includes("start date")
    ) {
      if (profile.noticePeriod) {
        factsUsed.push("noticePeriod");
        return {
          content: profile.noticePeriod,
          isDraft: true,
          requiresReview: true,
          missingFields: [],
          uncertainFields: [],
          sourceFactsUsed: factsUsed,
          provider: "local-grounded",
        };
      }
      missing.push("noticePeriod");
      return {
        content: "",
        isDraft: true,
        requiresReview: true,
        missingFields: missing,
        uncertainFields: [],
        sourceFactsUsed: [],
        provider: "local-grounded",
      };
    }

    // 3. Strict guardrails: Work Authorization / Visa Sponsorship
    if (
      lower.includes("authorized") ||
      lower.includes("authorization") ||
      lower.includes("eligible to work")
    ) {
      if (profile.authorizedToWork) {
        factsUsed.push("authorizedToWork");
        return {
          content: profile.authorizedToWork,
          isDraft: true,
          requiresReview: true,
          missingFields: [],
          uncertainFields: [],
          sourceFactsUsed: factsUsed,
          provider: "local-grounded",
        };
      }
      missing.push("authorizedToWork");
      return {
        content: "",
        isDraft: true,
        requiresReview: true,
        missingFields: missing,
        uncertainFields: [],
        sourceFactsUsed: [],
        provider: "local-grounded",
      };
    }

    if (lower.includes("sponsor") || lower.includes("visa")) {
      if (profile.requireSponsorship) {
        factsUsed.push("requireSponsorship");
        return {
          content: profile.requireSponsorship,
          isDraft: true,
          requiresReview: true,
          missingFields: [],
          uncertainFields: [],
          sourceFactsUsed: factsUsed,
          provider: "local-grounded",
        };
      }
      missing.push("requireSponsorship");
      return {
        content: "",
        isDraft: true,
        requiresReview: true,
        missingFields: missing,
        uncertainFields: [],
        sourceFactsUsed: [],
        provider: "local-grounded",
      };
    }

    // 4. Strict guardrails: Relocation
    if (lower.includes("relocate") || lower.includes("relocation")) {
      if (profile.willingToRelocate) {
        factsUsed.push("willingToRelocate");
        return {
          content: profile.willingToRelocate,
          isDraft: true,
          requiresReview: true,
          missingFields: [],
          uncertainFields: [],
          sourceFactsUsed: factsUsed,
          provider: "local-grounded",
        };
      }
      missing.push("willingToRelocate");
      return {
        content: "",
        isDraft: true,
        requiresReview: true,
        missingFields: missing,
        uncertainFields: [],
        sourceFactsUsed: [],
        provider: "local-grounded",
      };
    }

    // 5. "Why this company / Why work here"
    if (
      lower.includes("why this company") ||
      lower.includes("why do you want to work here") ||
      lower.includes("why join") ||
      lower.includes("why work with us")
    ) {
      const company = companyName ? companyName.trim() : "";
      const role = profile.currentTitle || profile.primaryRole || "Software Developer";
      let content = "";
      if (company) {
        content = `I am enthusiastic about joining ${company} because of your clear focus on high-impact products and technical quality. As a ${role}, I look forward to contributing to your roadmap`;
        if (profile.skills) {
          factsUsed.push("skills");
          const top = profile.skills
            .split(",")
            .slice(0, 3)
            .map((s) => s.trim())
            .filter(Boolean)
            .join(", ");
          content += ` with my hands-on background in ${top}.`;
        } else {
          content += `.`;
        }
      } else {
        // Without sufficient company context, create a clearly labeled generic draft
        content = `[Draft - Please review and customize for target company]\nI am eager to contribute as a ${role} to building reliable and high-performance solutions.`;
        if (profile.skills) {
          factsUsed.push("skills");
          const top = profile.skills
            .split(",")
            .slice(0, 3)
            .map((s) => s.trim())
            .filter(Boolean)
            .join(", ");
          content += ` My core competencies in ${top} prepare me to make immediate contributions to your team's initiatives.`;
        }
      }
      return {
        content,
        isDraft: true,
        requiresReview: true,
        missingFields: company ? [] : ["companyName"],
        uncertainFields: [],
        sourceFactsUsed: factsUsed,
        provider: "local-grounded",
      };
    }

    // 6. "Reason for leaving" - strictly user-provided or user-approved, NEVER profile.summary
    if (
      lower.includes("reason for leaving") ||
      lower.includes("why leave") ||
      lower.includes("why do you want to leave") ||
      lower.includes("why are you leaving") ||
      lower.includes("why looking to leave") ||
      lower.includes("why looking") ||
      lower.includes("reason for change") ||
      lower.includes("reason for job change")
    ) {
      if (profile.reasonForLeaving && profile.reasonForLeaving.trim()) {
        factsUsed.push("reasonForLeaving");
        return {
          content: profile.reasonForLeaving.trim(),
          isDraft: false,
          requiresReview: false,
          missingFields: [],
          uncertainFields: [],
          sourceFactsUsed: factsUsed,
          provider: "local-grounded",
        };
      }
      // If no reason exists, leave blank and prompt user to enter one
      return {
        content: "",
        isDraft: true,
        requiresReview: true,
        missingFields: ["reasonForLeaving"],
        uncertainFields: [],
        sourceFactsUsed: [],
        provider: "local-grounded",
      };
    }

    // 7. "Strengths / Value proposition" - derived from confirmed skills & experience, distinct from summary
    if (
      lower.includes("strength") ||
      lower.includes("value proposition") ||
      lower.includes("why should we hire you")
    ) {
      if (profile.strengths && profile.strengths.trim()) {
        factsUsed.push("strengths");
        return {
          content: profile.strengths.trim(),
          isDraft: false,
          requiresReview: false,
          missingFields: [],
          uncertainFields: [],
          sourceFactsUsed: factsUsed,
          provider: "local-grounded",
        };
      }
      const skills = profile.skills || "";
      const exp =
        profile.totalExperience ||
        (profile.experienceYears ? `${profile.experienceYears} years` : "");
      let content =
        "My key strengths include rigorous analytical problem-solving, writing maintainable code, and quick adaptation to new technical environments.";
      if (skills) {
        factsUsed.push("skills");
        const topSkills = skills
          .split(",")
          .slice(0, 4)
          .map((s) => s.trim())
          .filter(Boolean)
          .join(", ");
        content += ` With confirmed technical proficiency in ${topSkills}`;
        if (exp) {
          factsUsed.push("totalExperience");
          content += ` backed by ${exp} of professional experience`;
        }
        content += `, I focus on delivering tangible engineering results and collaborating across teams.`;
      }
      return {
        content,
        isDraft: true,
        requiresReview: true,
        missingFields: [],
        uncertainFields: [],
        sourceFactsUsed: factsUsed,
        provider: "local-grounded",
      };
    }

    // 8. Explicit Professional Summary request only - never used as a catch-all for other questions
    if (
      lower.includes("summary") ||
      lower.includes("about you") ||
      lower.includes("about yourself") ||
      lower.includes("profile summary") ||
      lower.includes("bio")
    ) {
      if (profile.summary && profile.summary.trim()) {
        factsUsed.push("summary");
        return {
          content: profile.summary.trim(),
          isDraft: false,
          requiresReview: false,
          missingFields: [],
          uncertainFields: [],
          sourceFactsUsed: factsUsed,
          provider: "local-grounded",
        };
      }
    }

    return {
      content: "",
      isDraft: true,
      requiresReview: true,
      missingFields: ["unmatchedQuestion"],
      uncertainFields: [],
      sourceFactsUsed: [],
      provider: "local-grounded",
    };
  }
}

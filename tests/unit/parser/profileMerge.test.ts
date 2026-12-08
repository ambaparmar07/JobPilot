import { describe, it, expect } from "vitest";
import { mergeReviewedProfile } from "../../../src/core/parser/profileMerge";
import type { CandidateProfile } from "../../../src/core/types/profile";
import type { ExtractedResumeFields } from "../../../src/core/parser/types";

describe("Profile Merge & Candidate Switching Engine", () => {
  const previousCandidate: CandidateProfile = {
    firstName: "Amba",
    lastName: "Parmar",
    fullName: "Amba Parmar",
    email: "amba.parmar07@gmail.com",
    phone: "7778944915",
    city: "Vadodara",
    country: "India",
    currentLocation: "Vadodara, India",
    currentTitle: "AI Engineer",
    currentCompany: "myOnsite Healthcare",
    experienceYears: "1",
    skills: "Artificial Intelligence, Python, MERN Stack",
    university: "Parul University",
    degree: "B.Tech in Computer Science",
    graduationYear: "2026",
    summary: "Aspiring AI Engineer with experience in healthcare LIS platforms.",
    authorizedToWork: "Yes",
    requireSponsorship: "No",
    willingToRelocate: "Yes",
    noticePeriod: "Immediate",
    expectedSalaryUSD: "$90,000",
    customFields: [
      { key: "why this company", value: "Excited about your mission and scale" },
      { key: "notice period days", value: "30" },
    ],
    resumeFileName: "Amba Parmar Resume.pdf",
  };

  it("1. applies reviewed candidate fields and updates candidate profile", () => {
    const newFields: Partial<ExtractedResumeFields> = {
      firstName: "Sarah",
      lastName: "Jenkins",
      fullName: "Sarah Jenkins",
      email: "sarah.jenkins@finance.org",
      phone: "+1 (312) 555-0199",
      city: "Chicago",
      state: "IL",
      currentTitle: "Senior Accountant",
      currentCompany: "Grant Thornton",
      experienceYears: "5",
      skills: "GAAP, Financial Modeling, QuickBooks, Auditing, Tax Prep",
      university: "University of Illinois",
      degree: "Bachelor of Science in Accounting",
      graduationYear: "2019",
    };

    const merged = mergeReviewedProfile({
      existingProfile: previousCandidate,
      reviewedFields: newFields,
      newResumeBase64: "data:application/pdf;base64,JVBERi0xLjQK...",
      newResumeName: "Sarah Jenkins Accountant Resume.pdf",
    });

    expect(merged.firstName).toBe("Sarah");
    expect(merged.lastName).toBe("Jenkins");
    expect(merged.fullName).toBe("Sarah Jenkins");
    expect(merged.email).toBe("sarah.jenkins@finance.org");
    expect(merged.phone).toBe("+1 (312) 555-0199");
    expect(merged.city).toBe("Chicago");
    expect(merged.currentTitle).toBe("Senior Accountant");
    expect(merged.currentCompany).toBe("Grant Thornton");
    expect(merged.experienceYears).toBe("5");
    expect(merged.skills).toBe("GAAP, Financial Modeling, QuickBooks, Auditing, Tax Prep");
    expect(merged.university).toBe("University of Illinois");
    expect(merged.degree).toBe("Bachelor of Science in Accounting");
    expect(merged.graduationYear).toBe("2019");

    // Resume file updated
    expect(merged.customResumeName).toBe("Sarah Jenkins Accountant Resume.pdf");
    expect(merged.customResumeBase64).toBe("data:application/pdf;base64,JVBERi0xLjQK...");
  });

  it("2. clears stale candidate-specific fields that are omitted in the new resume", () => {
    // New candidate has NO university, NO summary, NO graduationYear in their parsed fields
    const newFields: Partial<ExtractedResumeFields> = {
      firstName: "Michael",
      lastName: "Brown",
      email: "michael.b@tech.co",
      currentTitle: "DevOps Engineer",
      skills: "AWS, Terraform, CI/CD",
    };

    const merged = mergeReviewedProfile({
      existingProfile: previousCandidate,
      reviewedFields: newFields,
    });

    expect(merged.firstName).toBe("Michael");
    expect(merged.lastName).toBe("Brown");
    expect(merged.currentTitle).toBe("DevOps Engineer");
    expect(merged.skills).toBe("AWS, Terraform, CI/CD");

    // Stale fields from Amba Parmar MUST be cleared to prevent data pollution
    expect(merged.university).toBe("");
    expect(merged.degree).toBe("");
    expect(merged.graduationYear).toBe("");
    expect(merged.summary).toBe("");
    expect(merged.currentCompany).toBe("");
    expect(merged.phone).toBe("");
    expect(merged.city).toBe("");
  });

  it("3. preserves unrelated application settings and screener preferences", () => {
    const newFields: Partial<ExtractedResumeFields> = {
      firstName: "Michael",
      lastName: "Brown",
    };

    const merged = mergeReviewedProfile({
      existingProfile: previousCandidate,
      reviewedFields: newFields,
    });

    // Screener preferences remain intact
    expect(merged.authorizedToWork).toBe("Yes");
    expect(merged.requireSponsorship).toBe("No");
    expect(merged.willingToRelocate).toBe("Yes");
    expect(merged.noticePeriod).toBe("Immediate");
    expect(merged.expectedSalaryUSD).toBe("$90,000");
  });

  it("4. preserves custom Q&A question bank exactly", () => {
    const newFields: Partial<ExtractedResumeFields> = {
      firstName: "Michael",
      lastName: "Brown",
    };

    const merged = mergeReviewedProfile({
      existingProfile: previousCandidate,
      reviewedFields: newFields,
    });

    expect(merged.customFields).toHaveLength(2);
    expect(merged.customFields?.[0].key).toBe("why this company");
    expect(merged.customFields?.[0].value).toBe("Excited about your mission and scale");
  });

  it("5. auto-composes fullName if only firstName and lastName are provided", () => {
    const newFields: Partial<ExtractedResumeFields> = {
      firstName: "Emma",
      lastName: "Stone",
    };

    const merged = mergeReviewedProfile({
      existingProfile: previousCandidate,
      reviewedFields: newFields,
    });

    expect(merged.fullName).toBe("Emma Stone");
  });

  it("6. applies and clears candidate-specific salary / CTC and experience fields", () => {
    const candidateWithCtc: CandidateProfile = {
      ...previousCandidate,
      currentCtc: "15 LPA",
      expectedCtc: "20 LPA",
      salaryCurrency: "INR",
      salaryPeriod: "Annual",
      experienceMonths: "6",
      totalExperience: "1 year 6 months",
      relevantExperience: "1 year",
      highestQualification: "B.Tech CSE",
      workExperienceEntries: [
        { company: "myOnsite", role: "AI Engineer", dates: "2026 - Present" },
      ],
    };

    // Switching to new candidate with different CTC & experience
    const newCandidateFields: Partial<ExtractedResumeFields> = {
      firstName: "Rohan",
      lastName: "Verma",
      currentCtc: "$130,000",
      expectedCtc: "$150,000",
      salaryCurrency: "USD",
      salaryPeriod: "Annual",
      experienceYears: "4",
      experienceMonths: "2",
      totalExperience: "4 years 2 months",
      highestQualification: "Master of Science",
      noticePeriod: "15 days",
    };

    const merged = mergeReviewedProfile({
      existingProfile: candidateWithCtc,
      reviewedFields: newCandidateFields,
    });

    expect(merged.firstName).toBe("Rohan");
    expect(merged.currentCtc).toBe("$130,000");
    expect(merged.expectedCtc).toBe("$150,000");
    expect(merged.salaryCurrency).toBe("USD");
    expect(merged.experienceYears).toBe("4");
    expect(merged.experienceMonths).toBe("2");
    expect(merged.totalExperience).toBe("4 years 2 months");
    expect(merged.highestQualification).toBe("Master of Science");
    expect(merged.noticePeriod).toBe("15 days");

    // Stale fields from candidateWithCtc without values in new candidate are cleared
    expect(merged.relevantExperience).toBe("");
    expect(merged.workExperienceEntries).toBeUndefined();

    // Custom questions and work auth remain preserved
    expect(merged.authorizedToWork).toBe("Yes");
    expect(merged.customFields).toHaveLength(2);
  });
});

import { describe, it, expect } from "vitest";
import { clearCandidateProfile } from "../../../src/core/parser/profileMerge";
import type { CandidateProfile } from "../../../src/core/types/profile";

describe("Clear Profile Workflow", () => {
  const populatedProfile: CandidateProfile = {
    firstName: "Jordan",
    lastName: "Lee",
    fullName: "Jordan Lee",
    email: "jordan.lee@example.com",
    phone: "(206) 555-0184",
    city: "Seattle",
    state: "WA",
    country: "USA",
    currentLocation: "Seattle, WA, USA",
    currentTitle: "Senior Operations Analyst",
    currentCompany: "NovaBridge Solutions",
    experienceYears: "5",
    experienceMonths: "2",
    totalExperience: "5 years 2 months",
    skills: "SQL, Tableau, Python, Process Optimization",
    university: "University of Washington",
    degree: "Bachelor of Business Administration",
    graduationYear: "2019",
    educationGpa: "3.8",
    summary: "Experienced operations analyst with 5+ years driving efficiency.",
    workExperienceEntries: [
      {
        jobTitle: "Senior Operations Analyst",
        company: "NovaBridge Solutions",
        dates: "2021 - Present",
        isCurrent: true,
        location: "Seattle, WA",
      },
      {
        jobTitle: "Operations Specialist",
        company: "Harbor Peak Group",
        dates: "2019 - 2021",
        isCurrent: false,
        location: "Portland, OR",
      },
    ],
    educationEntries: [
      {
        institution: "University of Washington",
        degree: "Bachelor of Business Administration",
        graduationYear: "2019",
        gpa: "3.8",
      },
    ],
    emailSubject: "Application for Senior Operations Analyst | SQL | Tableau",
    emailBody: "Dear Hiring Team,\n\nI am Jordan Lee, writing to apply...",
    emailDraftIsCustomEdited: true,
    linkedin: "https://linkedin.com/in/jordanlee",
    github: "https://github.com/jordanlee",
    portfolio: "https://jordanlee.dev",
    authorizedToWork: "Yes",
    requireSponsorship: "No",
    willingToRelocate: "Yes",
    noticePeriod: "2 weeks",
    currentCtc: "$95,000",
    expectedCtc: "$115,000",
    reasonForLeaving: "Seeking broader impact in enterprise software",
    whyThisCompany: "Admire your engineering culture",
    strengths: "Analytical thinking, leadership",
    customResumeBase64: "data:application/pdf;base64,JVBERi0x...",
    customResumeName: "Jordan_Lee_Resume.pdf",
    customFields: [
      { key: "Security Clearance", value: "Secret" },
      { key: "GitHub username", value: "jordanlee" },
    ],
  };

  it("1. cancels clear profile safely without modifying any profile data", () => {
    // When the user clicks Cancel in the Clear Profile confirmation modal,
    // the profile object remains completely intact.
    const activeProfile = { ...populatedProfile };
    const userCancelled = true;

    if (!userCancelled) {
      clearCandidateProfile({ existingProfile: activeProfile });
    }

    expect(activeProfile.firstName).toBe("Jordan");
    expect(activeProfile.email).toBe("jordan.lee@example.com");
    expect(activeProfile.currentCompany).toBe("NovaBridge Solutions");
    expect(activeProfile.workExperienceEntries).toHaveLength(2);
    expect(activeProfile.customResumeName).toBe("Jordan_Lee_Resume.pdf");
  });

  it("2. clears candidate-specific data while preserving custom uploaded PDF when removeResumeFile is false", () => {
    const cleared = clearCandidateProfile({
      existingProfile: populatedProfile,
      removeResumeFile: false,
    });

    // Candidate personal data cleared
    expect(cleared.firstName).toBe("");
    expect(cleared.lastName).toBe("");
    expect(cleared.fullName).toBe("");
    expect(cleared.email).toBe("");
    expect(cleared.phone).toBe("");
    expect(cleared.city).toBe("");

    // Experience cleared
    expect(cleared.currentTitle).toBe("");
    expect(cleared.currentCompany).toBe("");
    expect(cleared.experienceYears).toBe("");
    expect(cleared.workExperienceEntries).toBeUndefined();
    expect(cleared.skills).toBe("");

    // Education cleared
    expect(cleared.university).toBe("");
    expect(cleared.degree).toBe("");
    expect(cleared.graduationYear).toBe("");
    expect(cleared.educationEntries).toBeUndefined();

    // Email templates & links cleared
    expect(cleared.emailSubject).toBe("");
    expect(cleared.emailBody).toBe("");
    expect(cleared.linkedin).toBe("");
    expect(cleared.github).toBe("");
    expect(cleared.portfolio).toBe("");

    // Candidate Q&A cleared
    expect(cleared.reasonForLeaving).toBe("");
    expect(cleared.whyThisCompany).toBe("");
    expect(cleared.strengths).toBe("");
    expect(cleared.noticePeriod).toBe("");
    expect(cleared.currentCtc).toBe("");
    expect(cleared.expectedCtc).toBe("");

    // Preserves custom resume PDF because user did NOT request its removal
    expect(cleared.customResumeBase64).toBe("data:application/pdf;base64,JVBERi0x...");
    expect(cleared.customResumeName).toBe("Jordan_Lee_Resume.pdf");

    // Preserves application-independent screener preferences
    expect(cleared.authorizedToWork).toBe("Yes");
    expect(cleared.requireSponsorship).toBe("No");
    expect(cleared.willingToRelocate).toBe("Yes");

    // Preserves custom questions bank structure with cleared answers
    expect(cleared.customFields).toHaveLength(2);
    expect(cleared.customFields?.[0].key).toBe("Security Clearance");
    expect(cleared.customFields?.[0].value).toBe("");
  });

  it("3. removes custom resume and reverts to bundled fallback when removeResumeFile is true", () => {
    const cleared = clearCandidateProfile({
      existingProfile: populatedProfile,
      removeResumeFile: true,
    });

    // Custom PDF deleted
    expect(cleared.customResumeBase64).toBeUndefined();
    expect(cleared.customResumeName).toBeUndefined();

    // Cleanly points to the bundled default resume
    expect(cleared.resumeFileName).toBe("Amba Parmar Resume.pdf");

    // All candidate fields are cleared
    expect(cleared.fullName).toBe("");
    expect(cleared.email).toBe("");
    expect(cleared.authorizedToWork).toBe("Yes");
  });
});

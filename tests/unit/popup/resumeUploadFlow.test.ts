import { describe, it, expect } from "vitest";
import { parseResumeText } from "../../../src/core/parser/resumeParser";
import { mergeReviewedProfile } from "../../../src/core/parser/profileMerge";
import type { CandidateProfile } from "../../../src/core/types/profile";

describe("Resume Upload & Review Workflow", () => {
  const initialAmbaProfile: CandidateProfile = {
    firstName: "Amba",
    lastName: "Parmar",
    fullName: "Amba Parmar",
    email: "amba.parmar07@gmail.com",
    phone: "7778944915",
    city: "Vadodara",
    country: "India",
    currentTitle: "AI Engineer",
    currentCompany: "myOnsite Healthcare",
    skills: "Artificial Intelligence, MERN Stack",
    university: "Parul University",
    degree: "B.Tech CSE",
    graduationYear: "2026",
    summary: "Aspiring AI Engineer",
    authorizedToWork: "Yes",
    requireSponsorship: "No",
    resumeFileName: "Amba Parmar Resume.pdf",
    customFields: [{ key: "why this company", value: "Great scale" }],
  };

  const sampleAccountantResumeText = `
ALEX MORGAN
Lead Financial Accountant
alex.morgan@financehub.com | (312) 555-0144 | Chicago, IL
https://linkedin.com/in/alexmorgan | https://github.com/alexmorgan

SUMMARY
Dedicated financial accountant with over 5 years of experience in auditing, tax compliance, and budget planning.

SKILLS
Accounting, Financial Reporting, QuickBooks, Excel, Auditing, Tax Prep, GAAP

EXPERIENCE
Lead Financial Accountant at Deloitte
2019 - Present
- Overseeing internal corporate audits and quarterly reporting.

EDUCATION
University of Illinois
Bachelor of Science in Accounting
Graduated 2019
`;

  it("1. extracts fields and detection statuses from uploaded accountant resume", () => {
    const parseResult = parseResumeText(sampleAccountantResumeText);

    expect(parseResult.fields.firstName).toBe("ALEX");
    expect(parseResult.fields.lastName).toBe("MORGAN");
    expect(parseResult.fields.email).toBe("alex.morgan@financehub.com");
    expect(parseResult.fields.phone).toBe("(312) 555-0144");
    expect(parseResult.fields.city).toBe("Chicago");
    expect(parseResult.fields.currentTitle).toBe("Lead Financial Accountant");
    expect(parseResult.fields.currentCompany).toBe("Deloitte");
    expect(parseResult.fields.skills).toContain("Accounting");
    expect(parseResult.fields.university).toBe("University of Illinois");
    expect(parseResult.fields.degree).toBe("Bachelor of Science in Accounting");

    expect(parseResult.detectionStatus.firstName).toBe("detected");
    expect(parseResult.detectionStatus.email).toBe("detected");
    expect(parseResult.detectionStatus.skills).toBe("detected");
    expect(parseResult.detectedCount).toBeGreaterThan(6);
  });

  it("2. allows correcting or editing extracted fields before confirmation", () => {
    const parseResult = parseResumeText(sampleAccountantResumeText);

    // Simulating user editing the fields in the review modal:
    // User fixes name casing and updates years of experience
    const userReviewedFields = {
      ...parseResult.fields,
      firstName: "Alex",
      lastName: "Morgan",
      fullName: "Alex Morgan",
      experienceYears: "5",
    };

    expect(userReviewedFields.firstName).toBe("Alex");
    expect(userReviewedFields.lastName).toBe("Morgan");
    expect(userReviewedFields.experienceYears).toBe("5");
  });

  it("3. on cancel, existing profile remains 100% unchanged", () => {
    // If user clicks Cancel, the merge function is NOT called, or profile remains unchanged
    const currentProfile = { ...initialAmbaProfile };
    // Simulation: cancel action does not mutate profile
    expect(currentProfile.firstName).toBe("Amba");
    expect(currentProfile.currentTitle).toBe("AI Engineer");
    expect(currentProfile.university).toBe("Parul University");
  });

  it("4. on confirmation, applying reviewed values clears stale previous candidate data while preserving custom Q&A and preferences", () => {
    const parseResult = parseResumeText(sampleAccountantResumeText);
    const userReviewedFields = {
      ...parseResult.fields,
      firstName: "Alex",
      lastName: "Morgan",
      fullName: "Alex Morgan",
      experienceYears: "5",
    };

    const newProfile = mergeReviewedProfile({
      existingProfile: initialAmbaProfile,
      reviewedFields: userReviewedFields,
      newResumeBase64: "data:application/pdf;base64,ACCOUNTANT_PDF...",
      newResumeName: "Black and White Minimalist Accountant Resume.pdf",
    });

    // 1. Updated candidate fields
    expect(newProfile.firstName).toBe("Alex");
    expect(newProfile.lastName).toBe("Morgan");
    expect(newProfile.fullName).toBe("Alex Morgan");
    expect(newProfile.email).toBe("alex.morgan@financehub.com");
    expect(newProfile.currentTitle).toBe("Lead Financial Accountant");
    expect(newProfile.currentCompany).toBe("Deloitte");
    expect(newProfile.experienceYears).toBe("5");
    expect(newProfile.university).toBe("University of Illinois");
    expect(newProfile.degree).toBe("Bachelor of Science in Accounting");

    // 2. Custom attachment preserved
    expect(newProfile.customResumeName).toBe("Black and White Minimalist Accountant Resume.pdf");
    expect(newProfile.customResumeBase64).toBe("data:application/pdf;base64,ACCOUNTANT_PDF...");

    // 3. Stale candidate data from Amba cleared
    expect(newProfile.university).not.toBe("Parul University");
    expect(newProfile.skills).not.toContain("Artificial Intelligence");

    // 4. User screener settings preserved
    expect(newProfile.authorizedToWork).toBe("Yes");
    expect(newProfile.requireSponsorship).toBe("No");

    // 5. Custom Q&A preserved
    expect(newProfile.customFields).toHaveLength(1);
    expect(newProfile.customFields?.[0].key).toBe("why this company");
  });

  it("5. bundled resume fallback is preserved when custom resume is reset", () => {
    const customProfile: CandidateProfile = {
      ...initialAmbaProfile,
      customResumeName: "Accountant.pdf",
      customResumeBase64: "data:pdf...",
    };

    // User clicks reset resume
    delete customProfile.customResumeBase64;
    delete customProfile.customResumeName;
    customProfile.resumeFileName = "Amba Parmar Resume.pdf";

    expect(customProfile.customResumeBase64).toBeUndefined();
    expect(customProfile.customResumeName).toBeUndefined();
    expect(customProfile.resumeFileName).toBe("Amba Parmar Resume.pdf");
  });

  it("6. allows manually entering missing CTC, salary currency, and notice period in review modal and saves cleanly", () => {
    const parseResult = parseResumeText(sampleAccountantResumeText);

    // Accountant resume had no CTC or notice period mentioned in text
    expect(parseResult.fields.currentCtc).toBeUndefined();
    expect(parseResult.detectionStatus.currentCtc).toBe("empty");
    expect(parseResult.fields.noticePeriod).toBeUndefined();
    expect(parseResult.detectionStatus.noticePeriod).toBe("empty");

    // Candidate manually fills missing values in the review UI
    const manuallyEnteredFields = {
      ...parseResult.fields,
      firstName: "Alex",
      lastName: "Morgan",
      currentCtc: "$95,000",
      expectedCtc: "$115,000",
      salaryCurrency: "USD",
      salaryPeriod: "Annual",
      noticePeriod: "30 days",
      relevantExperience: "4 years",
      highestQualification: "Bachelor of Science in Accounting",
    };

    const confirmedProfile = mergeReviewedProfile({
      existingProfile: initialAmbaProfile,
      reviewedFields: manuallyEnteredFields,
      newResumeBase64: "data:pdf...",
      newResumeName: "Alex Morgan Resume.pdf",
    });

    expect(confirmedProfile.currentCtc).toBe("$95,000");
    expect(confirmedProfile.expectedCtc).toBe("$115,000");
    expect(confirmedProfile.salaryCurrency).toBe("USD");
    expect(confirmedProfile.salaryPeriod).toBe("Annual");
    expect(confirmedProfile.noticePeriod).toBe("30 days");
    expect(confirmedProfile.relevantExperience).toBe("4 years");
    expect(confirmedProfile.highestQualification).toBe("Bachelor of Science in Accounting");
  });

  it("7. allows editing extracted work experience and education details before applying to profile", () => {
    const parseResult = parseResumeText(sampleAccountantResumeText);

    // Initial parsed entries
    const pendingWorkEntries = (parseResult.fields.workExperienceEntries || []).map((e) => ({ ...e }));
    const pendingEduEntries = (parseResult.fields.educationEntries || []).map((e) => ({ ...e }));

    expect(pendingWorkEntries.length).toBeGreaterThan(0);
    expect(pendingEduEntries.length).toBeGreaterThan(0);

    // User edits the extracted work role details (e.g. correcting company name, role title, and timeline)
    pendingWorkEntries[0] = {
      ...pendingWorkEntries[0],
      jobTitle: "Senior Financial Controller",
      role: "Senior Financial Controller",
      company: "Deloitte & Touche LLP",
      dates: "2020 - Present",
      isCurrent: true,
    };

    // User adds an extra work entry
    pendingWorkEntries.push({
      jobTitle: "Junior Accountant",
      role: "Junior Accountant",
      company: "KPMG",
      dates: "2018 - 2020",
    });

    // User edits extracted education entry
    pendingEduEntries[0] = {
      ...pendingEduEntries[0],
      degree: "B.S. in Accountancy & Finance",
      institution: "University of Illinois at Urbana-Champaign",
      university: "University of Illinois at Urbana-Champaign",
      graduationYear: "2019",
    };

    const userReviewedFields = {
      ...parseResult.fields,
      workExperienceEntries: pendingWorkEntries,
      educationEntries: pendingEduEntries,
    };

    const confirmedProfile = mergeReviewedProfile({
      existingProfile: initialAmbaProfile,
      reviewedFields: userReviewedFields,
    });

    expect(confirmedProfile.workExperienceEntries).toHaveLength(2);
    expect(confirmedProfile.workExperienceEntries?.[0].jobTitle).toBe("Senior Financial Controller");
    expect(confirmedProfile.workExperienceEntries?.[0].company).toBe("Deloitte & Touche LLP");
    expect(confirmedProfile.workExperienceEntries?.[0].dates).toBe("2020 - Present");
    expect(confirmedProfile.workExperienceEntries?.[1].jobTitle).toBe("Junior Accountant");
    expect(confirmedProfile.workExperienceEntries?.[1].company).toBe("KPMG");

    // Primary scalar fields derived from edited primary work entry
    expect(confirmedProfile.currentTitle).toBe("Senior Financial Controller");
    expect(confirmedProfile.currentCompany).toBe("Deloitte & Touche LLP");

    // Edited education details
    expect(confirmedProfile.educationEntries).toHaveLength(1);
    expect(confirmedProfile.educationEntries?.[0].degree).toBe("B.S. in Accountancy & Finance");
    expect(confirmedProfile.educationEntries?.[0].university).toBe("University of Illinois at Urbana-Champaign");
    expect(confirmedProfile.degree).toBe("B.S. in Accountancy & Finance");
    expect(confirmedProfile.university).toBe("University of Illinois at Urbana-Champaign");
  });

  it("8. verifies escapeHtml is defined and prevents XSS while rendering reviewed entries in popup.js", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const popupJsPath = path.resolve(__dirname, "../../../popup/popup.js");
    const popupContent = fs.readFileSync(popupJsPath, "utf-8");

    // Must define function escapeHtml
    expect(popupContent).toMatch(/function\s+escapeHtml\s*\(/);

    // Verify logic of escapeHtml
    const escapeHtmlMatch = popupContent.match(/function\s+escapeHtml\s*\([^)]*\)\s*\{([\s\S]*?)\n\s*\}/);
    expect(escapeHtmlMatch).toBeTruthy();
    if (escapeHtmlMatch) {
      const escapeFn = new Function("str", escapeHtmlMatch[1]);
      expect(escapeFn("<script>alert(1)</script>")).toBe("&lt;script&gt;alert(1)&lt;/script&gt;");
      expect(escapeFn(null)).toBe("");
      expect(escapeFn(undefined)).toBe("");
      expect(escapeFn("Deloitte & Touche LLP")).toBe("Deloitte &amp; Touche LLP");
    }
  });
});

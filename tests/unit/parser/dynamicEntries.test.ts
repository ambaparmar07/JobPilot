import { describe, it, expect } from "vitest";
import { parseResumeText } from "../../../src/core/parser/resumeParser";
import {
  mergeReviewedProfile,
  generateCandidateEmailDraft,
} from "../../../src/core/parser/profileMerge";
import type { CandidateProfile } from "../../../src/core/types/profile";

describe("Dynamic Work Experience & Education Parsing", () => {
  const multiRoleResume = `
JORDAN LEE
Senior Operations Analyst
jordan.lee@example.com | (206) 555-0184 | Seattle, WA
https://linkedin.com/in/jordanlee | https://github.com/jordanlee

PROFESSIONAL SUMMARY
Senior analyst with over 5 years of experience leading cross-functional initiatives, data reporting, and process optimization.

SKILLS
SQL, Tableau, Python, Process Optimization, Financial Modeling, Agile

EXPERIENCE
Senior Operations Analyst at NovaBridge Solutions
Seattle, WA | Jan 2021 - Present (Full-Time)
- Led business operations optimization across 4 regional branches.
- Achieved 25% reduction in inventory cycle time.
- Spearheaded automated weekly executive dashboards using Tableau and SQL.

Business Operations Specialist at Harbor Peak Group
Portland, OR | Jun 2018 - Dec 2020 (Contract)
- Analyzed supply chain performance, risk models, and commercial opportunities.
- Trained 12 new hires on reporting tools and operating procedures.

Operations Intern at Peak Logistics
Seattle, WA | May 2017 - Aug 2017 (Internship)
- Assisted operations coordinators with shipment schedules and manifests.

EDUCATION
University of Washington
Bachelor of Business Administration in Information Systems
2014 - 2018
GPA: 3.8 / 4.0
Relevant Coursework: Database Management, Quantitative Analysis, Systems Design

Seattle University
Certificate in Business Intelligence
Graduated 2019
`;

  it("1. extracts all distinct work experience entries with structured fields", () => {
    const parseResult = parseResumeText(multiRoleResume);
    const entries = parseResult.fields.workExperienceEntries;

    expect(entries).toBeDefined();
    expect(entries).toHaveLength(3);

    // Entry 1: NovaBridge Solutions (Current role)
    const role1 = entries![0];
    expect(role1.company).toContain("NovaBridge Solutions");
    expect(role1.jobTitle).toContain("Senior Operations Analyst");
    expect(role1.dates).toContain("2021");
    expect(role1.isCurrent).toBe(true);
    expect(role1.employmentType).toBe("Full-time");
    expect(role1.description).toContain("inventory cycle time");

    // Entry 2: Harbor Peak Group
    const role2 = entries![1];
    expect(role2.company).toContain("Harbor Peak Group");
    expect(role2.jobTitle).toContain("Business Operations Specialist");
    expect(role2.dates).toContain("2018");
    expect(role2.isCurrent).toBe(false);
    expect(role2.employmentType).toBe("Contract");
    expect(role2.description).toContain("reporting tools");

    // Entry 3: Peak Logistics (Internship)
    const role3 = entries![2];
    expect(role3.company).toContain("Peak Logistics");
    expect(role3.employmentType).toBe("Internship");
  });

  it("2. extracts multiple education entries with degrees, dates, GPA, coursework", () => {
    const parseResult = parseResumeText(multiRoleResume);
    const eduEntries = parseResult.fields.educationEntries;

    expect(eduEntries).toBeDefined();
    expect(eduEntries!.length).toBeGreaterThanOrEqual(2);

    const deg1 = eduEntries![0];
    expect(deg1.institution).toContain("University of Washington");
    expect(deg1.degree).toContain("Bachelor of Business Administration");
    expect(deg1.graduationYear).toBe("2018");
    expect(deg1.gpa).toContain("3.8");
    expect(deg1.coursework).toContain("Database Management");

    const deg2 = eduEntries![1];
    expect(deg2.institution).toContain("Seattle University");
  });

  it("3. assigns 3-tier detection status (detected, uncertain, empty)", () => {
    const parseResult = parseResumeText(multiRoleResume);

    // Detected
    expect(parseResult.detectionStatus.firstName).toBe("detected");
    expect(parseResult.detectionStatus.email).toBe("detected");
    expect(parseResult.detectionStatus.skills).toBe("detected");
    expect(parseResult.detectionStatus.currentTitle).toBe("detected");

    // Empty fields
    expect(parseResult.detectionStatus.currentCtc).toBe("empty");
    expect(parseResult.detectionStatus.expectedCtc).toBe("empty");
    expect(parseResult.detectionStatus.noticePeriod).toBe("empty");
  });

  it("4. merges multiple entries into candidate profile and syncs top-level scalar fields", () => {
    const previousProfile: CandidateProfile = {
      firstName: "Previous",
      lastName: "Candidate",
      currentTitle: "Old Role",
      currentCompany: "Old Corp",
      emailSubject: "Old Application",
      emailBody: "Old body text",
    };

    const parsed = parseResumeText(multiRoleResume);
    const merged = mergeReviewedProfile({
      existingProfile: previousProfile,
      reviewedFields: parsed.fields,
    });

    expect(merged.firstName).toBe("JORDAN");
    expect(merged.workExperienceEntries).toHaveLength(3);
    expect(merged.currentTitle).toContain("Senior Operations Analyst");
    expect(merged.currentCompany).toContain("NovaBridge Solutions");
    expect(merged.educationEntries!.length).toBeGreaterThanOrEqual(2);
    expect(merged.university).toContain("University of Washington");

    // Generates fresh candidate email draft that does NOT leak old candidate's data
    expect(merged.emailSubject).toContain("Senior Operations Analyst");
    expect(merged.emailBody).toContain("JORDAN LEE");
    expect(merged.emailBody).not.toContain("Previous Candidate");
    expect(merged.emailBody).not.toContain("Old Corp");
  });

  it("5. generateCandidateEmailDraft uses strictly confirmed facts without inventing missing info", () => {
    const minimalCandidate: CandidateProfile = {
      firstName: "Taylor",
      lastName: "Swift",
      skills: "Singing, Songwriting",
      email: "taylor@music.com",
    };

    const draft = generateCandidateEmailDraft(minimalCandidate);
    expect(draft.emailSubject).toContain(
      "Application for Software Developer | Singing | Songwriting"
    );
    expect(draft.emailBody).toContain("Taylor Swift");
    expect(draft.emailBody).toContain("Singing, Songwriting");
    // Does not invent salary, notice period, or missing history
    expect(draft.emailBody).not.toContain("$");
    expect(draft.emailBody).not.toContain("notice period");
  });
});

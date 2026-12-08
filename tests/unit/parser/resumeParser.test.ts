import { describe, it, expect } from "vitest";
import {
  parseResumeText,
  extractCandidateName,
  extractEmail,
  extractPhone,
  extractSocialLinks,
  extractLocation,
  extractJobTitleAndCompany,
  extractExperienceYears,
  extractSalaryAndCtc,
  extractNoticePeriod,
  extractRelevantExperience,
  extractExperience,
  extractWorkExperienceEntries,
} from "../../../src/core/parser/resumeParser";

describe("Resume Parser - Field Extraction Engine", () => {
  const sampleResumeText = `
JOHN DOE
Senior Software Engineer
john.doe@example.io | +1 (555) 234-5678 | San Francisco, CA
https://linkedin.com/in/johndoe | https://github.com/johndoe | https://johndoe.dev

PROFESSIONAL SUMMARY
Passionate Senior Software Engineer with over 6 years of experience architecting distributed systems, scalable web applications, and cloud-native solutions using modern technologies.

SKILLS
JavaScript, TypeScript, React.js, Node.js, Python, Docker, Kubernetes, AWS, PostgreSQL, GraphQL

EXPERIENCE
Senior Software Engineer at Acme Corporation
2021 - Present
- Led migration of monolithic backend to microservices using Node.js and Docker.
- Improved API response latency by 40% across key endpoints.

Full Stack Developer at TechStar Inc.
2018 - 2021
- Built responsive UI components with React and TypeScript.
- Integrated payment gateways and analytics pipelines.

EDUCATION
University of California, Berkeley
Bachelor of Science in Computer Science
Graduated 2018
GPA: 3.8 / 4.0
`;

  it("1. extracts candidate name accurately without picking up headings or titles", () => {
    const name = extractCandidateName(sampleResumeText.split("\n"));
    expect(name.fullName).toBe("JOHN DOE");
    expect(name.firstName).toBe("JOHN");
    expect(name.lastName).toBe("DOE");

    // Test with mixed casing and middle name
    const threeParts = extractCandidateName(["Jane Marie Watson", "Accountant"]);
    expect(threeParts.fullName).toBe("Jane Marie Watson");
    expect(threeParts.firstName).toBe("Jane");
    expect(threeParts.middleName).toBe("Marie");
    expect(threeParts.lastName).toBe("Watson");

    // Test filtering headings
    const withHeading = extractCandidateName(["CURRICULUM VITAE", "RESUME", "Alex Morgan"]);
    expect(withHeading.fullName).toBe("Alex Morgan");
    expect(withHeading.firstName).toBe("Alex");
    expect(withHeading.lastName).toBe("Morgan");
  });

  it("2. extracts email address", () => {
    const email = extractEmail(sampleResumeText);
    expect(email).toBe("john.doe@example.io");

    const email2 = extractEmail("Reach me at candidate.work+job@gmail.com anytime");
    expect(email2).toBe("candidate.work+job@gmail.com");

    const none = extractEmail("No email provided in this text");
    expect(none).toBeUndefined();
  });

  it("3. extracts phone number", () => {
    const phone = extractPhone(sampleResumeText);
    expect(phone).toBe("+1 (555) 234-5678");

    const phoneIntl = extractPhone("Phone: +91 98765 43210");
    expect(phoneIntl).toBe("+91 98765 43210");

    const none = extractPhone("Just numbers like 2020 and 2024");
    expect(none).toBeUndefined();
  });

  it("4. extracts LinkedIn, GitHub, and Portfolio URLs", () => {
    const links = extractSocialLinks(sampleResumeText);
    expect(links.linkedin).toBe("https://linkedin.com/in/johndoe");
    expect(links.github).toBe("https://github.com/johndoe");
    expect(links.portfolio).toBe("https://johndoe.dev");

    // Without https prefix
    const linksNoProtocol = extractSocialLinks(
      "Profile: linkedin.com/in/alex-smith and github.com/alexsmith"
    );
    expect(linksNoProtocol.linkedin).toBe("https://linkedin.com/in/alex-smith");
    expect(linksNoProtocol.github).toBe("https://github.com/alexsmith");
  });

  it("5. extracts location", () => {
    const loc = extractLocation(sampleResumeText, sampleResumeText.split("\n"));
    expect(loc.city).toBe("San Francisco");
    expect(loc.state).toBe("CA");
    expect(loc.currentLocation).toBe("San Francisco, CA");
  });

  it("6. extracts job title and current company", () => {
    const lines = sampleResumeText.split("\n");
    const job = extractJobTitleAndCompany({}, lines);
    expect(job.currentTitle).toBe("Senior Software Engineer");

    // Title with company in header
    const jobWithCompany = extractJobTitleAndCompany({}, [
      "David Miller",
      "Lead Accountant at Deloitte",
      "david@deloitte.com",
    ]);
    expect(jobWithCompany.currentTitle).toBe("Lead Accountant");
    expect(jobWithCompany.currentCompany).toBe("Deloitte");
  });

  it("7. calculates years of experience from explicit mention or dates", () => {
    const exp = extractExperienceYears(sampleResumeText);
    expect(exp).toBe("6");

    const explicit = extractExperienceYears(
      "Experienced Financial Analyst with 8 years of experience"
    );
    expect(explicit).toBe("8");
  });

  it("8. extracts skills list", () => {
    const result = parseResumeText(sampleResumeText);
    expect(result.fields.skills).toContain("JavaScript");
    expect(result.fields.skills).toContain("TypeScript");
    expect(result.fields.skills).toContain("React.js");
    expect(result.fields.skills).toContain("Docker");
  });

  it("9. extracts professional summary", () => {
    const result = parseResumeText(sampleResumeText);
    expect(result.fields.summary).toContain(
      "Passionate Senior Software Engineer with over 6 years of experience"
    );
  });

  it("10. extracts education details", () => {
    const result = parseResumeText(sampleResumeText);
    expect(result.fields.university).toBe("University of California, Berkeley");
    expect(result.fields.degree).toBe("Bachelor of Science in Computer Science");
    expect(result.fields.graduationYear).toBe("2018");
    expect(result.fields.educationGpa).toBe("3.8 / 4.0");
  });

  it("11. returns detection status for every field", () => {
    const result = parseResumeText(sampleResumeText);
    expect(result.detectionStatus.firstName).toBe("detected");
    expect(result.detectionStatus.lastName).toBe("detected");
    expect(result.detectionStatus.email).toBe("detected");
    expect(result.detectionStatus.phone).toBe("detected");
    expect(result.detectionStatus.skills).toBe("detected");
    expect(result.detectionStatus.university).toBe("detected");
    expect(result.detectedCount).toBeGreaterThan(8);
  });

  it("12. handles sparse or minimal resume gracefully", () => {
    const minimal = `
Jane Doe
jane@doe.org
`;
    const result = parseResumeText(minimal);
    expect(result.fields.firstName).toBe("Jane");
    expect(result.fields.lastName).toBe("Doe");
    expect(result.fields.email).toBe("jane@doe.org");
    expect(result.fields.phone).toBeUndefined();
    expect(result.detectionStatus.phone).toBe("empty");
    expect(result.fields.skills).toBeUndefined();
    expect(result.detectionStatus.skills).toBe("empty");
  });

  it("13. extracts explicit current and expected CTC values", () => {
    const text = `
Current CTC: $120,000 / year
Expected CTC: $145,000 annually
`;
    const salary = extractSalaryAndCtc(text);
    expect(salary.currentCtc).toBe("$120,000 / year");
    expect(salary.expectedCtc).toBe("$145,000 annually");
    expect(salary.salaryCurrency).toBe("USD");
    expect(salary.salaryPeriod).toBe("Annual");

    // Indian CTC format
    const inrText = `
Present CTC: ₹18 LPA
Expected CTC: ₹24 LPA
`;
    const inrSalary = extractSalaryAndCtc(inrText);
    expect(inrSalary.currentCtc).toBe("₹18 LPA");
    expect(inrSalary.expectedCtc).toBe("₹24 LPA");
    expect(inrSalary.salaryCurrency).toBe("INR");
    expect(inrSalary.salaryPeriod).toBe("Annual");
  });

  it("14. keeps missing CTC values remaining blank and empty", () => {
    const textWithoutCtc = `
Sarah Connor
Senior DevOps Architect
Email: sarah@skynet.dev | Phone: 555-0192
Experience: 7 years
`;
    const salary = extractSalaryAndCtc(textWithoutCtc);
    expect(salary.currentCtc).toBeUndefined();
    expect(salary.expectedCtc).toBeUndefined();
    expect(salary.salaryCurrency).toBeUndefined();
    expect(salary.salaryPeriod).toBeUndefined();

    const parseResult = parseResumeText(textWithoutCtc);
    expect(parseResult.fields.currentCtc).toBeUndefined();
    expect(parseResult.fields.expectedCtc).toBeUndefined();
    expect(parseResult.detectionStatus.currentCtc).toBe("empty");
    expect(parseResult.detectionStatus.expectedCtc).toBe("empty");
  });

  it("15. distinguishes annual versus monthly salary", () => {
    const monthlyText = `
Current Salary: €4,500 per month
`;
    const monthly = extractSalaryAndCtc(monthlyText);
    expect(monthly.currentCtc).toBe("€4,500 per month");
    expect(monthly.salaryCurrency).toBe("EUR");
    expect(monthly.salaryPeriod).toBe("Monthly");

    const annualText = `
Salary: £65,000 p.a.
`;
    const annual = extractSalaryAndCtc(annualText);
    expect(annual.currentCtc).toBe("£65,000 p.a.");
    expect(annual.salaryCurrency).toBe("GBP");
    expect(annual.salaryPeriod).toBe("Annual");
  });

  it("16. parses experience expressed in years and months, decimals, and total months", () => {
    // a. "2 years 6 months"
    const ym = extractExperience("Total professional experience: 2 years 6 months");
    expect(ym.experienceYears).toBe("2");
    expect(ym.experienceMonths).toBe("6");
    expect(ym.totalExperience).toBe("2 years 6 months");

    // b. "2.5 years"
    const dec = extractExperience("Experience: 2.5 years in software engineering");
    expect(dec.experienceYears).toBe("2");
    expect(dec.experienceMonths).toBe("6");
    expect(dec.totalExperience).toBe("2 years 6 months");

    // c. "30 months"
    const totalMos = extractExperience("Total experience: 30 months across startups");
    expect(totalMos.experienceYears).toBe("2");
    expect(totalMos.experienceMonths).toBe("6");
    expect(totalMos.totalExperience).toBe("2 years 6 months");

    // d. "6 months"
    const mosOnly = extractExperience("Professional experience of 6 months as junior analyst");
    expect(mosOnly.experienceYears).toBe("0");
    expect(mosOnly.experienceMonths).toBe("6");
    expect(mosOnly.totalExperience).toBe("6 months");

    // e. "5 years"
    const yrsOnly = extractExperience("Over 5 years of experience in system design");
    expect(yrsOnly.experienceYears).toBe("5");
    expect(yrsOnly.experienceMonths).toBe("0");
    expect(yrsOnly.totalExperience).toBe("5 years");
  });

  it("17. handles missing or ambiguous experience without inventing numbers", () => {
    const ambiguous = "Enthusiastic developer who enjoys writing clean code.";
    const exp = extractExperience(ambiguous);
    expect(exp.experienceYears).toBeUndefined();
    expect(exp.experienceMonths).toBeUndefined();
    expect(exp.totalExperience).toBeUndefined();
  });

  it("18. merges overlapping employment dates so they are not counted twice", () => {
    const resumeWithOverlap = `
ALEX CHEN
Full Stack Developer
alex@example.com

EXPERIENCE
Senior Frontend Developer at Alpha Corp
2018 - 2021
- Built UI components and state management architecture.

Backend Engineer at Beta Systems
2020 - 2023
- Designed REST APIs and relational database models.
`;
    // Job 1: 2018 to 2021 (3 years)
    // Job 2: 2020 to 2023 (3 years)
    // Overlapping interval: 2020-2021
    // Total merged interval: 2018 to 2023 = 5 years (not 3 + 3 = 6 years)
    const result = parseResumeText(resumeWithOverlap);
    expect(result.fields.experienceYears).toBe("5");
    expect(result.fields.experienceMonths).toBe("0");
    expect(result.fields.totalExperience).toBe("5 years");
  });

  it("19. does not invent missing currency, period, notice period or infer salary from seniority", () => {
    const vpResume = `
VICTORIA PRINCE
Vice President of Engineering at Meta
Victoria.prince@meta.com | Menlo Park, CA
10 years of experience managing global teams.
Notice Period: 30 days
`;
    const result = parseResumeText(vpResume);
    // Despite being a VP at Meta, CTC must NOT be inferred or guessed
    expect(result.fields.currentCtc).toBeUndefined();
    expect(result.fields.expectedCtc).toBeUndefined();
    expect(result.fields.salaryCurrency).toBeUndefined();
    expect(result.fields.salaryPeriod).toBeUndefined();

    // Notice period was explicitly stated
    expect(result.fields.noticePeriod).toBe("30 days");
  });

  it("20. extracts structured work experience entries with company, role, dates, description", () => {
    const resume = `
DEVELOPER
dev@corp.com

EXPERIENCE
Lead Architect at NovaBridge Solutions
Jan 2021 - Present
- Architected enterprise cloud systems and microservices.
- Mentored junior engineers and led code reviews.

Software Engineer at Harbor Peak Group
2018 - 2020
- Developed backend services using Node.js and PostgreSQL.
`;
    const result = parseResumeText(resume);
    expect(result.fields.workExperienceEntries).toBeDefined();
    expect(result.fields.workExperienceEntries).toHaveLength(2);

    const directEntries = extractWorkExperienceEntries({
      EXPERIENCE: [
        "Lead Architect at NovaBridge Solutions",
        "Jan 2021 - Present",
        "- Microservices",
      ],
    });
    expect(directEntries).toHaveLength(1);
    expect(directEntries[0].company).toBe("NovaBridge Solutions");

    const first = result.fields.workExperienceEntries![0];
    expect(first.role).toBe("Lead Architect");
    expect(first.company).toBe("NovaBridge Solutions");
    expect(first.dates).toContain("2021");
    expect(first.description).toContain("microservices");

    const second = result.fields.workExperienceEntries![1];
    expect(second.role).toBe("Software Engineer");
    expect(second.company).toBe("Harbor Peak Group");
    expect(second.dates).toContain("2018");
  });

  it("21. extracts relevant experience and highest qualification", () => {
    const resume = `
DEVON TUCKER
devon@tucker.io
Highest Qualification: Master of Science in Data Analytics
Relevant Experience: 3 years
Notice Period: Immediate
`;
    const result = parseResumeText(resume);
    expect(result.fields.highestQualification).toBe("Master of Science in Data Analytics");
    expect(result.fields.relevantExperience).toBe("3 years");
    expect(result.fields.noticePeriod).toBe("Immediate");

    expect(extractRelevantExperience("Relevant Experience: 5 years")).toBe("5 years");
    expect(extractNoticePeriod("Notice Period: 60 days")).toBe("60 days");
  });

  it("22. strips dates from role/company lines and strips months from degrees generically", () => {
    const resume = `
ALEX MORGAN
Product Designer
alex@morgan.design

EDUCATION
UX Industrial Basics and General Application Aug 2016 - Oct 2019
Design Academy Cohort
Major in Automotive Technology.
Bachelor of Design in Process Engineering May 2014 - May 2016
Technical University
Coursework: Structural Modeling

EXPERIENCE
Automation System, Morcelle Program
- Led development of an automated pipeline achieving operational
efficiency.
System UX Engineer, XarrowAI Industries Feb 2021 - Dec 2022
- Designed robotic controls.
`;
    const result = parseResumeText(resume);

    // Company should be XarrowAI Industries, NEVER a date string like "Dec 2022"
    expect(result.fields.currentCompany).toBe("XarrowAI Industries");
    expect(result.fields.currentTitle).toBe("Product Designer");

    // Education degree should be cleanly stripped without trailing month name "May"
    expect(result.fields.degree).toBe("Bachelor of Design in Process Engineering");
    expect(result.fields.university).toBe("Technical University");
    expect(result.fields.graduationYear).toBe("2016");

    // Two education entries, each properly paired
    expect(result.fields.educationEntries).toHaveLength(2);
    expect(result.fields.educationEntries![0].degree).toBe(
      "Bachelor of Design in Process Engineering"
    );
    expect(result.fields.educationEntries![0].institution).toBe("Technical University");
    expect(result.fields.educationEntries![1].degree).toBe(
      "UX Industrial Basics and General Application"
    );
    expect(result.fields.educationEntries![1].institution).toBe("Design Academy Cohort");

    // Two work experience entries without phantom entries from line wrapping ("efficiency.")
    expect(result.fields.workExperienceEntries).toHaveLength(2);
    expect(result.fields.workExperienceEntries![0].company).toBe("XarrowAI Industries");
    expect(result.fields.workExperienceEntries![0].dates).toBe("Feb 2021 - Dec 2022");
    expect(result.fields.workExperienceEntries![1].company).toBe("Morcelle Program");
    expect(result.fields.workExperienceEntries![1].description).toContain("efficiency");
  });
});

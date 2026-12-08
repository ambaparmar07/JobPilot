import { describe, it, expect } from "vitest";
import { matchFieldContext, matchFieldAttributes } from "../../../src/core/matcher/matcher";
import { CandidateProfile } from "../../../src/core/types/profile";

describe("Deterministic Form Matcher Engine", () => {
  const sampleProfile: CandidateProfile = {
    firstName: "Kaval",
    lastName: "Rathod",
    fullName: "Kaval Rathod",
    email: "kaval.rathod.777@gmail.com",
    phone: "+91 7984219838",
    phoneCountryCode: "+91",
    dob: "2004-09-08",
    city: "Ahmedabad",
    state: "Gujarat",
    country: "India",
    currentLocation: "Ahmedabad 380015",
    linkedin: "https://www.linkedin.com/in/kavalrathod/",
    github: "https://github.com/Kaval-Rathod",
    portfolio: "https://kaval-rathod.vercel.app",
    currentTitle: "React Native Developer",
    currentCompany: "Elite Evince Technologies",
    experienceYears: "2",
    skills: "React Native, TypeScript, Python",
    university: "Parul University",
    degree: "B.Tech CSE",
    graduationYear: "2026",
    authorizedToWork: "Yes",
    requireSponsorship: "No",
    noticePeriod: "1 month",
    whyThisCompany: "I admire the company vision.",
    strengths: "Quick adaptability and ownership.",
    customFields: [
      { key: "why do you want to leave", value: "Looking for larger scope and new challenges" },
      { key: "Reason to join", value: "Excited to build high impact products" },
    ],
  };

  it("1. matches exact field names and labels", () => {
    const resultEmail = matchFieldAttributes(
      { name: "applicant_email", labelTexts: ["Email Address *"] },
      sampleProfile
    );
    expect(resultEmail.matched).toBe(true);
    expect(resultEmail.profileKey).toBe("email");
    expect(resultEmail.value).toBe("kaval.rathod.777@gmail.com");

    const resultFirstName = matchFieldAttributes(
      { id: "first_name", labelTexts: ["First Name *"] },
      sampleProfile
    );
    expect(resultFirstName.matched).toBe(true);
    expect(resultFirstName.profileKey).toBe("firstName");
    expect(resultFirstName.value).toBe("Kaval");

    const resultLastName = matchFieldAttributes(
      { id: "last_name", labelTexts: ["Last Name *"] },
      sampleProfile
    );
    expect(resultLastName.matched).toBe(true);
    expect(resultLastName.profileKey).toBe("lastName");
    expect(resultLastName.value).toBe("Rathod");
  });

  it("2. matches label-based context", () => {
    const resCity = matchFieldContext("current city", sampleProfile);
    expect(resCity.matched).toBe(true);
    expect(resCity.profileKey).toBe("city");
    expect(resCity.value).toBe("Ahmedabad");

    const resLocation = matchFieldContext("current location", sampleProfile);
    expect(resLocation.matched).toBe(true);
    expect(resLocation.profileKey).toBe("currentLocation");
    expect(resLocation.value).toBe("Ahmedabad 380015");
  });

  it("3. matches name-based context", () => {
    const resLinkedin = matchFieldAttributes({ name: "linkedin_url" }, sampleProfile);
    expect(resLinkedin.matched).toBe(true);
    expect(resLinkedin.profileKey).toBe("linkedin");
    expect(resLinkedin.value).toBe("https://www.linkedin.com/in/kavalrathod/");

    const resGithub = matchFieldAttributes({ id: "github_profile" }, sampleProfile);
    expect(resGithub.matched).toBe(true);
    expect(resGithub.profileKey).toBe("github");
    expect(resGithub.value).toBe("https://github.com/Kaval-Rathod");
  });

  it("4. matches placeholder-based context", () => {
    const res = matchFieldAttributes(
      { placeholder: "e.g. Immediate notice period" },
      sampleProfile
    );
    expect(res.matched).toBe(true);
    expect(res.profileKey).toBe("noticePeriod");
    expect(res.value).toBe("1 month");
  });

  it("5. matches common aliases and synonyms", () => {
    const resForename = matchFieldContext("given name forename", sampleProfile);
    expect(resForename.matched).toBe(true);
    expect(resForename.profileKey).toBe("firstName");

    const resSurname = matchFieldContext("family name surname", sampleProfile);
    expect(resSurname.matched).toBe(true);
    expect(resSurname.profileKey).toBe("lastName");

    const resCell = matchFieldContext("cell contact num", sampleProfile);
    expect(resCell.matched).toBe(true);
    expect(resCell.profileKey).toBe("phone");
  });

  it("6. handles normalized text with asterisks and bullets", () => {
    const res = matchFieldAttributes(
      { labelTexts: ["✱ First Name:", "• Enter your given name *"] },
      sampleProfile
    );
    expect(res.matched).toBe(true);
    expect(res.profileKey).toBe("firstName");
  });

  it("7. enforces priority order (email=100 > phone=96 > firstName=92 > fullName=85)", () => {
    const resEmail = matchFieldContext("e-mail user email address", sampleProfile);
    expect(resEmail.matched).toBe(true);
    expect(resEmail.profileKey).toBe("email");
    expect(resEmail.score).toBe(100);

    const resPhone = matchFieldContext("phone mobile cell", sampleProfile);
    expect(resPhone.matched).toBe(true);
    expect(resPhone.profileKey).toBe("phone");
    expect(resPhone.score).toBe(96);
  });

  it("8. returns unmatched result for unknown random fields", () => {
    const res = matchFieldContext("unrelated_random_field_xyz_99", sampleProfile);
    expect(res.matched).toBe(false);
    expect(res.profileKey).toBeNull();
    expect(res.value).toBeNull();
  });

  it("9. respects negative patterns (e.g. phone negative check excludes committee/club phone)", () => {
    const res = matchFieldContext("committee lead contact phone", sampleProfile);
    // "committee" is a negative pattern for phone rule
    expect(res.profileKey).not.toBe("phone");
  });

  it("10. matches user-defined custom fields with highest priority", () => {
    const res = matchFieldContext(
      "please tell us why do you want to leave your current role",
      sampleProfile
    );
    expect(res.matched).toBe(true);
    expect(res.isCustom).toBe(true);
    expect(res.profileKey).toBe("why do you want to leave");
    expect(res.value).toBe("Looking for larger scope and new challenges");
  });

  describe("Golden Regression Cases (Sample Test Page Inputs)", () => {
    it("Golden Case 1: First Name field", () => {
      const res = matchFieldAttributes(
        { id: "first_name", name: "first_name", placeholder: "John", labelTexts: ["First Name *"] },
        sampleProfile
      );
      expect(res.matched).toBe(true);
      expect(res.profileKey).toBe("firstName");
      expect(res.value).toBe("Kaval");
    });

    it("Golden Case 2: Applicant Email field", () => {
      const res = matchFieldAttributes(
        {
          id: "applicant_email",
          name: "applicant_email",
          type: "email",
          placeholder: "example@mail.com",
          labelTexts: ["Email Address *"],
        },
        sampleProfile
      );
      expect(res.matched).toBe(true);
      expect(res.profileKey).toBe("email");
      expect(res.value).toBe("kaval.rathod.777@gmail.com");
    });

    it("Golden Case 3: Mobile Phone field", () => {
      const res = matchFieldAttributes(
        {
          id: "mobile_phone",
          name: "mobile_phone",
          type: "tel",
          placeholder: "+1234567890",
          labelTexts: ["Phone / Mobile *"],
        },
        sampleProfile
      );
      expect(res.matched).toBe(true);
      expect(res.profileKey).toBe("phone");
      expect(res.value).toBe("+91 7984219838");
    });

    it("Golden Case 4: Years of Experience field", () => {
      const res = matchFieldAttributes(
        { id: "years_experience", name: "years_experience", labelTexts: ["Years of Experience"] },
        sampleProfile
      );
      expect(res.matched).toBe(true);
      expect(res.profileKey).toBe("experienceYears");
      expect(res.value).toBe("2");
    });

    it("Golden Case 5: Key Skills field", () => {
      const res = matchFieldAttributes(
        { id: "key_skills", name: "key_skills", labelTexts: ["Key Skills & Technologies"] },
        sampleProfile
      );
      expect(res.matched).toBe(true);
      expect(res.profileKey).toBe("skills");
      expect(res.value).toBe("React Native, TypeScript, Python");
    });

    it("Golden Case 6: Authorized to Work field with country in question text", () => {
      const res = matchFieldAttributes(
        {
          name: "auth_work",
          type: "radio",
          labelTexts: ["Are you legally authorized to work in this country?", "Yes"],
        },
        sampleProfile
      );
      expect(res.matched).toBe(true);
      expect(res.profileKey).toBe("authorizedToWork");
      expect(res.value).toBe("Yes");
    });

    it("Golden Case 7: Current CTC and Expected CTC matching", () => {
      const profileWithCtc = {
        ...sampleProfile,
        currentCtc: "15 LPA",
        expectedCtc: "20 LPA",
        salaryCurrency: "INR",
        salaryPeriod: "Annual",
      };

      const resCurrent = matchFieldContext("Current CTC / Compensation", profileWithCtc);
      expect(resCurrent.matched).toBe(true);
      expect(resCurrent.profileKey).toBe("currentCtc");
      expect(resCurrent.value).toBe("15 LPA");

      const resExpected = matchFieldContext("Expected Annual CTC", profileWithCtc);
      expect(resExpected.matched).toBe(true);
      expect(resExpected.profileKey).toBe("expectedCtc");
      expect(resExpected.value).toBe("20 LPA");

      const resCur = matchFieldContext("Salary Currency", profileWithCtc);
      expect(resCur.matched).toBe(true);
      expect(resCur.profileKey).toBe("salaryCurrency");
      expect(resCur.value).toBe("INR");

      const resPeriod = matchFieldContext("Pay Frequency / Salary Period", profileWithCtc);
      expect(resPeriod.matched).toBe(true);
      expect(resPeriod.profileKey).toBe("salaryPeriod");
      expect(resPeriod.value).toBe("Annual");
    });

    it("Golden Case 8: Total Experience, Relevant Experience, Highest Qualification, Notice Period matching", () => {
      const richProfile = {
        ...sampleProfile,
        totalExperience: "3 years 6 months",
        relevantExperience: "3 years",
        experienceMonths: "6",
        highestQualification: "Master of Technology",
        noticePeriod: "30 days",
      };

      const resTotal = matchFieldContext("Total Experience in Years and Months", richProfile);
      expect(resTotal.matched).toBe(true);
      expect(resTotal.profileKey).toBe("totalExperience");
      expect(resTotal.value).toBe("3 years 6 months");

      const resRel = matchFieldContext("Relevant Experience", richProfile);
      expect(resRel.matched).toBe(true);
      expect(resRel.profileKey).toBe("relevantExperience");
      expect(resRel.value).toBe("3 years");

      const resMonths = matchFieldContext("Additional Months of Experience", richProfile);
      expect(resMonths.matched).toBe(true);
      expect(resMonths.profileKey).toBe("experienceMonths");
      expect(resMonths.value).toBe("6");

      const resQual = matchFieldContext("Highest Qualification / Degree", richProfile);
      expect(resQual.matched).toBe(true);
      expect(resQual.profileKey).toBe("highestQualification");
      expect(resQual.value).toBe("Master of Technology");

      const resNotice = matchFieldContext("Notice Period", richProfile);
      expect(resNotice.matched).toBe(true);
      expect(resNotice.profileKey).toBe("noticePeriod");
      expect(resNotice.value).toBe("30 days");
    });

    it("Golden Case 9: Zoho Recruit Address fields (Street, City, State, Country, Postal Code & Full-Address fallback)", () => {
      const addrProfile = {
        ...sampleProfile,
        street: "47 W 13th St",
        city: "New York",
        state: "NY",
        country: "United States",
        postalCode: "10011",
        currentLocation: "New York, NY",
        currentAddress: "47 W 13th St, New York, NY 10011, United States",
      };

      const resStreet = matchFieldAttributes(
        { name: "street", labelTexts: ["Address Information", "Street"] },
        addrProfile
      );
      expect(resStreet.profileKey).toBe("street");
      expect(resStreet.value).toBe("47 W 13th St");

      const resCity = matchFieldAttributes(
        { name: "city", labelTexts: ["Location City"] },
        addrProfile
      );
      expect(resCity.profileKey).toBe("city");
      expect(resCity.value).toBe("New York");

      const resState = matchFieldAttributes(
        { name: "state", labelTexts: ["State / Province"] },
        addrProfile
      );
      expect(resState.profileKey).toBe("state");
      expect(resState.value).toBe("NY");

      const resCountry = matchFieldAttributes(
        { name: "country", labelTexts: ["Location Country *"] },
        addrProfile
      );
      expect(resCountry.profileKey).toBe("country");
      expect(resCountry.value).toBe("United States");

      const resZip = matchFieldAttributes(
        { name: "zip_code", labelTexts: ["Postal Code / ZIP"] },
        addrProfile
      );
      expect(resZip.profileKey).toBe("postalCode");
      expect(resZip.value).toBe("10011");

      // Fallback when only currentAddress is provided
      const fallbackProfile = {
        ...sampleProfile,
        city: "Vadodara",
        state: "Gujarat",
        country: "India",
        postalCode: "390001",
        currentAddress: "12 Alkapuri Society, Vadodara, Gujarat, 390001, India",
      };
      const resFallbackStreet = matchFieldContext("Street Address", fallbackProfile);
      expect(resFallbackStreet.profileKey).toBe("street");
      expect(resFallbackStreet.value).toBe("12 Alkapuri Society");
    });

    it("Golden Case 10: Expected Salary never falls back to current salary and stays empty when unset", () => {
      const onlyCurrentProfile = {
        ...sampleProfile,
        currentSalary: "12 LPA",
        currentCtc: "12 LPA",
        expectedSalary: "",
        expectedCtc: "",
      };
      const resEmpty = matchFieldContext("Expected Salary *", onlyCurrentProfile);
      expect(resEmpty.matched).toBe(false);

      const withExpected = {
        ...onlyCurrentProfile,
        expectedSalary: "$140,000",
      };
      const resFilled = matchFieldContext("Expected Salary *", withExpected);
      expect(resFilled.matched).toBe(true);
      expect(resFilled.profileKey).toBe("expectedSalary");
      expect(resFilled.value).toBe("$140,000");
    });

    it("Golden Case 11: LinkedIn URL variations never map to GitHub or Portfolio", () => {
      const linksProfile = {
        ...sampleProfile,
        linkedin: "https://www.linkedin.com/in/kavalrathod/",
        github: "https://github.com/kavalrathod",
        portfolio: "https://kaval.dev",
      };

      const labels = [
        "LinkedIn",
        "LinkedIn URL",
        "LinkedIn Profile",
        "LinkedIn Profile URL",
        "Professional Profile URL",
        "Linked-In Website",
      ];

      for (const label of labels) {
        const res = matchFieldContext(label, linksProfile);
        expect(res.matched).toBe(true);
        expect(res.profileKey).toBe("linkedin");
        expect(res.value).toBe("https://www.linkedin.com/in/kavalrathod/");
      }

      const ghRes = matchFieldContext("GitHub Profile URL", linksProfile);
      expect(ghRes.profileKey).toBe("github");
      expect(ghRes.value).toBe("https://github.com/kavalrathod");
    });

    it("Golden Case 12: Education Major / Field of Study maps independently from Degree and University", () => {
      const eduProfile = {
        ...sampleProfile,
        university: "Parul University",
        degree: "B.Tech",
        major: "Computer Science and Engineering",
      };

      const resMajor = matchFieldContext("Field of Study / Major", eduProfile);
      expect(resMajor.matched).toBe(true);
      expect(resMajor.profileKey).toBe("major");
      expect(resMajor.value).toBe("Computer Science and Engineering");

      const resDeg = matchFieldContext("Degree / Qualification", eduProfile);
      expect(resDeg.profileKey).toBe("degree");
      expect(resDeg.value).toBe("B.Tech");

      const resUniv = matchFieldContext("University / Institution", eduProfile);
      expect(resUniv.profileKey).toBe("university");
      expect(resUniv.value).toBe("Parul University");
    });
  });
});

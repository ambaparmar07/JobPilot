import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  autofillRepeaters,
  isElementVisible,
  autofillPage,
} from "../../../src/extension/content/autofill";
import type { NormalizedContentProfile } from "../../../src/core/content/profileNormalization";

describe("Part D & E: Dynamic Repeaters and Multi-Page Autofill", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const testProfile: NormalizedContentProfile = {
    fullName: "Alex Rivera",
    email: "alex.rivera@example.com",
    phone: "555-123-4567",
    currentTitle: "Lead Infrastructure Engineer",
    currentCompany: "Nexus Cloud",
    customFieldsMap: {},
    workExperienceEntries: [
      {
        company: "Nexus Cloud",
        jobTitle: "Lead Infrastructure Engineer",
        startDate: "2022",
        endDate: "Present",
        dates: "2022 - Present",
        isCurrent: true,
        description: "Architected multi-region Kubernetes clusters.",
      },
      {
        company: "Apex Systems",
        jobTitle: "Systems Engineer",
        startDate: "2019",
        endDate: "2022",
        dates: "2019 - 2022",
        isCurrent: false,
        description: "Automated deployment pipelines using Terraform and Ansible.",
      },
    ],
    educationEntries: [
      {
        institution: "Georgia Tech",
        degree: "M.S. Computer Science",
        fieldOfStudy: "Computing Systems",
        graduationYear: "2022",
      },
      {
        institution: "University of Florida",
        degree: "B.S. Computer Engineering",
        fieldOfStudy: "Computer Engineering",
        graduationYear: "2019",
      },
    ],
  };

  it("1. isElementVisible correctly detects visible fields and ignores hidden step fields", () => {
    const visibleEl = {
      getAttribute: () => "text",
      parentElement: null,
    } as unknown as HTMLElement;

    const hiddenStep = {
      parentElement: null,
    } as unknown as HTMLElement;

    const hiddenStepEl = {
      getAttribute: () => "text",
      parentElement: hiddenStep,
    } as unknown as HTMLElement;

    (globalThis as unknown as { window: unknown }).window = {
      getComputedStyle: (el: HTMLElement) => {
        if (el === hiddenStep) {
          return { display: "none", visibility: "visible", opacity: "1" };
        }
        return { display: "block", visibility: "visible", opacity: "1" };
      },
    };

    expect(isElementVisible(visibleEl)).toBe(true);
    expect(isElementVisible(hiddenStepEl)).toBe(false);
  });

  it("2. autofillRepeaters identifies Experience Details section, triggers Add button, and maps entries cleanly", async () => {
    const existingTitleInput = {
      tagName: "INPUT",
      name: "exp_title[]",
      id: "exp_title_0",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: () => "text",
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const existingCompanyInput = {
      tagName: "INPUT",
      name: "exp_company[]",
      id: "exp_company_0",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: () => "text",
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const row0 = {
      classList: { contains: () => true },
      getAttribute: () => null,
      querySelectorAll: (sel: string) => {
        if (sel.includes("input")) return [existingTitleInput, existingCompanyInput];
        return [];
      },
    } as unknown as HTMLElement;

    let addedRow: HTMLElement | null = null;
    const newTitleInput = {
      tagName: "INPUT",
      name: "exp_title[]",
      id: "exp_title_1",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: () => "text",
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const newCompanyInput = {
      tagName: "INPUT",
      name: "exp_company[]",
      id: "exp_company_1",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: () => "text",
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const addBtn = {
      textContent: "+ Add Experience Details",
      value: "",
      click: () => {
        addedRow = {
          classList: { contains: () => true },
          getAttribute: () => null,
          querySelectorAll: (sel: string) => {
            if (sel.includes("input")) return [newTitleInput, newCompanyInput];
            return [];
          },
        } as unknown as HTMLElement;
      },
      getAttribute: () => null,
    } as unknown as HTMLElement;

    const container = {
      closest: () => container,
      getAttribute: () => null,
      querySelectorAll: (sel: string) => {
        if (sel.includes("button")) return [addBtn];
        if (sel.includes(".repeater-card") || sel.includes(".experience-entry")) {
          return addedRow ? [row0, addedRow] : [row0];
        }
        return [];
      },
    } as unknown as HTMLElement;

    const heading = {
      innerText: "Experience Details",
      textContent: "Experience Details",
      closest: () => container,
      getAttribute: () => null,
    } as unknown as HTMLElement;

    (globalThis as unknown as { document: unknown }).document = {
      querySelectorAll: (sel: string) => {
        if (sel.includes("h1, h2, h3, h4")) return [heading];
        return [];
      },
      getElementById: () => null,
      createElement: () => ({ appendChild: () => {}, classList: { add: () => {} } }),
      body: { appendChild: () => {} },
    };

    (globalThis as unknown as { window: unknown }).window = {
      getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }),
    };

    const res = await autofillRepeaters(testProfile);
    expect(res.repeaterFilled).toBeGreaterThanOrEqual(4);
    expect((existingTitleInput as HTMLInputElement).value).toBe("Lead Infrastructure Engineer");
    expect((existingCompanyInput as HTMLInputElement).value).toBe("Nexus Cloud");
    expect((newTitleInput as HTMLInputElement).value).toBe("Systems Engineer");
    expect((newCompanyInput as HTMLInputElement).value).toBe("Apex Systems");
  });

  it("3. autofillPage tracks filled and skipped count across the visible form step", async () => {
    const nameInput = {
      tagName: "INPUT",
      name: "full_name",
      id: "full_name",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: () => "text",
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const unknownCustomInput = {
      tagName: "INPUT",
      name: "unmatched_custom_random_code_xyz",
      id: "random_code",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: () => "text",
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    (globalThis as unknown as { document: unknown }).document = {
      querySelectorAll: (sel: string) => {
        if (sel.includes("input") && !sel.includes("h1")) {
          return [nameInput, unknownCustomInput];
        }
        return [];
      },
      getElementById: () => null,
      createElement: () => ({ appendChild: () => {}, classList: { add: () => {} } }),
      body: { appendChild: () => {} },
    };

    (globalThis as unknown as { window: unknown }).window = {
      getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }),
    };

    const result = await autofillPage(testProfile);
    expect(result.filledCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect((nameInput as HTMLInputElement).value).toBe("Alex Rivera");
  });

  it("4. autofillRepeaters fills distinct experience cards without cross-polluting or overwriting with entry 0", async () => {
    const card1Company = {
      tagName: "INPUT",
      name: "company_name_0",
      id: "company_0",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Company Name" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card1Title = {
      tagName: "INPUT",
      name: "job_title_0",
      id: "title_0",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Job Title" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card1Joining = {
      tagName: "INPUT",
      name: "date_of_joining_0",
      id: "doj_0",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Date of Joining" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card1Relieving = {
      tagName: "INPUT",
      name: "date_of_relieving_0",
      id: "dor_0",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Date of Relieving" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card1Location = {
      tagName: "INPUT",
      name: "location_0",
      id: "loc_0",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Location" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card2Company = {
      tagName: "INPUT",
      name: "company_name_1",
      id: "company_1",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Company Name" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card2Title = {
      tagName: "INPUT",
      name: "job_title_1",
      id: "title_1",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Job Title" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card2Joining = {
      tagName: "INPUT",
      name: "date_of_joining_1",
      id: "doj_1",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Date of Joining" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card2Relieving = {
      tagName: "INPUT",
      name: "date_of_relieving_1",
      id: "dor_1",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Date of Relieving" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card1 = {
      tagName: "DIV",
      className: "repeater-card",
      querySelectorAll: (sel: string) => {
        if (sel.includes("input"))
          return [card1Company, card1Title, card1Joining, card1Relieving, card1Location];
        return [];
      },
    } as unknown as HTMLElement;

    const card2 = {
      tagName: "DIV",
      className: "repeater-card",
      querySelectorAll: (sel: string) => {
        if (sel.includes("input")) return [card2Company, card2Title, card2Joining, card2Relieving];
        return [];
      },
    } as unknown as HTMLElement;

    const heading = {
      tagName: "H3",
      textContent: "Work Experience History",
      parentElement: null,
    } as unknown as HTMLElement;

    const sectionContainer = {
      tagName: "SECTION",
      parentElement: null,
      querySelectorAll: (sel: string) => {
        if (sel.includes("repeater-card")) return [card1, card2];
        if (sel.includes("input"))
          return [
            card1Company,
            card1Title,
            card1Joining,
            card1Relieving,
            card1Location,
            card2Company,
            card2Title,
            card2Joining,
            card2Relieving,
          ];
        return [];
      },
    } as unknown as HTMLElement;
    (heading as unknown as { parentElement: HTMLElement | null }).parentElement = sectionContainer;

    (globalThis as unknown as { document: unknown }).document = {
      querySelectorAll: (sel: string) => {
        if (sel.includes("h1") || sel.includes("h3")) return [heading];
        if (sel.includes("repeater-card")) return [card1, card2];
        return [];
      },
      getElementById: () => null,
      body: { appendChild: () => {} },
    };

    (globalThis as unknown as { window: unknown }).window = {
      getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }),
    };

    const multiProfile: NormalizedContentProfile = {
      fullName: "Amba Parmar",
      workExperienceEntries: [
        {
          company: "XarrowAI Industries",
          jobTitle: "System UX Engineer",
          startDate: "16 June 2014",
          endDate: "16 July 2018",
          location: "Bengaluru, India",
          isCurrent: false,
          description: "Designed and optimised a robotic control system.",
        },
        {
          company: "Instant Chartz App",
          jobTitle: "Morcelle Program",
          startDate: "01 January 2019",
          endDate: "Present",
          location: "Remote",
          isCurrent: true,
          description: "Led development of advanced automation systems.",
        },
      ],
      customFieldsMap: {},
    };

    const res = await autofillRepeaters(multiProfile);
    expect(res.repeaterFilled).toBeGreaterThanOrEqual(8);

    // Card 1 must have entry 0
    expect((card1Company as HTMLInputElement).value).toBe("XarrowAI Industries");
    expect((card1Title as HTMLInputElement).value).toBe("System UX Engineer");
    expect((card1Joining as HTMLInputElement).value).toBe("16 June 2014");
    expect((card1Relieving as HTMLInputElement).value).toBe("16 July 2018");
    expect((card1Location as HTMLInputElement).value).toBe("Bengaluru, India");

    // Card 2 must have entry 1 (NOT XarrowAI Industries)
    expect((card2Company as HTMLInputElement).value).toBe("Instant Chartz App");
    expect((card2Title as HTMLInputElement).value).toBe("Morcelle Program");
    expect((card2Joining as HTMLInputElement).value).toBe("01 January 2019");
    expect((card2Relieving as HTMLInputElement).value).toBe("Present");
  });

  it("5. autofillRepeaters fills distinct education cards cleanly", async () => {
    const card1Inst = {
      tagName: "INPUT",
      name: "school_0",
      id: "school_0",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "School / University" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card1Degree = {
      tagName: "INPUT",
      name: "degree_0",
      id: "degree_0",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Degree / Qualification" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card2Inst = {
      tagName: "INPUT",
      name: "school_1",
      id: "school_1",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "School / University" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card2Degree = {
      tagName: "INPUT",
      name: "degree_1",
      id: "degree_1",
      value: "",
      disabled: false,
      readOnly: false,
      getAttribute: (attr: string) => (attr === "placeholder" ? "Degree / Qualification" : "text"),
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    const card1 = {
      tagName: "DIV",
      className: "repeater-card",
      querySelectorAll: (sel: string) => {
        if (sel.includes("input")) return [card1Inst, card1Degree];
        return [];
      },
    } as unknown as HTMLElement;

    const card2 = {
      tagName: "DIV",
      className: "repeater-card",
      querySelectorAll: (sel: string) => {
        if (sel.includes("input")) return [card2Inst, card2Degree];
        return [];
      },
    } as unknown as HTMLElement;

    const heading = {
      tagName: "H3",
      textContent: "Education & Qualifications",
      parentElement: null,
    } as unknown as HTMLElement;

    const sectionContainer = {
      tagName: "SECTION",
      parentElement: null,
      querySelectorAll: (sel: string) => {
        if (sel.includes("repeater-card")) return [card1, card2];
        if (sel.includes("input")) return [card1Inst, card1Degree, card2Inst, card2Degree];
        return [];
      },
    } as unknown as HTMLElement;
    (heading as unknown as { parentElement: HTMLElement | null }).parentElement = sectionContainer;

    (globalThis as unknown as { document: unknown }).document = {
      querySelectorAll: (sel: string) => {
        if (sel.includes("h1") || sel.includes("h3")) return [heading];
        if (sel.includes("repeater-card")) return [card1, card2];
        return [];
      },
      getElementById: () => null,
      body: { appendChild: () => {} },
    };

    (globalThis as unknown as { window: unknown }).window = {
      getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }),
    };

    const res = await autofillRepeaters(testProfile);
    expect(res.repeaterFilled).toBe(4);

    expect((card1Inst as HTMLInputElement).value).toBe("Georgia Tech");
    expect((card1Degree as HTMLInputElement).value).toBe("M.S. Computer Science");

    expect((card2Inst as HTMLInputElement).value).toBe("University of Florida");
    expect((card2Degree as HTMLInputElement).value).toBe("B.S. Computer Engineering");
  });

  it("6. autofillPage fills Zoho Recruit pattern: Street, City, State, Country <select>, Postal Code, LinkedIn, and numeric Expected Salary", async () => {
    const makeInput = (name: string, placeholder: string, type = "text") =>
      ({
        tagName: "INPUT",
        name,
        id: name,
        type,
        value: "",
        disabled: false,
        readOnly: false,
        getAttribute: (attr: string) => {
          if (attr === "placeholder") return placeholder;
          if (attr === "type") return type;
          return null;
        },
        dispatchEvent: () => true,
        classList: { add: () => {}, remove: () => {} },
      }) as unknown as HTMLElement;

    const streetEl = makeInput("street", "Street");
    const cityEl = makeInput("city", "City");
    const stateEl = makeInput("state", "State / Province");
    const zipEl = makeInput("postal_code", "Postal Code");
    const linkedinEl = makeInput("linkedin_profile", "LinkedIn Profile URL", "url");
    const expectedSalaryNumEl = makeInput("expected_salary", "Expected Salary", "number");

    const countrySelect = {
      tagName: "SELECT",
      name: "country",
      id: "country",
      value: "",
      disabled: false,
      readOnly: false,
      options: [
        { value: "", text: "-Select-" },
        { value: "US", text: "United States" },
        { value: "IN", text: "India" },
      ],
      getAttribute: () => null,
      dispatchEvent: () => true,
      classList: { add: () => {}, remove: () => {} },
    } as unknown as HTMLElement;

    (globalThis as unknown as { document: unknown }).document = {
      querySelectorAll: (sel: string) => {
        if (sel.includes("input") && !sel.includes("h1")) {
          return [streetEl, cityEl, stateEl, countrySelect, zipEl, linkedinEl, expectedSalaryNumEl];
        }
        return [];
      },
      getElementById: () => null,
      createElement: () => ({ appendChild: () => {}, classList: { add: () => {} } }),
      body: { appendChild: () => {} },
    };

    (globalThis as unknown as { window: unknown }).window = {
      getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }),
    };

    const zohoProfile: NormalizedContentProfile = {
      fullName: "Amba Parmar",
      currentAddress: "47 MG Road, Vadodara, Gujarat, 390001, India",
      city: "Vadodara",
      state: "Gujarat",
      country: "India",
      postalCode: "390001",
      linkedin: "https://www.linkedin.com/in/amba-parmar-1a3262252",
      github: "https://github.com/ambaparmar07",
      expectedSalary: "$140,000",
      customFieldsMap: {},
    };

    const result = await autofillPage(zohoProfile);
    expect(result.filledCount).toBe(7);
    expect((streetEl as HTMLInputElement).value).toBe("47 MG Road");
    expect((cityEl as HTMLInputElement).value).toBe("Vadodara");
    expect((stateEl as HTMLInputElement).value).toBe("Gujarat");
    expect((countrySelect as HTMLSelectElement).value).toBe("IN");
    expect((zipEl as HTMLInputElement).value).toBe("390001");
    expect((linkedinEl as HTMLInputElement).value).toBe(
      "https://www.linkedin.com/in/amba-parmar-1a3262252"
    );
    expect((expectedSalaryNumEl as HTMLInputElement).value).toBe("140000");
  });
});

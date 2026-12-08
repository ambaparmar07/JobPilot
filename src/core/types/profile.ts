import { CustomQuestion } from "./question";

export interface PersonalInfo {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  phoneRaw?: string;
  phoneCountryCode?: string;
  dob?: string;
}

export interface LocationInfo {
  street?: string;
  city?: string;
  state?: string;
  country?: string;
  currentLocation?: string;
  currentAddress?: string;
  postalCode?: string;
}

export interface SocialLinks {
  linkedin?: string;
  github?: string;
  portfolio?: string;
  otherWebsite?: string;
}

export interface WorkExperienceEntry {
  company?: string;
  jobTitle?: string;
  role?: string; // Legacy/alias for jobTitle
  employmentType?: string;
  startDate?: string;
  endDate?: string;
  dates?: string; // Combined/raw dates string for display or legacy compatibility
  isCurrent?: boolean;
  location?: string;
  description?: string;
  achievements?: string;
}

export interface WorkExperience {
  currentTitle?: string;
  currentCompany?: string;
  previousCompany?: string;
  pastCompany?: string;
  employer?: string;
  startDateCurrent?: string;
  experienceYears?: string;
  experienceMonths?: string;
  totalExperience?: string;
  relevantExperience?: string;
  primaryRole?: string;
  organisationType?: string;
  experienceDetails?: string;
  workExperience?: string;
  skills?: string;
  headline?: string;
  summary?: string;
  coverLetter?: string;
  workExperienceEntries?: WorkExperienceEntry[];
}

export interface EducationEntry {
  institution?: string;
  university?: string; // Legacy/alias for institution
  degree?: string;
  fieldOfStudy?: string;
  major?: string; // Legacy/alias for fieldOfStudy
  startMonth?: string;
  startYear?: string;
  endMonth?: string;
  endYear?: string;
  isCurrent?: boolean;
  startDate?: string;
  endDate?: string;
  graduationYear?: string;
  gpa?: string;
  coursework?: string;
}

export interface EducationInfo {
  highestQualification?: string;
  highestDegree?: string;
  degree?: string;
  major?: string;
  university?: string;
  educationCity?: string;
  educationStartYear?: string;
  graduationYear?: string;
  completionYear?: string;
  educationGpa?: string;
  educationEntries?: EducationEntry[];
}

export interface CompensationInfo {
  currentSalary?: string;
  currentSalaryLocal?: string;
  currentSalaryUSD?: string;
  expectedSalary?: string;
  expectedSalaryLocal?: string;
  expectedSalaryUSD?: string;
  desiredSalary?: string;
  currentCtc?: string;
  expectedCtc?: string;
  salaryCurrency?: string;
  salaryPeriod?: string;
}

export interface PreferencesAndScreeners {
  noticePeriod?: string;
  availabilityToStart?: string;
  startDate?: string;
  experienceLevel?: string;
  cityCountry?: string;
  authorizedToWork?: string;
  requireSponsorship?: string;
  gender?: string;
  pronouns?: string;
  willingToRelocate?: string;
  remotePreference?: string;
  internshipType?: string;
  commitmentMonths?: string;
  unpaidStipendWilling?: string;
  hasOwnDevice?: string;
  entrepreneurshipInterest?: string;
  globalProfessionalInterest?: string;
  referrer?: string;
  howHeard?: string;
  reasonForLeaving?: string;
  whyThisCompany?: string;
  strengths?: string;
  weaknesses?: string;
}

export interface EmailTemplateInfo {
  emailSubject?: string;
  emailBody?: string;
  emailDraftIsAiGenerated?: boolean;
  emailDraftIsCustomEdited?: boolean;
  resumeFileName?: string;
  customResumeBase64?: string;
  customResumeName?: string;
}

export interface CandidateProfile
  extends
    PersonalInfo,
    LocationInfo,
    SocialLinks,
    WorkExperience,
    EducationInfo,
    CompensationInfo,
    PreferencesAndScreeners,
    EmailTemplateInfo {
  customFields?: CustomQuestion[];
}

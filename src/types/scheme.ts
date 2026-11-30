export type Language =
  | 'en'
  | 'hi'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'mr'
  | 'gu'
  | 'bn'
  | 'pa'
  | 'or'
  | 'as'
  | 'ur'
  | 'es'
  | 'fr'
  | 'ar'
  | 'de'
  | 'pt'
  | 'zh'
  | 'ja';

export type OccupationType =
  | 'student'
  | 'farmer'
  | 'worker'
  | 'salaried'
  | 'business'
  | 'homemaker'
  | 'jobseeker'
  | 'senior';

export type IncomeCategory =
  | 'below_1l'
  | '1l_to_2_5l'
  | '2_5l_to_5l'
  | '5l_to_8l'
  | 'above_8l';

export interface CitizenProfile {
  age: number | '';
  occupation: OccupationType | '';
  location: string;
  incomeCategory: IncomeCategory | '';
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  preferredLanguage: Language;
  profile: CitizenProfile;
  savedSchemes: SchemeItem[];
  checkedDocs: Record<string, boolean>;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: UserAccount;
}

export type SchemeLevel = 'Central' | 'State';
export type MatchLevel = 'Strong Match' | 'Likely Eligible' | 'Verify Criteria';

export interface EligibilityCriterion {
  criterion: string;
  userStatus: string;
  status: 'met' | 'check' | 'info';
}

export interface ApplicationStep {
  stepTitle: string;
  detail: string;
}

export interface SchemeItem {
  id: string;
  name: string;
  department: string;
  level: SchemeLevel;
  category: string;
  categoryKey:
    | 'agriculture'
    | 'education'
    | 'women_child'
    | 'healthcare'
    | 'housing'
    | 'business'
    | 'senior'
    | 'employment';
  matchLevel: MatchLevel;
  benefitHeadline: string;
  simpleExplanation: string;
  eligibilityBreakdown: EligibilityCriterion[];
  requiredDocuments: string[];
  applicationSteps: ApplicationStep[];
  officialPortalUrl: string;
  offlineOption: string;
}

export interface DiscoverResponse {
  summary: string;
  schemes: SchemeItem[];
}

export interface ExplainResponse {
  simpleExplanation: string;
  eligibilitySummary: string;
  eligibilityBreakdown: EligibilityCriterion[];
  requiredDocuments: string[];
  applicationSteps: ApplicationStep[];
  helpfulTip: string;
}

export interface SchemeChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

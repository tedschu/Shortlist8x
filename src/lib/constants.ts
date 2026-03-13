// Keyword vocabulary for the pre-filter step.
// Only categories the user has excluded in Preferences are active —
// this map defines the vocabulary per category.
export const CATEGORY_KEYWORDS: Record<string, string[]> = {
  Finance: [
    "finance",
    "financial",
    "accounting",
    "accountant",
    "controller",
    "cfo",
    "chief financial",
    "fp&a",
    "financial planning",
    "audit",
    "auditor",
    "tax",
    "payroll",
    "treasury",
    "accounts payable",
    "accounts receivable",
    "bookkeeper",
    "actuary",
  ],
  Legal: [
    "legal",
    "counsel",
    "attorney",
    "lawyer",
    "paralegal",
    "compliance officer",
    "general counsel",
    "associate general counsel",
    "privacy counsel",
    "litigation",
    "regulatory",
  ],
  Sales: [
    "sales",
    "account executive",
    "account manager",
    "sdr",
    "bdr",
    "business development representative",
    "sales development",
    "revenue",
    "inside sales",
    "outside sales",
    "enterprise sales",
    "solution selling",
  ],
  Marketing: [
    "marketing",
    "demand generation",
    "seo",
    "sem",
    "content strategist",
    "brand manager",
    "social media manager",
    "growth marketer",
    "field marketing",
    "product marketing manager",
    "campaign manager",
    "communications manager",
  ],
  HR: [
    "recruiter",
    "recruiting",
    "talent acquisition",
    "human resources",
    "people ops",
    "people operations",
    "hrbp",
    "hr business partner",
    "compensation",
    "benefits",
    "learning and development",
    "l&d",
    "workforce planning",
  ],
  Operations: [
    "operations manager",
    "office manager",
    "facilities",
    "supply chain",
    "logistics",
    "procurement",
    "vendor management",
    "fleet",
    "warehouse",
    "fulfillment",
  ],
  Support: [
    "customer support",
    "customer service",
    "technical support",
    "help desk",
    "service desk",
    "support specialist",
    "support engineer",
    "customer care",
  ],
  Design: [
    "graphic designer",
    "visual designer",
    "brand designer",
    "motion designer",
    "illustrator",
    "art director",
  ],
  Security: [
    "security engineer",
    "security analyst",
    "ciso",
    "chief information security",
    "cybersecurity",
    "penetration tester",
    "soc analyst",
    "information security",
    "threat intelligence",
  ],
};

// Available ATS types
export const ATS_TYPES = ["greenhouse", "lever", "ashby", "workday", "workable", "recruitee", "icims", "homerun", "rippling", "phenom", "teamtailor", "smartrecruiters", "bamboohr", "breezy", "manual"] as const;
export type AtsType = (typeof ATS_TYPES)[number];

// Pipeline defaults (overridable via .env.local)
export const MIN_RELEVANCE_SCORE = parseInt(
  process.env.MIN_RELEVANCE_SCORE ?? "6",
  10
);
export const MAX_DESCRIPTION_CHARS = parseInt(
  process.env.MAX_DESCRIPTION_CHARS ?? "5000",
  10
);
export const CLAUDE_BATCH_SIZE = parseInt(
  process.env.CLAUDE_BATCH_SIZE ?? "50",
  10
);

import type { Cents } from "./money";
import type { CoverageCode } from "./types";

export interface CoverageDefinition {
  code: CoverageCode;
  name: string;
  kind: "base" | "addon";
  annualPremiumCents: Cents;
  limitText: string;
  deductibleCents: Cents | null;
  description: string;
}

/** Fixed price list (spec §5.2). Limits and deductibles are display-only. */
export const COVERAGES: Record<CoverageCode, CoverageDefinition> = {
  gl: {
    code: "gl",
    name: "General Liability",
    kind: "base",
    annualPremiumCents: 180000,
    limitText: "$1M per occurrence / $2M aggregate",
    deductibleCents: 100000,
    description: "Covers injuries and property damage your business causes to others.",
  },
  hnoa: {
    code: "hnoa",
    name: "Hired & Non-Owned Auto",
    kind: "addon",
    annualPremiumCents: 42000,
    limitText: "$1M",
    deductibleCents: 0,
    description: "Covers accidents in rented cars or employees' own cars used for work.",
  },
  cyber: {
    code: "cyber",
    name: "Cyber add-on",
    kind: "addon",
    annualPremiumCents: 120000,
    limitText: "$250K / $250K",
    deductibleCents: 250000,
    description: "Covers data breaches, ransomware and the cost of notifying customers.",
  },
  increased_limits: {
    code: "increased_limits",
    name: "Increased Limits",
    kind: "addon",
    annualPremiumCents: 60000,
    limitText: "$2M per occurrence / $4M aggregate (General Liability)",
    deductibleCents: null,
    description: "Doubles your General Liability limits for bigger contracts.",
  },
};

export const COVERAGE_CODES = Object.keys(COVERAGES) as CoverageCode[];

/** Coverages a broker can add on top of the base (at issue or mid-term). */
export const isAddOn = (code: unknown): code is CoverageCode =>
  typeof code === "string" && code in COVERAGES && COVERAGES[code as CoverageCode].kind === "addon";

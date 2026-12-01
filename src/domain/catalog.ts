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
  /** Plain-language detail for the coverage's details window (display only; simplified, not policy wording). */
  covers: string[];
  excludes: string[];
  example: string;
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
    covers: ["A customer slips on a wet floor and is hurt", "Damage you cause to someone else's property", "Legal defence costs if you're sued for either"],
    excludes: ["Injuries to your own employees (that's workers' comp)", "Damage to your own building or equipment", "Accidents in vehicles (see Hired & Non-Owned Auto)"],
    example: "A customer trips over a box in your shop and breaks a wrist. Their $40,000 medical and legal claim is covered after your $1,000 deductible.",
  },
  hnoa: {
    code: "hnoa",
    name: "Hired & Non-Owned Auto",
    kind: "addon",
    annualPremiumCents: 42000,
    limitText: "$1M",
    deductibleCents: 0,
    description: "Covers accidents in rented cars or employees' own cars used for work.",
    covers: ["Injuries or damage to others in a car you rent for work", "An employee's own car while they run a business errand"],
    excludes: ["Vehicles your business owns (that needs commercial auto)", "Damage to the rented or employee's car itself"],
    example: "An employee rear-ends someone while driving their own car to pick up supplies. The other driver's claim is covered.",
  },
  cyber: {
    code: "cyber",
    name: "Cyber add-on",
    kind: "addon",
    annualPremiumCents: 120000,
    limitText: "$250K / $250K",
    deductibleCents: 250000,
    description: "Covers data breaches, ransomware and the cost of notifying customers.",
    covers: ["Notifying customers and credit monitoring after a data breach", "Ransomware recovery and restoring your data", "Claims from customers whose data was exposed"],
    excludes: ["Breaches that started before the cover's start date", "Upgrading your systems after an attack"],
    example: "Your booking system is hacked and 2,000 customers' emails leak. Notification and recovery costs are covered after your $2,500 deductible.",
  },
  increased_limits: {
    code: "increased_limits",
    name: "Increased Limits",
    kind: "addon",
    annualPremiumCents: 60000,
    limitText: "$2M per occurrence / $4M aggregate (General Liability)",
    deductibleCents: null,
    description: "Doubles your General Liability limits for bigger contracts.",
    covers: ["The same claims as General Liability, up to $2M per occurrence / $4M in total"],
    excludes: ["Anything General Liability doesn't cover"],
    example: "A venue contract requires $2M of liability cover. With Increased Limits you meet it without a separate policy.",
  },
};

export const COVERAGE_CODES = Object.keys(COVERAGES) as CoverageCode[];

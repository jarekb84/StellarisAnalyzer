// Planet roles: what a world is for. Used for the player's plan, suggestions and balance counts.
import type { PlanetRecord } from "./types";

export type ResearchField = "physics" | "society" | "engineering";
export const RESEARCH_FIELDS: ResearchField[] = ["physics", "society", "engineering"];

export type RoleId =
  | ResearchField
  | "research"
  | "alloys"
  | "consumer_goods"
  | "unity"
  | "trade"
  | "minerals"
  | "energy"
  | "food"
  | "strategic"
  | "fortress"
  | "capital"
  | "other";

export interface Role {
  id: RoleId;
  label: string;
  /** Plannable: shown in the plan picker. "research" (field unknown) and "other" aren't. */
  plan: boolean;
}

export const ROLES: Role[] = [
  { id: "physics", label: "Physics research", plan: true },
  { id: "society", label: "Society research", plan: true },
  { id: "engineering", label: "Engineering research", plan: true },
  { id: "alloys", label: "Alloys", plan: true },
  { id: "consumer_goods", label: "Consumer goods", plan: true },
  { id: "unity", label: "Unity", plan: true },
  { id: "trade", label: "Trade", plan: true },
  { id: "minerals", label: "Minerals", plan: true },
  { id: "energy", label: "Energy", plan: true },
  { id: "food", label: "Food", plan: true },
  { id: "strategic", label: "Strategic resources", plan: true },
  { id: "fortress", label: "Fortress", plan: true },
  { id: "capital", label: "Capital", plan: false },
  { id: "research", label: "Research", plan: false },
  { id: "other", label: "Other", plan: false },
];

const BY_ID = new Map(ROLES.map((r) => [r.id, r]));
export const roleLabel = (id: string) => BY_ID.get(id as RoleId)?.label ?? id;
export const isResearch = (id: string): id is ResearchField | "research" =>
  id === "research" || RESEARCH_FIELDS.includes(id as ResearchField);

/** The resource a role is judged by. */
export const ROLE_RESOURCE: Partial<Record<RoleId, string>> = {
  physics: "physics_research",
  society: "society_research",
  engineering: "engineering_research",
  alloys: "alloys",
  consumer_goods: "consumer_goods",
  unity: "unity",
  trade: "trade",
  minerals: "minerals",
  energy: "energy",
  food: "food",
};

/** Roles that live in city districts, through the zone in their specialization slots. */
export const CITY_ROLES: RoleId[] = [
  "physics",
  "society",
  "engineering",
  "alloys",
  "consumer_goods",
  "unity",
  "trade",
];

/** The city zone a role builds (zone keys from common/zones). */
export const ROLE_ZONE: Partial<Record<RoleId, string>> = {
  physics: "zone_research_physics",
  society: "zone_research_society",
  engineering: "zone_research_engineering",
  research: "zone_research",
  alloys: "zone_foundry",
  consumer_goods: "zone_factory",
  unity: "zone_unity",
  trade: "zone_trade",
  fortress: "zone_fortress",
};

/** Icon ids (see app/icons.tsx): the resource a role makes, or its zone's icon. */
export const ROLE_ICON: Record<RoleId, string> = {
  physics: "res:physics_research",
  society: "res:society_research",
  engineering: "res:engineering_research",
  research: "GFX_district_specialization_research",
  alloys: "res:alloys",
  consumer_goods: "res:consumer_goods",
  unity: "res:unity",
  trade: "res:trade",
  minerals: "res:minerals",
  energy: "res:energy",
  food: "res:food",
  strategic: "GFX_resource_strategic",
  fortress: "GFX_district_specialization_fortress",
  capital: "GFX_text_stability",
  other: "",
};

/** Biggest research field this planet produces, if it produces any. */
export function mainResearchField(p: PlanetRecord): ResearchField | null {
  let best: ResearchField | null = null;
  for (const f of RESEARCH_FIELDS) {
    const v = p.produces[`${f}_research`] ?? 0;
    if (v > 0 && (!best || v > (p.produces[`${best}_research`] ?? 0))) best = f;
  }
  return best;
}

// Designation keys (col_foundry, col_habitat_energy, col_ring_research…) by keyword.
const DESIGNATION_ROLES: [RegExp, RoleId][] = [
  [/capital/, "capital"],
  [/foundry|forge/, "alloys"],
  [/factory/, "consumer_goods"],
  [/research|tech|science/, "research"],
  [/mining|mine/, "minerals"],
  [/generator|energy/, "energy"],
  [/farm|agri|food/, "food"],
  [/unity|bureau|spiritual/, "unity"],
  [/trade|commercial|city|urban/, "trade"],
  [/fortress|military/, "fortress"],
  [/rare|strategic/, "strategic"],
];

/**
 * What the planet is set up as now, from its designation. A research world is
 * narrowed to the field it produces most.
 */
export function currentRole(p: PlanetRecord): RoleId {
  let role: RoleId = "other";
  for (const [re, id] of DESIGNATION_ROLES) {
    if (re.test(p.designation)) {
      role = id;
      break;
    }
  }
  if (role === "research") return mainResearchField(p) ?? "research";
  if (role === "other" && /industrial/.test(p.designation))
    return (p.produces.alloys ?? 0) >= (p.produces.consumer_goods ?? 0)
      ? "alloys"
      : "consumer_goods";
  return role;
}

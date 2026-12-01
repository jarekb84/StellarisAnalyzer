/**
 * What gets stored per planet at each imported save. Names are resolved at import time
 * so a snapshot stays readable after a game update. Pop and job counts are the game's
 * own units (the planet view's numbers: a building's jobs come in hundreds).
 */

export interface PopGroupRow {
  speciesId: string;
  species: string;
  /** organic, robot (ROBOT class), machine (MACHINE class). */
  kind: "organic" | "robot" | "machine";
  /** ruler, specialist, worker, civilian, slave_unemployment, … */
  stratum: string;
  stratumName: string;
  pops: number;
  /** Working a real job. */
  employed: number;
  /** In the civilian or an unemployment placeholder job, or in none: free to resettle. */
  idle: number;
  habitability: number;
}

export interface JobRow {
  type: string;
  name: string;
  stratum: string;
  filled: number;
  max: number;
  /**
   * Bonus workforce: what the workers make beyond their numbers, from job efficiency (species
   * traits, buildings, technologies, edicts). Output goes with filled + bonus. Missing before
   * extract version 9.
   */
  bonus?: number;
  /** Workers by species id. Missing before extract version 9. */
  workers?: Record<string, number>;
  /** Workforce from automation rather than pops: filled = workers + automated. Since version 9. */
  automated?: number;
}

/**
 * A placeholder job: no capacity, it holds pops without a real job (civilian, unemployed, being
 * assimilated, purged, livestock…). Its workers by species id.
 */
export interface PlaceholderJobRow {
  type: string;
  name: string;
  workers: Record<string, number>;
}

/** A species with pops on the player's planets. */
export interface SpeciesRow {
  id: string;
  name: string;
  kind: PopGroupRow["kind"];
  /** Its portrait key (`psionic_08`), for a picture some day. */
  portrait: string;
  traits: { key: string; name: string }[];
  /**
   * Job type → what its traits add to that job's efficiency (0.15: +15%), for jobs on our planets
   * it changes. Missing when the game data was loaded before 1.4.0.
   */
  jobBonus?: Record<string, number>;
}

export interface DistrictRow {
  type: string;
  name: string;
  built: number;
  /** How many the deposits allow (rural districts); null when deposits don't cap it. */
  cap: number | null;
}

export interface CountRow {
  type: string;
  name: string;
  count: number;
}

/** One zone slot of a district: the government slot, a city specialization, a rural one. */
export interface ZoneSlotRow {
  district: string;
  /** Zone type, or "" when the slot has no zone (none chosen, or not unlocked yet). */
  zone: string;
  name: string;
  buildings: number;
  /** Building slots the zone opens, from the install's zone definitions. */
  slots: number;
}

export interface DepositRow extends CountRow {
  category: string;
  /** Resources it yields or boosts (resource keys). */
  boosts: string[];
}

/** Worked jobs of one economic category, and what they make before modifiers. */
export interface JobBaseRow {
  /**
   * The category and its ancestors, nearest first (`planet_miners`, `planet_jobs_worker`,
   * `planet_jobs_productive`, `planet_jobs`, …): a modifier on any of them reaches these jobs.
   */
  categories: string[];
  /** Jobs worked, in jobs of 100 workforce. */
  jobs: number;
  produces: Record<string, number>;
}

export interface PlanetRecord {
  planetId: string;
  colonyId: string;
  name: string;
  systemId: string;
  system: string;
  planetClass: string;
  className: string;
  size: number;
  designation: string;
  designationName: string;
  sectorId: string | null;
  sector: string | null;
  /** This colony is its sector's capital. */
  sectorCapital: boolean;
  /** The governor of the sector's capital, if any. */
  sectorGovernor: string | null;
  governor: string | null;
  /** The governor's leader id. Missing in snapshots imported before extract version 4. */
  governorId?: string | null;
  colonizedOn: string;
  automation: boolean;

  pops: number;
  housing: number;
  housingUsed: number;
  stability: number;
  crime: number;
  amenities: number;
  amenitiesUsed: number;
  /** Change in pops over the last month, and its parts (Growth, Assembly, Emigration…). */
  growth: number;
  growthBy: Record<string, number>;

  groups: PopGroupRow[];
  jobs: JobRow[];
  districts: DistrictRow[];
  /**
   * Estimate: planet size plus deposit adjustments. Capital buildings, techs and
   * habitat rules aren't counted, so it can be below what's built.
   */
  maxDistricts: number;
  /** Pops held in placeholder jobs, by job. Missing before extract version 9. */
  placeholders?: PlaceholderJobRow[];
  zones: CountRow[];
  /** Every zone slot. Missing in snapshots imported before zones were read (extract version 3). */
  zoneSlots?: ZoneSlotRow[];
  buildings: CountRow[];
  deposits: DepositRow[];
  /**
   * What the planet's worked jobs make before modifiers, per economic category: the base a
   * governor's percentage bonus multiplies. Missing before extract version 4.
   */
  jobBase?: JobBaseRow[];
  /** Monthly output and net (output minus upkeep) per resource key. */
  produces: Record<string, number>;
  net: Record<string, number>;
}

/** One economic category of the empire's monthly budget (the game's Budget tab). */
export interface BudgetRow {
  /** Economic category key (`planet_farmers`, `ships`), or `trade:monthly_trades` for the market. */
  category: string;
  name: string;
  /**
   * The top bar tooltip's line it's counted under (`planet_jobs`, "Jobs"). Missing before
   * extract version 8, and the category itself when the game data has no hidden categories.
   */
  line?: string;
  lineName?: string;
  /** Resource → amount a month. Expenses are positive. */
  income: Record<string, number>;
  expenses: Record<string, number>;
}

/** Every owned colony at one save. One row per playthrough and game date. */
export interface PlanetSnapshot {
  id: string; // `${playthroughId}|${gameDate}`
  playthroughId: string;
  gameDate: string;
  saveName: string;
  planets: PlanetRecord[];
  /** Resource key → display name, for every resource a planet mentions. */
  resourceNames: Record<string, string>;
  /** Strategic and rare resource keys (volatile_motes, sr_zro, …). */
  strategic: string[];
  /** The empire's budget that month. Missing before extract version 7. */
  budget?: BudgetRow[];
  /** Every species with pops on the player's planets. Missing before extract version 9. */
  species?: SpeciesRow[];
}

/** What the player intends a planet to become. Edited in the app, never read from the save. */
export interface PlanetPlan {
  id: string; // `${playthroughId}|${planetId}`
  playthroughId: string;
  planetId: string;
  role: string; // a RoleId, or "" for no plan yet
  notes: string;
  updatedAt: number;
}

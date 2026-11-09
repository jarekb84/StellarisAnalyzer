/**
 * The player's leaders, from a save.
 *
 *   country[player].owned_leaders                        → leaders[id]   (hired)
 *   country[player].modules.standard_leader_module.leaders → leaders[id] (the recruitment pool)
 *   leaders[id]: name, class, level, age, traits (repeated), location { type id }
 *   colony[id].governor                                  → the leader governing it
 *   country.ruler; country.government.council_positions → council_positions.council_positions[id].leader
 *
 * A leader's `location` says where they are (`type=planet id=<colony>`, `ship`, `army`,
 * `spy_network`…); a planet location is a governorship only when that colony names them.
 * Councilors keep their other post: a governor or an admiral can sit on the council too.
 */
import type { TraitInfo } from "@/gamedata/leaders";
import { type Loc, renderName } from "@/gamedata/loc";
import type { Gamestate } from "@/parse/gamestate";
import type { PdxNode } from "@/parse/pdx";
import type { LeaderRecord, LeaderTrait, Post } from "./types";

export interface LeaderExtract {
  leaders: LeaderRecord[];
}

export interface LeaderOptions {
  loc: Loc;
  traits: ReadonlyMap<string, TraitInfo>;
}

const ids = (node: PdxNode | undefined) =>
  (node?.values() ?? []).filter((v): v is string => typeof v === "string");

const POST_BY_LOCATION: Record<string, Post> = {
  ship: "fleet",
  army: "army",
  spy_network: "envoy",
  galactic_community: "envoy",
  federation: "envoy",
  council_position: "council",
};

function traitRows(leader: PdxNode, opts: LeaderOptions): LeaderTrait[] {
  return leader
    .all("traits")
    .filter((t): t is string => typeof t === "string")
    .map((key) => {
      const info = opts.traits.get(key);
      return {
        key,
        name: info?.name || key.replace(/^leader_trait_/, "").replaceAll("_", " "),
        planet: info?.planet ?? {},
        sector: info?.sector ?? {},
      };
    });
}

export function extractLeaders(gs: Gamestate, opts: LeaderOptions): LeaderExtract {
  const player = gs.playerCountry();
  const country = player === null ? null : gs.table("country").get(player);
  if (!country) return { leaders: [] };
  const leaders = gs.table("leaders");
  const colonies = gs.table("colony");
  const positions = gs.table("council_positions", "council_positions");
  const council = new Set(
    ids(country.node("government")?.node("council_positions"))
      .map((id) => positions.get(id)?.str("leader"))
      .filter((id): id is string => !!id),
  );
  const ruler = country.str("ruler");
  const pool = ids(country.node("modules")?.node("standard_leader_module")?.node("leaders"));

  const read = (id: string, hired: boolean): LeaderRecord | null => {
    const l = leaders.get(id);
    if (!l) return null;
    const location = l.node("location");
    const at = location?.str("type") ?? "";
    const where = location?.str("id") ?? "";
    const governs = at === "planet" && colonies.get(where)?.str("governor") === id;
    const post: Post = !hired
      ? "pool"
      : governs
        ? "governor"
        : id === ruler
          ? "ruler"
          : (POST_BY_LOCATION[at] ?? (council.has(id) ? "council" : "free"));
    const name = l.node("name");
    return {
      leaderId: id,
      name: renderName(opts.loc, name?.get("full_names") ?? name),
      class: l.str("class") ?? "",
      level: l.num("level"),
      age: l.num("age"),
      traits: traitRows(l, opts),
      post,
      councilor: council.has(id),
      colonyId: governs ? where : null,
    };
  };
  const out = [
    ...ids(country.node("owned_leaders")).map((id) => read(id, true)),
    ...pool.map((id) => read(id, false)),
  ].filter((l): l is LeaderRecord => !!l);
  out.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
  return { leaders: out };
}

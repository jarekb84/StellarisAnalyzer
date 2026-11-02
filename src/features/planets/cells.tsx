// Cells shared by the planet list's tabs: the planet, its role, strategic resources, alerts,
// districts and zones. Empty means blank: no dashes, so only what's there draws the eye.
import { GameIcon } from "@/app/icons";
import type { ZoneInfo } from "@/gamedata/zones";
import { ACTION_ICON, type ActionKind, type PlanetAction, type PlanetRow } from "./actions";
import { currentRole, ROLE_ICON, roleLabel } from "./roles";
import { depositNames } from "./suggest";
import type { ZoneSlotRow } from "./types";

const int = (n: number) => Math.round(n).toLocaleString();
const one = (n: number) => (n >= 10 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, ""));

export function PlanetCell({ row, open }: { row: PlanetRow; open: (id: string) => void }) {
  const { p } = row;
  return (
    <div className="pcell">
      <button type="button" className="pname" onClick={() => open(p.planetId)}>
        {p.name}
      </button>
      {p.sectorCapital && (
        <span className="flag" title={`Capital of ${p.sector ?? "its sector"}`}>
          ★
        </span>
      )}
      <div
        className="psub"
        title={`${p.className}${p.governor ? ` · governor ${p.governor}` : ""}`}
      >
        {p.size} · {p.designationName}
      </div>
    </div>
  );
}

/** A role as its icon, with the name as fallback text and tooltip. */
export function RoleIcon({ role, title }: { role: string; title?: string }) {
  const label = roleLabel(role);
  const icon = ROLE_ICON[role as keyof typeof ROLE_ICON] ?? "";
  return (
    <span className="role" title={title ?? label}>
      <GameIcon
        id={icon}
        title={title ?? label}
        fallback={<span className="role-text">{label}</span>}
      />
    </span>
  );
}

/** The plan's role; without a plan, what the planet is set up as now, dimmed. */
export function RoleCell({ row }: { row: PlanetRow }) {
  const now = currentRole(row.p);
  const plan = row.plan?.role;
  if (!plan)
    return (
      <span className="dimmed">
        <RoleIcon role={now} title={`No plan · set up as ${row.p.designationName}`} />
      </span>
    );
  const off =
    now !== plan &&
    now !== "capital" &&
    !(now === "research" && /physics|society|engineering/.test(plan));
  return (
    <span className={off ? "role-off" : undefined}>
      <RoleIcon
        role={plan}
        title={`Plan: ${roleLabel(plan)} · set up as ${row.p.designationName}${off ? " (differs)" : ""}`}
      />
    </span>
  );
}

/**
 * One strategic resource: monthly output, with a dot per deposit (hollow while nothing
 * extracts it). Blank when the planet has neither.
 */
export function SrCell({ row, sr, name }: { row: PlanetRow; sr: string; name: string }) {
  const deposits = row.m.srDeposits[sr] ?? 0;
  const out = row.p.produces[sr] ?? 0;
  if (!deposits && out < 0.05) return null;
  const tip = [
    deposits ? depositNames(row.p, sr) : `No ${name} deposit: made by buildings`,
    out >= 0.05 ? `${one(out)} ${name} a month` : "Not extracted yet",
  ].join("\n");
  return (
    <span className={`sr ${out >= 0.05 ? "" : "untapped"}`} title={tip}>
      {out >= 0.05 && one(out)}
      {deposits > 0 && <span className="dots">{(out >= 0.05 ? "•" : "○").repeat(deposits)}</span>}
    </span>
  );
}

/** Cues as icons; hover for the text. `skip` drops kinds the row already shows as columns. */
export function AlertsCell({
  list,
  skip = [],
}: {
  list: PlanetAction[] | undefined;
  skip?: ActionKind[];
}) {
  const shown = (list ?? []).filter((a) => !skip.includes(a.kind));
  if (!shown.length) return null;
  return (
    <span className="alerts">
      {shown.map((a) => (
        <span key={a.kind} className={`alert sev-${a.severity}`} title={a.text}>
          <GameIcon id={ACTION_ICON[a.kind]} title={a.text} fallback="!" />
        </span>
      ))}
    </span>
  );
}

/** Built, and the deposit cap beside it when deposits cap the district. Blank when neither. */
export function DistrictCount({ built, cap }: { built: number; cap: number | null }) {
  if (!built && !cap) return null;
  return (
    <span className={`dcount ${cap !== null && built >= cap ? "full" : ""}`}>
      {built || <span className="muted">0</span>}
      {cap !== null && <span className="cap">/{cap}</span>}
    </span>
  );
}

/** Zones in place, as icons with a count; empty slots as a hollow box. */
export function ZoneIcons({
  slots,
  zones,
}: {
  slots: ZoneSlotRow[];
  zones: ReadonlyMap<string, ZoneInfo>;
}) {
  const by = new Map<string, { name: string; n: number; open: number }>();
  let empty = 0;
  for (const s of slots) {
    if (s.zone === "zone_default") continue;
    if (!s.zone) {
      empty++;
      continue;
    }
    const z = by.get(s.zone) ?? { name: s.name, n: 0, open: 0 };
    z.n++;
    z.open += Math.max(0, s.slots - s.buildings);
    by.set(s.zone, z);
  }
  if (!by.size && !empty) return null;
  return (
    <span className="zones">
      {[...by].map(([zone, z]) => {
        const tip = `${z.name}${z.n > 1 ? ` ×${z.n}` : ""}${z.open ? ` · ${z.open} building slot(s) open` : ""}`;
        return (
          <span key={zone} className="zone" title={tip}>
            <GameIcon id={zones.get(zone)?.icon ?? ""} title={tip} fallback={z.name} />
            {z.n > 1 && <span className="times">{z.n}</span>}
          </span>
        );
      })}
      {empty > 0 && (
        <span
          className="zone empty"
          title={`${empty} zone slot(s) with no zone (none picked, or not unlocked yet)`}
        >
          □{empty > 1 ? empty : ""}
        </span>
      )}
    </span>
  );
}

export { int, one };

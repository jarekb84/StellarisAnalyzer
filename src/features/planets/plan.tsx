// The plan's editable cells and its advice: target role, notes, the roles a planet suits,
// and which zone to put in each district's specialization slots.
import { useEffect, useState } from "react";
import { GameIcon } from "@/app/icons";
import { db } from "@/db/schema";
import type { PlanetRow } from "./actions";
import type { ZoneAdvice } from "./advice";
import { RoleIcon } from "./cells";
import { ROLES, roleLabel } from "./roles";
import { savePlan } from "./store";
import { FAMILY_NAME, type PlanContext, type Suggestion } from "./suggest";

export function PlanSelect({ row, playthroughId }: { row: PlanetRow; playthroughId: string }) {
  const role = row.plan?.role ?? "";
  return (
    <span className="plan-pick">
      {role && <RoleIcon role={role} />}
      <select
        className="quiet"
        value={role}
        aria-label={`Plan for ${row.p.name}`}
        onChange={(e) => void savePlan(playthroughId, row.p.planetId, { role: e.target.value }, db)}
      >
        <option value="">No plan</option>
        {ROLES.filter((r) => r.plan).map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </select>
    </span>
  );
}

export function PlanNotes({ row, playthroughId }: { row: PlanetRow; playthroughId: string }) {
  const saved = row.plan?.notes ?? "";
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  return (
    <input
      className="plan-notes"
      value={text}
      placeholder="Notes…"
      aria-label={`Notes for ${row.p.name}`}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (text !== saved) void savePlan(playthroughId, row.p.planetId, { notes: text }, db);
      }}
    />
  );
}

/** The best few roles as icons; the strongest fits are brighter. Hover for the reasons. */
export function SuggestionIcons({ list }: { list: Suggestion[] }) {
  if (!list.length) return null;
  return (
    <span className="suits">
      {list.slice(0, 3).map((s) => (
        <span key={s.role} className={`suit fit-${s.fit}`}>
          <RoleIcon
            role={s.role}
            title={`${roleLabel(s.role)} (${s.fit} fit)\n• ${s.reasons.join("\n• ")}`}
          />
        </span>
      ))}
    </span>
  );
}

/**
 * Recommended zone per district family. Ones already in place are dimmed; ones to change
 * are outlined. Hover for the reason and what the slots hold now.
 */
export function ZoneAdviceCell({ list, ctx }: { list: ZoneAdvice[]; ctx: PlanContext }) {
  if (!list.length) return null;
  return (
    <span className="advice">
      {list.map((a) => {
        const tip = [
          `${FAMILY_NAME[a.family]} districts → ${a.name}${a.count > 1 ? ` ×${a.count}` : ""}`,
          a.reason,
          a.now.length ? `Now: ${a.now.join(", ")}` : "",
        ]
          .filter(Boolean)
          .join("\n");
        return (
          <span key={a.family} className={`zone ${a.done ? "done" : "todo"}`} title={tip}>
            <GameIcon id={ctx.zones.get(a.zone)?.icon ?? ""} title={tip} fallback={a.name} />
            {a.count > 1 && <span className="times">{a.count}</span>}
          </span>
        );
      })}
    </span>
  );
}

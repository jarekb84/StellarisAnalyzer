// The Land & resources tab: districts built of their cap, other districts, room to build,
// zones, strategic resources and deposit bonuses. Group rows add districts up against caps.
import { GameIcon } from "@/app/icons";
import type { ZoneInfo } from "@/gamedata/zones";
import type { PlanetRow } from "./actions";
import { DistrictCount, ZoneIcons } from "./cells";
import type { SharedColumns } from "./columns";
import { sumOf } from "./grouping";
import { DISTRICT_FAMILIES, type DistrictFamily } from "./metrics";
import type { Column } from "./PlanetTable";
import { FAMILY_NAME } from "./suggest";

/** Districts of a family across planets: built, and the cap of the planets that have one. */
function familyTotal(rows: PlanetRow[], f: DistrictFamily) {
  const capped = rows.filter((r) => r.m.families[f].cap !== null);
  return {
    built: sumOf(rows, (r) => r.m.families[f].built),
    cap: capped.length ? sumOf(capped, (r) => r.m.families[f].cap ?? 0) : null,
  };
}

export function landColumns(
  s: SharedColumns,
  names: Record<string, string>,
  zones: ReadonlyMap<string, ZoneInfo>,
): Column[] {
  return [
    s.planet,
    ...DISTRICT_FAMILIES.map(
      (f): Column => ({
        key: `d:${f}`,
        label: FAMILY_NAME[f][0]?.toUpperCase() + FAMILY_NAME[f].slice(1),
        icon: `district:district_${f}`,
        title: `${FAMILY_NAME[f]} districts built, and the cap the deposits set`,
        className: "n",
        render: (r) => <DistrictCount {...r.m.families[f]} />,
        sort: (r) => r.m.families[f].built,
        sum: (r) => r.m.families[f].built,
        total: (rows) => <DistrictCount {...familyTotal(rows, f)} />,
      }),
    ),
    {
      key: "otherDistricts",
      label: "Other districts",
      render: (r) =>
        r.m.otherDistricts.length ? (
          <span className="chips">
            {r.m.otherDistricts.map((d) => (
              <span key={d.type} className="dchip" title={d.name}>
                <GameIcon id={`district:${d.type}`} title={d.name} fallback={d.name} />
                <DistrictCount built={d.built} cap={d.cap} />
              </span>
            ))}
          </span>
        ) : null,
    },
    s.free,
    s.slots,
    {
      key: "zones",
      label: "Zones",
      title: "Specializations in place (□: an empty slot)",
      render: (r) => <ZoneIcons slots={r.p.zoneSlots ?? []} zones={zones} />,
    },
    ...s.sr,
    {
      key: "boosts",
      label: "Deposit bonuses",
      title: "Resources other deposits boost",
      render: (r) => {
        const keys = r.m.boosts.filter((b) => !r.m.srDeposits[b]);
        return keys.length ? (
          <span className="chips">
            {keys.map((k) => (
              <GameIcon key={k} id={`res:${k}`} title={names[k] ?? k} fallback={k} />
            ))}
          </span>
        ) : null;
      },
    },
  ];
}

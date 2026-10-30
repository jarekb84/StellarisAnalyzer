import type { ReactNode } from "react";
import {
  type CombatView,
  damageByWeapon,
  layerShares,
  missileDefense,
  profileWord,
  shotsByWeapon,
  totalShots,
} from "./analysis";
import { LAYER_LABEL, pct } from "./format";

const name = (view: CombatView, key: string) => view.weapons[key]?.name ?? key;

/** What our fire ran into: their defensive profile and how well our weapons matched it. */
export function offenseInsights(view: CombatView): ReactNode[] {
  const { shares, total } = layerShares(view.dmgOut);
  const out: ReactNode[] = [];
  const { shields: s, armor: a, hitpoints: h } = shares;
  if (a > 1.5 * s && a > 0.15) {
    out.push(
      <>
        <b>They lean on armor.</b> Their ships soaked about{" "}
        <b>{(a / Math.max(s, 1e-9)).toFixed(1)}×</b> more of our damage in armor than in shields.
        Anti-armor weapons (energy: lasers, plasma; explosive: torpedoes) pay off against this
        enemy; anti-shield kinetics are worth less.
      </>,
    );
  } else if (s > 1.5 * a && s > 0.15) {
    out.push(
      <>
        <b>They lean on shields.</b> Their ships soaked about{" "}
        <b>{(s / Math.max(a, 1e-9)).toFixed(1)}×</b> more of our damage in shields than in armor.
        Anti-shield weapons (kinetic: mass drivers, coilguns) pay off; energy weapons lose value
        until shields drop.
      </>,
    );
  } else if (total.total) {
    out.push(
      <>
        <b>Balanced defenses.</b> Their shields and armor absorbed similar amounts, so a mixed
        loadout fits.
      </>,
    );
  }
  if (h >= 0.3) {
    out.push(
      <>
        <b>{pct(h)}</b> of our damage reached their hull, so we were getting through.
      </>,
    );
  }

  const mainLayer = a > s ? "armor" : "shields";
  const shots = shotsByWeapon(view.shotsOut);
  const weapons = [...damageByWeapon(view.dmgOut)].sort((x, y) => y[1].total - x[1].total);
  for (const [key, d] of weapons) {
    if (d.total < 0.05 * total.total) continue;
    for (const layer of ["shields", "armor"] as const) {
      const eff = d.efficiency(layer);
      if (eff !== null && eff <= 0.75 && d.dealt[layer] >= 0.15 * d.total) {
        out.push(
          <>
            <b>{name(view, key)}</b> spent {pct(d.dealt[layer] / d.total)} of its output on{" "}
            {LAYER_LABEL[layer].toLowerCase()} at only <b className="bad">{pct(eff)}</b> efficiency.
          </>,
        );
      }
    }
    const effMain = d.efficiency(mainLayer);
    if (effMain && effMain >= 1.25) {
      out.push(
        <>
          <b>{name(view, key)}</b> is a good match for their main defense (
          <b className="good">{pct(effMain)}</b> vs {mainLayer}).
        </>,
      );
    }
    const st = shots.get(key);
    const hit = st?.ratio("hits");
    if (st && st.total >= 10 && hit !== null && hit !== undefined && hit < 0.6) {
      out.push(
        <>
          <b>{name(view, key)}</b> only hit {pct(hit)} of shots ({pct(st.ratio("evades"))} dodged by
          their ships), so their evasion is soaking this weapon.
        </>,
      );
    }
  }
  return out;
}

/** What they shot at us, which of our layers took it, and how our PD and evasion did. */
export function defenseInsights(view: CombatView): ReactNode[] {
  const { shares, total } = layerShares(view.dmgIn);
  const out: ReactNode[] = [];
  if (total.total) {
    out.push(
      <>
        Of everything they dealt, our shields absorbed <b>{pct(shares.shields)}</b>, armor{" "}
        <b>{pct(shares.armor)}</b>, and <b>{pct(shares.hitpoints)}</b> reached our hulls.
      </>,
    );
    const [key, d] =
      [...damageByWeapon(view.dmgIn)].sort((x, y) => y[1].total - x[1].total)[0] ?? [];
    if (key && d) {
      const role = profileWord(d);
      out.push(
        <>
          Their main weapon was <b>{name(view, key)}</b> ({pct(d.total / total.total)} of their
          damage)
          {role === "anti-shield" && (
            <>
              , which is anti-shield ({pct(d.efficiency("shields"))} vs our shields). Shields are
              the layer they are built to strip, so shifting some defense slots to <b>armor</b>{" "}
              blunts them
            </>
          )}
          {role === "anti-armor" && (
            <>
              , which is anti-armor ({pct(d.efficiency("armor"))} vs our armor). Shifting some
              defense slots to <b>shields</b> blunts them
            </>
          )}
          .
        </>,
      );
    }
  }

  const md = missileDefense(view, true);
  if (md.killed || md.resolved) {
    const launched = md.killed + md.resolved;
    let missileDmg = 0;
    for (const [k, d] of damageByWeapon(view.dmgIn))
      if (view.weapons[k]?.kind === "missile") missileDmg += d.total;
    const share = missileDmg / (total.total || 1);
    out.push(
      <>
        <b>Point defense:</b> about {launched.toLocaleString()} enemy missiles/torpedoes were fired
        at us. We shot down <b>{md.killed.toLocaleString()}</b> ({pct(md.killed / launched)}),{" "}
        {md.hits.toLocaleString()} hit, the rest missed or were dodged. Missiles were {pct(share)}{" "}
        of their damage.
      </>,
    );
    if (md.killed / launched < 0.5 && share > 0.2) {
      out.push(
        <>
          Missiles are a big part of their damage and most get through, so <b>more point defense</b>{" "}
          would pay off.
        </>,
      );
    } else if (md.killed / launched >= 0.7 && share < 0.1) {
      out.push(
        <>PD is handling their missiles well. If you need slots, PD is not the bottleneck here.</>,
      );
    }
  }

  const evade = totalShots(view.shotsIn);
  if (evade.total) {
    out.push(
      <>
        Our ships dodged <b>{pct(evade.ratio("evades"))}</b> of enemy shots;{" "}
        {pct(evade.ratio("misses"))} missed outright.
      </>,
    );
  }
  return out;
}

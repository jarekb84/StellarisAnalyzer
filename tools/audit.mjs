// Dependency check (docs/security.md): every npm package in package-lock.json looked up in the
// OSV vulnerability database (osv.dev, which carries the GitHub advisories), and the direct
// dependencies' newer releases. Sends only package names and versions; downloads no code.
// Read-only.
//
// The update policy it applies: a release must be at least 30 days old ("baked") before we move
// to it, unless it fixes a known vulnerability rated critical or high that reaches the app, where
// the oldest release with the fix is taken whatever its age.
//   node tools/audit.mjs [--bake 30]
import { readFileSync } from "node:fs";

const argv = process.argv.slice(2);
const bakeDays = Number(argv[argv.indexOf("--bake") + 1]) || 30;
const DAY = 86400e3;
const now = Date.now();

/** Installed npm packages: [{ name, version }]. */
function npmLock() {
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  const out = [];
  for (const [path, p] of Object.entries(lock.packages ?? {})) {
    if (!path || p.link || !p.version) continue;
    out.push({
      name: p.name ?? path.slice(path.lastIndexOf("node_modules/") + 13),
      version: p.version,
    });
  }
  return out;
}

async function json(url, init) {
  const r = await fetch(url, {
    ...init,
    headers: { "User-Agent": "dependency-audit", ...(init?.headers ?? {}) },
  });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

/** OSV advisories for each package: Map<"name@version", [id]>. */
async function osv(pkgs) {
  const hits = new Map();
  for (let i = 0; i < pkgs.length; i += 500) {
    const chunk = pkgs.slice(i, i + 500);
    const body = {
      queries: chunk.map((p) => ({
        package: { name: p.name, ecosystem: "npm" },
        version: p.version,
      })),
    };
    const r = await json("https://api.osv.dev/v1/querybatch", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    });
    r.results.forEach((res, j) => {
      if (res.vulns?.length)
        hits.set(
          `${chunk[j].name}@${chunk[j].version}`,
          res.vulns.map((v) => v.id),
        );
    });
  }
  return hits;
}

function severity(v) {
  const s = v.database_specific?.severity ?? v.affected?.[0]?.database_specific?.severity;
  if (s) return String(s).toLowerCase();
  return v.severity?.some((x) => x.type?.startsWith("CVSS")) ? "rated (CVSS)" : "unrated";
}

/** Releases of a package, newest first: [{ version, at }]. */
async function releases(name) {
  const r = await json(`https://registry.npmjs.org/${name}`);
  return Object.keys(r.versions)
    .filter((v) => !v.includes("-") && r.time[v])
    .map((v) => ({ version: v, at: Date.parse(r.time[v]) }))
    .sort((a, b) => b.at - a.at);
}

const cmp = (a, b) => {
  const [x, y] = [a.split(".").map(Number), b.split(".").map(Number)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};
const days = (at) => Math.round((now - at) / DAY);

const npm = npmLock();
console.log(`Checking ${npm.length} npm packages against OSV…\n`);
const hits = await osv(npm);

let urgent = 0;
if (hits.size === 0) console.log("Known vulnerabilities: none.\n");
else {
  console.log("Known vulnerabilities:");
  for (const [pkg, ids] of hits) {
    for (const id of ids) {
      const v = await json(`https://api.osv.dev/v1/vulns/${id}`);
      const sev = severity(v);
      if (/critical|high/.test(sev)) urgent++;
      const fixed = (v.affected ?? []).flatMap((a) =>
        (a.ranges ?? []).flatMap((r) => r.events.filter((e) => e.fixed).map((e) => e.fixed)),
      );
      const alias = (v.aliases ?? []).filter((a) => a.startsWith("CVE")).join(", ");
      console.log(`  ${pkg}  ${id}${alias ? ` (${alias})` : ""}  [${sev}]  ${v.summary ?? ""}`);
      // The nearest fix above ours, and how long it has been out.
      const at = pkg.lastIndexOf("@");
      const [name, version] = [pkg.slice(0, at), pkg.slice(at + 1)];
      const next = fixed.filter((f) => !f.includes("-") && cmp(f, version) > 0).sort(cmp)[0];
      const out = next && (await releases(name)).find((r) => r.version === next);
      const age = out ? ` (${days(out.at)} days old)` : "";
      console.log(
        `    fixed in: ${fixed.length ? fixed.join(", ") : "no fix yet"}${next ? `; nearest ${next}${age}` : ""}`,
      );
    }
  }
  console.log("");
}

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const direct = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
  .map((name) => ({ name, version: npm.find((p) => p.name === name)?.version }))
  .filter((d) => d.version);

console.log(
  `Direct dependencies with a release at least ${bakeDays} days old that's newer than ours:`,
);
let n = 0;
for (const d of direct) {
  const newer = (await releases(d.name)).filter((r) => cmp(r.version, d.version) > 0);
  const baked = newer
    .filter((r) => now - r.at >= bakeDays * DAY)
    .sort((a, b) => cmp(b.version, a.version))[0];
  const fresh = newer.filter((r) => now - r.at < bakeDays * DAY).length;
  if (!baked && !fresh) continue;
  n++;
  const major = baked && baked.version.split(".")[0] !== d.version.split(".")[0];
  const what = baked
    ? `${baked.version} (${days(baked.at)} days old${major ? ", a new major version" : ""})`
    : "nothing baked yet";
  console.log(`  ${d.name} ${d.version} → ${what}${fresh ? `; ${fresh} newer still baking` : ""}`);
}
if (n === 0) console.log("  none");
console.log(
  `\n${hits.size === 0 ? "No known vulnerabilities" : `${hits.size} package(s) with advisories, ${urgent} rated critical or high`}. Record the result in docs/maintenance.md.`,
);
process.exit(urgent > 0 ? 1 : 0);

// Where change concentrates (docs/hotspots.md): source files ranked by how often recent commits
// touched them times their size, tests excluded. Read-only; run it when reviewing the watchlist.
//   node tools/hotspots.mjs [--last 60] [--top 15]
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? Number(process.argv[i + 1]) : dflt;
};
const last = arg("--last", 60);
const top = arg("--top", 15);

const log = execSync(`git log -${last} --format= --name-only -- src e2e tools`, {
  encoding: "utf8",
});
const churn = new Map();
for (const f of log.split("\n")) {
  if (!/\.(ts|tsx|css|mjs)$/.test(f) || /\.test\.ts$/.test(f)) continue;
  churn.set(f, (churn.get(f) ?? 0) + 1);
}

const rows = [];
for (const [file, n] of churn) {
  if (!existsSync(file)) continue;
  const lines = readFileSync(file, "utf8").split("\n").length;
  rows.push({ file, n, lines, score: n * lines });
}
rows.sort((a, b) => b.score - a.score);
console.log(`Hotspots over the last ${last} commits (commits touching the file × lines):\n`);
console.log("commits  lines  file");
for (const r of rows.slice(0, top))
  console.log(`${String(r.n).padStart(7)}  ${String(r.lines).padStart(5)}  ${r.file}`);

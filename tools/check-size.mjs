// Fails when a source or CSS file passes 600 lines, and lists files past 400 (time to split
// by responsibility). Tests don't count. See AGENTS.md, "Keeping it easy to change".
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const SOFT = 400;
const HARD = 600;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(ts|tsx|css)$/.test(name) && !/\.test\.tsx?$/.test(name)) yield path;
  }
}

let failed = false;
for (const path of files("src")) {
  const lines = readFileSync(path, "utf8").split("\n").length;
  if (lines > HARD) {
    console.error(`${path}: ${lines} lines (limit ${HARD}). Split it by responsibility.`);
    failed = true;
  } else if (lines > SOFT) {
    console.warn(`${path}: ${lines} lines (aim for under ${SOFT}).`);
  }
}
process.exit(failed ? 1 : 0);

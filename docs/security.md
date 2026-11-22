# Security

Stellaris Analyzer is a static site. The bar is "a save never leaves the browser, and nothing the
app loads can do more than show it". This page says how, the dependency policy, and the checklist
for the recurring review ([maintenance.md](maintenance.md) logs when it last ran).

## What protects the player's data

| Layer          | How                                                                                                                                                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Network        | The app makes no requests of its own: no `fetch`, no analytics, no fonts or scripts from other hosts. Saves and game files are read from disk through the browser's file pickers and folder handles.                                    |
| Hosting        | Static files only (Cloudflare `wrangler.jsonc`, and the GitHub Pages workflow). No server code, no secrets, no tokens.                                                                                                                  |
| Storage        | IndexedDB and localStorage, per origin, in the player's browser. Backups (Setup) are files the player downloads.                                                                                                                        |
| Untrusted data | A save can come from someone else. It's parsed by our own reader (`src/parse/pdx.ts`) into plain records, in a worker. Text from it (names, localisation) is only ever rendered by React, which escapes it. Saves are never written to. |
| UI             | No `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `new Function`. Links built from save data are hash routes with `encodeURIComponent`.                                                                                              |

Not done yet: a Content-Security-Policy. The smoke test runs the dev server, whose inline
module preamble a strict policy would block, so a policy shipped in `public/_headers` would go out
untested. Revisit when the smoke test can run against a production build.

## Dependencies

- `node tools/audit.mjs` checks every locked npm package against the OSV database (the GitHub
  advisories), and lists newer releases of the direct dependencies. It sends package names and
  versions only.
- **Let releases bake.** Move to a release once it's at least 30 days old. The exception is a fix
  for a vulnerability rated critical or high that reaches the app: take the oldest release with the
  fix, whatever its age.
- Most dependencies are build tools that never ship (Vite, Vitest, Biome, Playwright, knip). An
  advisory in one of those matters only if it can reach this machine through the dev server.
- An advisory that can't reach the app is noted, not chased. [maintenance.md](maintenance.md) keeps
  each one with the date to look again.

## Code review checklist

Run it with the dependency check, when the last review is over a week old
([maintenance.md](maintenance.md)), over what changed since (`git log --stat <last date>..`).

1. **New network use.** Any `fetch`, `XMLHttpRequest`, `WebSocket`, remote `<script>`, font or
   image. There should be none.
2. **HTML from strings.** Any `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or a URL or `href`
   built from save or game-file text without encoding.
3. **Untrusted files.** A new extractor or game-data reader copes with a missing or malformed
   section (it skips it and says so) and doesn't grow without bound on a crafted file.
4. **Writing files.** Nothing writes to the saves or game folders; folder handles are asked for
   read access only.
5. **Secrets.** The app holds none. Anything that would add one needs a design note first.

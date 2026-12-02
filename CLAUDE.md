# Zest Content Creator

This repository is a workspace for building Zest content (Zestables) with Claude Code: interactive HTML/JS/CSS activities that run inside Canvas through the Zest LTI tool, with grading, SpeedGrader review and saved student work.

## Quick Start

- `/zest-new` creates a new activity: design and verification plan first, then code
- `/zest-update` changes one that may already be in use, keeping students' work
- `/zest-verify` runs it in a browser (Playwright) against stand-ins for the Zest wrapper
- `/zest-build` validates it, compares it with the previous version and writes `dist/<name>.zest`

Both commands and the supporting skills load automatically from `.claude/` when this repository is opened in Claude Code. The same files under `commands/`, `skills/` and `agents/` are the plugin layout; `node scripts/sync-claude.js` keeps the two in step (edit the plugin layout, then run it).

## Layout

```
zest.config.json       workspace settings: bridgeUrl, contentDir, outDir
content/<slug>/        one directory per activity (index.html, zest.json, review.html, answer-key.json ...)
  DESIGN.md            design and acceptance (not packaged)
  verify/              plan.json, path scripts, fixtures/<version>/ (not packaged)
examples/              verified example zests (examples/README.md)
templates/             DESIGN.md and scaffold/, the starting point of every zest
harness/               stand-ins for the Zest wrapper pages and the vendored bridge
dist/<slug>.zest       built packages; dist/verify/<slug>/ verify reports (ignored by git)
scripts/zest-build.js  validator, release comparison and packager, no dependencies
scripts/zest-verify.js browser verification (Playwright, the only dependency)
scripts/zest-serve.js  static server for trying a zest in the harness by hand
scripts/sync-bridge.js refresh/check harness/zest-bridge.js from a zest-server checkout
commands/, skills/, agents/   plugin sources; mirrored into .claude/
```

## Conventions

- Every activity has `index.html` at the top level of its directory and a `zest.json` manifest with `zestSpec`, `name`, `version` and `grading`.
- Graded content also has `review.html` for SpeedGrader. Auto-graded content keeps its answers in `answer-key.json`, declared as `answerKey` in `zest.json`, never in `index.html`.
- All CSS and JS is inline. The only external script is the bridge, included with the `bridgeUrl` from `zest.config.json` (default `/public/zest-bridge.js`, which works on any Zest server).
- ES5 syntax in content (`var`, `function`, string concatenation) so it runs on every browser a school might have. Tooling scripts are Node 18+ CommonJS.
- Wrap code in an IIFE and initialise in `Zest.onReady()`.

## Canvas constraints

- **Never use `confirm()`, `alert()` or `prompt()`.** Canvas blocks them inside the iframe without any error. Use the two-click confirmation pattern and in-page messages (content-patterns skill).
- Canvas prevents assignment iframes from resizing; content scrolls inside the frame. Design for a fixed height.
- Scores are computed in the browser and trusted by the server. For high-stakes work use teacher grading.

## Grading modes

- **Auto-graded**: `Zest.submitScore(score, options)` puts the score in the gradebook immediately. Check `result.agsStatus`: `'failed'` means the server saved the work but Canvas did not receive the grade, and the student should be told.
- **Teacher-graded**: `Zest.submitWork(options)` sends the work; the teacher grades in SpeedGrader using `review.html`.
- **None**: no submission calls.

## State persistence

For anything that takes more than a few minutes: `Zest.saveState(data)` on every change, `Zest.loadState()` in `onReady`, `Zest.clearState()` behind a two-click "Start over", and `Zest.onSyncStatus()` to show a saved/unsaved indicator.

## Manifest features

- `parameters`: teacher-configurable values (`type` text, number, boolean, select) read with `Zest.getParameter(key, default)`. The reference picker does not yet show a form for them, so defaults must be sensible.
- `sandbox`: iframe permissions the content needs; `allowScripts` and `allowSameOrigin` are the norm, `allowTopNavigation` needs a reason.
- `editorFile` and `assessmentFile`: a teacher config editor and its default config (editor skill).
- `allowedDomains`: external hosts the content loads from, for servers that enforce a domain allowlist.

## Workflow: design and verify first

0. **New or update.** Look for a zest with the same or a similar `name` in `content/` and `examples/`, and ask whether it is already used in Canvas. An update goes through `/zest-update`; never rename to avoid compatibility work (a new name makes a separate item and existing placements keep the old one).
1. Interview: topic, standards, grading, saving, settings, devices.
2. Write `DESIGN.md` (from `templates/DESIGN.md`) and `verify/plan.json` with its path scripts together, before code.
3. Scaffold from `templates/scaffold/`: preview mode, versioned saving, checklist, history, full screen, two-click submit and a review page with a sample are already there.
4. Run `/zest-verify`; build feature by feature, verifying after each and looking at every screenshot.
5. `zest:visual-reviewer` and `zest:security-reviewer` agents.
6. `--capture-fixtures`, commit them, then `/zest-build` (packaging is gated on verify passing).
7. Upload (an update uses the picker's replace flow), then the human `CANVAS-CHECKLIST.md`.

## Testing

- `npm install` once (Playwright; it uses an installed Chromium when the bundled one is missing). `node scripts/zest-verify.js <dir>` checks preview, the wrapper's messages, the plan's paths with real input at Chromebook sizes, saving and restoring, submissions and retry, single faults, the review page (sample, real, crafted injection), full screen, the editor, and every compatibility fixture. Report and screenshots in `dist/verify/<slug>/`.
- Headless Chromium cannot prove keys Chrome keeps for itself, the real Canvas launch, gradebook and SpeedGrader: those are on the generated `CANVAS-CHECKLIST.md`.
- `--server` runs it through a real zest-server's routes (`ZEST_SERVER_DIR` and PostgreSQL; see `/zest-verify`).
- CI (`.github/workflows/verify.yml`) runs sync checks, `zest-build --check` and `zest-verify` for every zest on every push.

## Updates

Replacing a package's files keeps the item's id, placements' settings, submissions and students' saved state. So saved state and artifacts carry a format version, `loadState` migrates and never discards, `review.html` renders every old shape (raw fallback), parameter and config keys are only added, grading changes apply to new submissions only. `zest-build` compares each version with the previous one (name, version bump, parameters, grading, answer key, files, permissions); `zest-verify` loads every fixture in `verify/fixtures/<version>/` into the new version.

The package format and the Bridge API are defined by the [Zest specification](https://github.com/virtualarkansas/zest-spec); the server is [zest-server](https://github.com/virtualarkansas/zest-server).

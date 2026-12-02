---
description: Verify a zest in a real browser before packaging - preview, the Zest wrapper's messages, completing the task with real input, saving and restoring, submissions, review page, injection, full screen, upgrades from earlier versions - then look at every screenshot and fix what is wrong.
---

# /zest-verify — Check a Zest in a Browser

## Run it

```bash
npm install                                      # once: Playwright (uses an installed Chromium if there is one)
node scripts/zest-verify.js content/<slug>
node scripts/zest-verify.js content/<slug> --only paths,faults        # while iterating
node scripts/zest-verify.js content/<slug> --capture-fixtures         # after it passes, before release
```

It needs `verify/plan.json` (format in the `zest:verification` skill); without one only the standard checks run. Output goes to `dist/verify/<slug>/`: `report.md`, `report.json`, the screenshots, `submission.json` (the path's submission) and `CANVAS-CHECKLIST.md`. Exit code 0 means every check passed (warnings allowed).

If Playwright or Chromium is missing, it says so and exits 2. Say plainly that nothing was verified; do not describe the zest as tested.

## What it checks

- **build**: `zest-build --check` (errors stop the run).
- **preview**: opened directly at each viewport (default Chromebook 1366x768 and 1024x680): the preview banner, no console errors, no requests outside the package, no `alert/confirm/prompt`, no sideways scrolling.
- **live**: in `harness/embed.html`, which sends and answers the wrapper's messages as zest-server does: no banner, each parameter set loads, a context that arrives late switches preview to live.
- **paths**: each plan path with real key presses and clicks, at each viewport. The first run checks that the work is saved to the server and comes back after a reload with localStorage cleared; the run at the second viewport fails the first submission to check the retry. Submission shape (score/maxScore or none), artifacts, size, and the expected score and checklist.
- **faults**: single-fault paths; only the expected checklist items fail.
- **review**: `review.html` opened directly (the built-in sample), with the path's real submission, and with a crafted submission that puts markup in every string (nothing may be injected).
- **fullscreen**: with the permission, the in-app button and the wrapper's button fill the screen, and nothing clickable sits in the bottom 48 px (the wrapper's Fullscreen strip covers it); without it, a note and no errors.
- **editor**: `harness/editor.html` and `plan.editor.script`.
- **upgrade**: every fixture in `verify/fixtures/<version>/` against this version: old saved states load and `plan.upgrade.script` finishes them, old submissions render in this `review.html`, old editor configs open and apply. Versions in `upgrade.versionsInUse` without fixtures fail.
- **server** (`--server` only): see below.

## Read the report, then look at every screenshot

Open `report.md`: failures first, then warnings. Then look at **every** screenshot it lists (use the Read tool on each PNG), not just the ones near a failure. Check:

- text clipped, cut off or overlapping; controls hidden under others or under the bottom 48 px strip;
- empty states that look broken (blank panels, "undefined", "NaN", "[object Object]");
- contrast and size: readable on a Chromebook at arm's length;
- the preview banner on preview pages and only there; the sample banner on the review sample only;
- it fits 1366x768 and 1024x680 without the page scrolling sideways; the important part is visible without scrolling;
- the review page shows the student's real work, the checklist and the score, not a placeholder;
- upgrade screenshots: the old work is really there.

Fix, run again, look again. `--update-screenshots` keeps this run's screenshots as the reviewed baseline in `verify/screenshots/`; later reports then say how much each one changed, so you know which to look at closely.

For a second opinion, run the `zest:visual-reviewer` agent on the screenshots, `DESIGN.md` and `report.md`.

## What a headless run cannot prove

Put these on the human checklist (`CANVAS-CHECKLIST.md` lists them for the zest):

- Keys Chrome keeps for itself in a real window (Ctrl+T/W/N/Tab, Ctrl+PageUp/PageDown, Ctrl+1-9 on some systems) reach the page in headless Chromium. List the zest's shortcuts in `plan.chromeKeys` so the checklist asks for them; on Chromebooks the F keys are Search + top-row key.
- The real Canvas launch and its iframe (which must also allow fullscreen), the picker's settings form, the gradebook and SpeedGrader.
- Chromebook speed, touch screens, slow networks, screen readers.

## --server: the real zest-server routes

`--server` runs the package through a zest-server checkout's own regression harness (`tests/regression/harness.js`: the real upload, embed, state, grades, review and replace-files routes without ltijs; Canvas's gradebook is a recorder). It uploads the previous version from git (else this one), plays the first live path as a student, checks the stored submission, the gradebook post and the saved state in the database, replaces the files with this version, relaunches on a fresh browser to check the work comes back from the database, and opens the old submission in the new review page.

It needs:

- `ZEST_SERVER_DIR`: a zest-server checkout (1.4 or later) with `npm ci` done (Node as that checkout requires; 1.6.0 declares Node 24 but its routes ran on Node 22 here).
- PostgreSQL where it may create a throwaway database: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`.

Without them the `server` group fails and says what is missing; it never passes without running. It still is not Canvas: no LTI launch, no real gradebook, no SpeedGrader frame.

## Fix and rerun

A failing check is a bug in the zest, the plan or (rarely) the harness. Say which and why before changing anything; do not weaken a check to make it pass. Run the whole thing once more before `/zest-build`.

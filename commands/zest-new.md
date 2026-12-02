---
description: Create new interactive content for Canvas with Zest. Settles new-or-update first, writes the design and the verification plan together, scaffolds from a template that is testable from the first minute, then builds feature by feature with zest-verify after each step.
---

# /zest-new — Create New Interactive Content

You are helping a teacher create interactive content for Canvas using Zest. Verification is part of the design, not an afterthought: the design and the test plan are written together, before code, and nothing is packaged until it passes.

## Before you start

Load the skills you will need: `zest:bridge-api`, `zest:content-patterns`, `zest:verification`; for graded content `zest:review-viewer`; for a settings editor `zest:editor`. Read `zest.config.json` once (bridge URL, content and output folders).

## The order

0. New or update
1. Interview
2. `DESIGN.md` and `verify/plan.json` (with the path scripts), together
3. Scaffold from `templates/scaffold/`
4. First `/zest-verify` (the planned paths fail until built; the standard checks should pass)
5. Build feature by feature, verifying and looking at screenshots after each
6. Reviews: `zest:visual-reviewer` and `zest:security-reviewer`
7. Capture fixtures, then `/zest-build`
8. The human Canvas checklist

### 0. New or update

Always settle this first.

- Look in `content/` and `examples/` for a `zest.json` whose `name` is the same as or close to what the teacher describes.
- Ask whether something like it is already in use in Canvas with student work. If it is, ask for the `.zest` that is uploaded now (or which commit it came from).
- If it is an update, stop here and use `/zest-update`. Students' saved work, submissions and settings stay attached to the item when its files are replaced, so an update has its own rules.
- Never pick a different `name` to get around compatibility. The picker finds the copies to update by name; a new name uploads a separate item and every existing placement keeps the old one.

### 1. Interview

One or two questions at a time, in plain language:

- **Topic, course and grade**, and the standards it should show evidence of (get the exact wording and source; check it at the source).
- **Activity type** (quiz, lab, simulation, writing, drawing, game) and how long it should take.
- **Grading**: auto-graded (score straight to the gradebook: quizzes, checkable tasks), teacher-graded (SpeedGrader: open work), or none.
- **Saving progress**: yes for anything over a few minutes.
- **Teacher settings** (parameters): difficulty, time limit, which items, hints on or off. Defaults must work, because a placement often sends none.
- **Settings editor** (`editor.html` + `assessment.json`) when a teacher needs to change content (passages, question sets) rather than flip a setting.
- **Devices**: default Chromebook 1366x768 and 1024x680, touch, full screen.

### 2. Design and verification plan

Create `content/<slug>/` (short lowercase slug, one folder per activity) and write, together:

- `DESIGN.md` from `templates/DESIGN.md`: purpose and standards, devices, the student task, settings, the grading checklist (rows of check, standard, points, hint), the review page, state, accessibility, **Update and compatibility** ("version 1.0.0" for a new zest), the verification plan, open questions.
- `verify/plan.json` and `verify/paths/*.js`: a path that completes the task with real key presses and clicks to full marks, a single-fault path per important check (one mistake, only that check fails), parameter sets, screenshots to take, review checks, full screen, the upgrade script. See the `zest:verification` skill for the format.

Show the teacher the checklist and the task before writing code; change the design, not the code, when they disagree.

### 3. Scaffold

Copy `templates/scaffold/` into `content/<slug>/` (it holds `index.html`, `review.html`, `zest.json` and `verify/` with `plan.json` and the `complete.js`, `review.js` and `upgrade.js` paths). It already has preview mode, saving with a versioned state, a live checklist tied to standards, an edit history with outside-paste tracking, the Full screen button, two-click submit with retry, `agsStatus` messages, and a review page with a sample submission, a replay and a fallback for unknown submission shapes. Rename `new-activity` (the preview key and artifact `format`), set `name` and `description` in `zest.json`, then replace the sample task and its `CHECKS` with the real ones. Keep the plumbing.

### 4. First verify

Run `/zest-verify`. The standard checks (preview, harness, review sample, injection, full screen) should pass on the scaffold; the planned paths fail until the features exist. That is the to-do list.

### 5. Build, feature by feature

After each feature: run `node scripts/zest-verify.js content/<slug>` (use `--only paths,faults` while iterating), read `report.md`, and **look at every new or changed screenshot** with the rubric in `/zest-verify`. Fix and run again. Do not move on with a failing check you have not explained.

Content rules (the checker and verify enforce most):

1. Everything inline; the only external script is the bridge with the `bridgeUrl` from `zest.config.json` (default `<script src="/public/zest-bridge.js"></script>`).
2. Never `alert()`, `confirm()` or `prompt()`: Canvas blocks them. Two-click confirmation and in-page messages.
3. ES5 (`var`, `function`, string concatenation) in an IIFE, started from `Zest.onReady()` (and the preview timer).
4. A layout that fills its frame; nothing clickable in the bottom 48 px when full screen is on (the wrapper's Fullscreen strip covers it).
5. Save on every change (debounced) with a format version; restore in `onReady`; show the sync status.
6. Submissions: check `result.success` and `agsStatus`, offer Retry on failure, never lock the student out unless `Zest.getAttempts().canRetry === false`.
7. Record in the artifacts what `review.html` needs: what the student was given, what they did, the checklist results, a format and version.
8. Answer keys in `answer-key.json` (declared in `zest.json`), read only by `review.html` through `Zest.getAnswerKey()`.
9. Canvas-friendly look: system fonts, cards, blue `#0770A2` for auto-graded, green `#2e7d32` for teacher-graded.

### 6. Reviews

- `zest:visual-reviewer` agent: fresh eyes on the screenshots, `DESIGN.md` and `report.md`. Fix what it finds and verify again.
- `zest:security-reviewer` agent: network calls, data exposure, injection.

### 7. Fixtures and package

When verify passes: `node scripts/zest-verify.js content/<slug> --capture-fixtures` saves this version's saved states, submission and editor config under `verify/fixtures/<version>/` so the next update is checked against them. Commit them. Then `/zest-build`, which refuses to package unverified work unless the teacher says so.

### 8. Canvas

`/zest-verify` writes `CANVAS-CHECKLIST.md` next to its report: upload steps, picker settings, a student run on a real Chromebook, the Chrome-reserved keys, SpeedGrader, a second attempt. Give it to the teacher; headless tests cannot prove those things.

## Tips

- Progressive difficulty, immediate feedback, clear instructions, hints that say what to do next.
- Show how the score is computed, next to the checklist.
- Keep a long session's saved state and submission well under 1 MB (coalesce typing into one history entry per pause).

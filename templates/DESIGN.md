# DESIGN: <activity name>

Written with `verify/plan.json` before any code (`/zest-new`, `/zest-update`). Keep it short; fill every heading or write "none". Copy to `content/<slug>/DESIGN.md`. It is never packaged.

## New or update

- [ ] New zest: no zest in `content/` or `examples/` has this or a similar `name`, and nothing like it is in use in Canvas.
- [ ] Update of `<slug>` (`zest.json` name "<exact name>"), version in use: <x.y.z>. Fill in **Update and compatibility** below.

## Purpose and standards

What students should be able to do afterwards, in one or two sentences. Each standard quoted word for word with its source (document, year, number), checked at the source:

- <code>: "<exact text>" (<source>)

## Audience and devices

Grade/course. Devices: Chromebook 1366x768 and 1024x680 by default (list others), touch and keyboard, full screen (`"permissions": ["fullscreen"]`). Reading level, accommodations.

## Student task

Step by step, what the student sees and does. What "done" looks like. About how long it takes.

## Teacher settings

| Key | Type | Default | What it changes |
|---|---|---|---|
| | | | |

Assessment config / editor (if any): the keys and what they mean.

## Grading

Mode: auto / teacher / none. Score = earned / total checklist points, scaled to `maxScore` if set.

| id | Check | Standard | Points | Hint when it fails |
|---|---|---|---|---|
| | | | | |

Leniency: what counts as right (spelling, order, tolerance).

## Review page (SpeedGrader)

What the teacher sees: the final work, the checklist with standards, the replay, stats, outside pastes. The sample submission shown in preview.

## State

What is saved (`saveState`), when (debounce), and the format version (`v`). What happens on reload, on Start over, after submitting, and when a new attempt starts.

## Accessibility

Keyboard path for everything, labels, contrast, text size, no time pressure unless intended. Keys Chrome keeps for itself are not required.

## Update and compatibility

Required for every update; for a new zest write "version 1.0.0; nothing to stay compatible with yet".

- What changes and why:
- Versions in use (and where their fixtures come from: `verify/fixtures/<version>/`, git, a `.zest`):
- Version bump: patch (fix) / minor (added, data compatible) / major (needs a migration, which still migrates).
- Saved state: old `v` -> new `v`, the migration step, what a student mid-attempt sees. Never silent loss: if it cannot be migrated, keep it under `preservedOldState` and tell the student.
- Submissions (artifacts): which old shapes `review.html` must still render; the fallback for unknown shapes. Old submissions keep their scores; review never re-grades them.
- Parameters and config keys: only added, with defaults; none removed or retyped; select options kept.
- Grading: changes apply to new submissions only; maxScore or grading-mode changes flagged here.
- Answer key: changed? (On replace the server uses the new package's key; none if it has none.)
- The `name` stays exactly the same.

## Verification plan

Summary of `verify/plan.json`: the paths that finish the task (and their expected scores), the single-fault paths (one mistake, one failing check), parameter sets, screenshots to look at, review checks, full screen, the upgrade script and fixtures. What headless cannot prove and goes on the Canvas checklist.

## Open questions

- 

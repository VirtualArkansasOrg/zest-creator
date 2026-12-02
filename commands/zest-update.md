---
description: Update a zest that may already be in use in Canvas. Keeps students' saved work, old submissions and teacher settings working in the new version: compatibility design, fixtures from the version in use, upgrade checks in zest-verify, the release comparison in zest-build, and the picker's replace flow.
---

# /zest-update — Update a Zest That Students May Have Used

## What an update does on the server

The teacher uploads the new `.zest` in the picker, which finds the installed copies by `zest.json` `name` and offers to replace them (POST /api/content/matches, then PUT /api/content/:id/files or POST /api/content/replace-copies). Replacing changes **only the files**. The item keeps its id, so every Canvas link, every placement's settings (parameters, editor config), every submission and every student's saved state stay. The server counts `contentVersion` up, records it on new submissions and keeps the previous package under `_archive/`. The answer key comes from the new package (none if it has none). The content itself cannot see `contentVersion`: it must version its own data.

So the new version will:
- load states saved by the old `index.html`, including students halfway through;
- show, in the new `review.html`, submissions made with the old one;
- receive the parameter values and editor configs teachers saved for the old one.

## Steps

### 1. Identify what is in use

- Which folder (`content/<slug>`), which `name`, and which version is uploaded now. Ask for the current `.zest` if the teacher has it; otherwise find the commit (`git log -- content/<slug>/zest.json`).
- Never change `name`. A different name uploads a separate item and the existing placements keep the old one; say this plainly if anyone suggests it.

### 2. Fixtures from the version in use

Check `content/<slug>/verify/fixtures/` for that version. If it is missing (the zest predates fixtures), capture them by running the old version with the current plan's paths:

```bash
node scripts/zest-verify.js content/<slug> --capture-fixtures --from <git ref | old.zest | folder>
```

They land in `verify/fixtures/<old version>/`: a half-done and a finished saved state, the submission, the editor config. Commit them. List the version under `upgrade.versionsInUse` in `verify/plan.json`, so a missing fixture fails verify.

### 3. Design the update

Add an **Update and compatibility** section to `DESIGN.md` (`templates/DESIGN.md`):

- what changes and why; versions in use;
- **saved state**: the old and new format version and the migration step; a student mid-attempt lands with their work, or gets a clear message and their old work is kept (`preservedOldState`), never silent loss;
- **submissions**: every old artifact shape still renders in `review.html`, with a raw fallback for shapes it does not know; old submissions are never re-graded in review;
- **parameters and editor config keys**: only add, with defaults; never remove or retype; keep select options;
- **grading**: changes apply to new submissions only; flag maxScore and grading-mode changes;
- **answer key**: added, removed or changed;
- **version**: patch for a fix, minor for an added feature that keeps data compatible, major only when the saved data needs a migration (and it still migrates).

Patterns: `zest:content-patterns`, "Versioned state and artifacts".

### 4. Build and verify

Change the code, bump `version`, and run:

```bash
node scripts/zest-verify.js content/<slug>
```

The `upgrade` group loads every fixture into the new version: the old saved states must load without errors and `plan.upgrade.script` must confirm the work is still there and can be finished and submitted; old submissions must render in the new `review.html` (screenshots `upgrade-<version>-*.png`, look at them); old editor configs must still open in the editor and reach a student launch. With `--server` (see `/zest-verify`) the same happens through the real server's upload and replace-files routes.

### 5. Release comparison

```bash
node scripts/zest-build.js content/<slug> --check            # compares with the previous version in git
node scripts/zest-build.js content/<slug> --check --baseline old.zest
```

Errors: the name changed; the version was not bumped. Warnings: a parameter removed or retyped, a select option removed, the grading mode changed, the answer key added, removed or changed, an entry file renamed, keys removed from the default assessment config, permissions changed. Explain each one to the teacher in plain words, and fix or justify it in `DESIGN.md`.

### 6. Capture this version's fixtures and package

`--capture-fixtures` for the new version, commit, then `/zest-build`.

### 7. Replace in Canvas

The `CANVAS-CHECKLIST.md` from verify lists it; in short:

- Use the picker's update (it offers to replace the copies with the same name); do not upload it as new content.
- After replacing, open an existing student's saved work and an old submission in SpeedGrader.
- Keep the previous `.zest` so you can roll back (replace again with it).
- If permissions changed (for example fullscreen was added), tick them in the picker for each copy: replacing keeps the permissions a copy already has.

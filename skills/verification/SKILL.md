---
name: verification
description: How to write a zest's verification plan (verify/plan.json) and path scripts for scripts/zest-verify.js - the helpers, real key presses, Chromebook sizes, full screen, single-fault grading tests, replay checks, compatibility fixtures and upgrade scripts, avoiding flaky waits, and what to screenshot. Use when designing, building or updating a zest.
user-invocable: false
---

# Verifying a Zest

`scripts/zest-verify.js` runs a zest in Chromium against stand-ins for the Zest wrapper (`harness/embed.html`, `review.html`, `editor.html`, which send and answer the same messages as zest-server 1.6.0 and use the real bridge, `harness/zest-bridge.js`). The standard checks run for every zest; `content/<slug>/verify/plan.json` says how to complete the task and what to expect. `verify/` is never packaged.

## plan.json

```json
{
  "viewports": [[1366, 768], [1024, 680]],
  "preview": { "banner": "#preview-banner" },
  "ready": "#task",
  "parameterSets": [
    { "name": "defaults", "params": null },
    { "name": "hard", "params": { "difficulty": "hard" }, "expectText": ["Level 3"], "script": "paths/check-hard.js" }
  ],
  "paths": [
    { "name": "complete", "script": "paths/complete.js", "params": null, "options": {},
      "expect": { "score": 10, "maxScore": 10, "checklistFailing": [], "artifacts": { "answers.q1": "b" } } }
  ],
  "singleFaults": [
    { "name": "no-bold", "script": "paths/complete.js", "options": { "fault": "bold" },
      "expect": { "score": 9, "checklistFailing": ["bold"] } }
  ],
  "screenshots": [ { "name": "working", "path": "complete", "at": "half" } ],
  "review": { "banner": "#preview-banner", "sampleText": ["Avery Student"], "expectText": ["Jordan Learner"], "script": "paths/review.js" },
  "fullscreen": { "button": "#btn-fs", "note": "#fs-note", "fill": "#app" },
  "restore": { "probe": ["#score"], "ignore": ["#search"], "quietMs": 1500 },
  "editor": { "ready": "#form", "script": "paths/editor.js" },
  "upgrade": { "versionsInUse": ["1.2.0"], "script": "paths/upgrade.js", "expect": { "mid": { "score": 10 } } },
  "server": { "probe": ["#status"] },
  "checklist": "artifacts.checks",
  "limits": { "payloadBytes": 1000000, "stateBytes": 1000000 },
  "chromeKeys": ["Ctrl+Shift+4"]
}
```

- `preview.banner`: the zest's preview banner (no Wrapper context after ~1.2 s). Leave it out only for old zests without preview mode; verify then warns.
- `ready`: visible once the zest has started.
- `paths`: run in the embed harness at every viewport (`"viewports": "first"` for one). The run at the second viewport fails the first submission, so the path must offer a retry (`h.submit(fn, { retry })`). `mode: "preview"` runs it opened directly instead (no submission is captured).
- `expect`: `score` (number or `{ "min", "max" }`), `maxScore`, `checklistFailing` (ids of the failing checks, read from `checklist`, default `artifacts.checks`: an array of `{ id, pass }`), `artifacts` (dotted path → exact value).
- `singleFaults`: the same script with an option that makes exactly one mistake. Write one per check that carries points; it proves the check fails for that mistake and only that one.
- `screenshots`: taken when path `path` calls `h.checkpoint(at)` on its first viewport. Built-in checkpoints: `start`, `end`, `before-submit`, `submitted`.
- `restore`: the first path run reloads the content with localStorage cleared just before submitting and compares every form field (plus `probe` texts; skip transient fields with `ignore`). `quietMs`: how long the zest's own saves must have been quiet first (raise it for a zest that saves on a timer).
- `upgrade`: see Fixtures. `server.probe`: what to compare after the update in `--server` (defaults to the form fields).
- `chromeKeys`: shortcuts the zest teaches that a real Chrome window may keep; they go on the Canvas checklist.

## Path scripts

CommonJS, one function:

```js
module.exports = async function (page, h) {
  await h.click('input[name="choice"][value="b"]');
  await h.click('#answer');
  await h.type('Plants take in carbon dioxide because they need it.');
  await h.press('Control+B');
  await h.checkpoint('half');
  await h.submit(async () => { await h.click('#submit'); await h.click('#submit'); }, { retry: () => h.click('#submit') });
  h.expect((await h.text('#r-title')) === 'Submitted', 'the result says Submitted');
};
```

Helpers (`h`): `frame()` (the content frame; selectors run inside it), `locator(sel)`, `click(sel, opts)`, `dblclick`, `type(text, { delay })`, `press(key)`, `fill(sel, value)` (avoid: it skips key events), `select(sel, value)`, `waitFor(sel)`, `text(sel)`, `value(sel)`, `eval(fn, arg)`, `sleep(ms)`, `waitForSaved()`, `submit(fn, { retry })`, `getSubmission()`, `screenshot(name)`, `checkpoint(label)`, `expect(ok, name, detail)`, `log(msg)`, and `page`, `keyboard`, `mouse`, `options`, `params`, `mode`, `viewport`.

- **Real input.** `h.type` and `h.press` go through `page.keyboard` (keydown, keypress, input, keyup), as a student's keys do. Mouse drags: `page.mouse.move/down/up` with `steps`. Click labels and buttons, not `element.click()` in `eval`.
- **Keys.** Playwright names: `Control+Shift+Digit4` (match `event.code` for Ctrl+Shift+digit, because `event.key` is `$`), `Alt+Equal`, `F4`, `Shift+F11`. Headless Chromium delivers keys a real Chrome window keeps (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab, Ctrl+PageUp/PageDown); never rely on those, and list the zest's risky shortcuts in `chromeKeys`.
- **No flaky waits.** Wait for a state, not a time: `h.waitFor('#next:not([disabled])')`, `h.locator('#status', { hasText: 'Saved' }).waitFor()`, or a loop that checks and retries (a button ignored during an animation). `h.sleep` only for a fixed animation length the zest defines.
- **Know the answers without peeking at the page's internals**: compute them (a formula), read them from the package's own files in Node (`require('../../assessment.json')`), or hard-code them for the default settings.
- **Resumable paths.** Make the path skip steps already done (`options.resume`), so the upgrade script can reuse it on saved work.

## What to screenshot

Mid-task with the checklist visible, a key moment of each feature, the confirm dialog, the result, settings that change the look. The standard checks add preview at each viewport, each parameter set, review (sample and live), full screen (and denied), the editor and every upgrade fixture. Look at all of them (rubric in `/zest-verify`).

## Replay and review checks

`review.script` runs in the review harness with the path's real submission (`h.options.submission`) and again with the crafted one (`h.options.crafted`; return early there). Check that the replay ends exactly on the submitted work (the scaffold shows a mismatch banner otherwise), that scrubbing to the start shows the first step, and that the checklist matches.

## Full screen

With `"permissions": ["fullscreen"]`, verify clicks the in-app button (`fullscreen.button`), checks `document.fullscreenElement` and that `fullscreen.fill` covers ~the whole screen, leaves full screen, then uses the wrapper's own Fullscreen strip; and without the permission checks the note (`fullscreen.note`) and that nothing errors. It also fails a control whose centre sits in the bottom 48 px (the wrapper's strip takes those clicks).

## Fixtures and upgrades

A zest in use gets updated by replacing its files; students' saved work, submissions and settings stay. Fixtures make that testable:

```bash
node scripts/zest-verify.js content/<slug> --capture-fixtures                    # this version
node scripts/zest-verify.js content/<slug> --capture-fixtures --from <git ref | old.zest | folder>   # an earlier one
```

They are written to `verify/fixtures/<version>/`: `state-mid.json` (saved at the first checkpoint after `start`, or `fixtures.midAt`), `state-complete.json` (just before submitting), `submission.json`, `editor-config.json`, `meta.json`. They use the harness's made-up student and are committed (small; never packaged). `--from` runs the old files with the current plan's paths (the old folder's own `verify/` if it has one).

Every run then checks each fixture against the current files: the saved states load (with nothing else in the browser) and `upgrade.script` confirms the work is there and can be finished and submitted (`h.options.fixture = { version, kind: 'mid' | 'complete', state }`; `upgrade.expect.mid/complete` for the resulting submission); old submissions render in `review.html`; old editor configs open in the editor and reach a student launch. A version listed in `upgrade.versionsInUse` without fixtures fails.

```js
// paths/upgrade.js
const complete = require('./complete');
module.exports = async function (page, h) {
  const st = h.options.fixture.state || {};
  h.expect((await h.value('#answer')) === (st.answers && st.answers.text || ''), 'the written answer is kept');
  h.options.resume = true;
  await complete(page, h);
};
```

## --server

Runs the package through a real zest-server's routes on a throwaway PostgreSQL database: upload the previous version, play the first path, check the database and gradebook post, replace the files with this version, relaunch with nothing in the browser, open the old submission in review. Requirements and limits in `/zest-verify`.

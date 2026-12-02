# Versioned State and Artifacts

Zest updates replace a package's files; students' saved state, their submissions and teachers' settings stay. The new `index.html` will load states saved by the old one (students halfway through), and the new `review.html` will show old submissions. The content cannot ask the server which version saved them, so it versions its own data. Build this in from 1.0.0 (the scaffold does).

## Saved state

Every `saveState` payload carries a format version `v`. `loadState` runs a migration chain from any older version, tolerates missing or unknown fields, and never throws or discards.

```javascript
var STATE_VERSION = 2;
var MIGRATIONS = {
  // one step per version: returns the next version's shape
  1: function (st) { st.answers.notes = ''; st.v = 2; return st; }
};
function migrate(st) {
  var raw;
  try { raw = JSON.parse(JSON.stringify(st)); } catch (e) { raw = String(st); }
  try {
    if (!st || typeof st !== 'object') throw new Error('not an object');
    if (st.v === undefined) st.v = 1;                      // states saved before versioning
    if (st.v > STATE_VERSION) throw new Error('saved by a newer version (' + st.v + ')');
    while (st.v < STATE_VERSION) {
      if (!MIGRATIONS[st.v]) throw new Error('no migration from version ' + st.v);
      st = MIGRATIONS[st.v](st);
    }
    // normalise: defaults for anything missing, coerce types, ignore unknown keys
    return { state: st };
  } catch (e) {
    return { state: null, preserved: { raw: raw, reason: e.message, at: new Date().toISOString() } };
  }
}
```

- **Failed migration is never silent loss.** Keep the raw old state under `preservedOldState` in the new state (saved again, so it stays on the server), put it in the next submission's artifacts, and tell the student: "This activity was updated and your earlier work could not be opened in it. It is kept safely and your teacher can see it." Start over must not drop it.
- A state with no `v` is the oldest format: write its migration from what that version saved (fixtures show it).
- Keep a migration forever; students come back after months.

## Artifacts

Every submission carries `format` (the zest's slug) and `formatVersion`. `review.html` dispatches on them:

```javascript
var RENDER = { 1: renderV1, 2: renderV2 };
function load(sub) {
  var a = (sub && sub.artifacts) || {};
  var v = a.formatVersion === undefined ? 1 : a.formatVersion;     // submissions from before versioning
  if ((a.format !== undefined && a.format !== 'my-zest') || !RENDER[v]) { rawView(a); return; }
  if (a.preservedOldState) rawView(a.preservedOldState.raw);         // shown as well, labelled
  RENDER[v](sub);
}
function rawView(data) {   // fallback: everything, readable and escaped
  var txt; try { txt = JSON.stringify(data, null, 2); } catch (e) { txt = String(data); }
  $('raw').textContent = txt;
}
```

- Old renderers stay. Show old submissions as they were submitted: their checks, their score. **Never re-grade** them with new rules.
- Escape every value (old shapes may hold anything).
- The answer key and the assessment config may have changed since: prefer what the submission recorded.

## Settings

Parameter keys and editor config keys are stored per placement. Only add keys, with defaults; never remove or retype one; keep select options (an old placement may hold any of them). Read config defensively: `cfg.newKey !== undefined ? cfg.newKey : DEFAULT`.

## Version numbers

`zest.json` `version`: patch for a fix, minor for an added feature that keeps data compatible, major when saved data needs a migration (it must still migrate). zest-build's release comparison checks the bump and the name; zest-verify's upgrade group runs the fixtures of earlier versions (verification skill).

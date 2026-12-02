# Edit History, Replay and Outside-Paste Tracking

Teachers want to see how the work was made, not only the result. Keep a compact history log in the saved state and the artifacts; `review.html` replays it.

## The log

Each entry: `{ k: kind, t: ms since the student started, ... }`. Store enough to rebuild the work exactly (the replay must end on the submitted work), and keep it small:

```javascript
function now() { return S.clockBase + (Date.now() - S.clockStart); }   // survives reloads: clockBase is saved
function logEntry(e) { e.t = now(); S.log.push(e); }
// Typing: one entry per pause, carrying the full value, so the replay is exact.
function logAnswers(kind) {
  var last = S.log[S.log.length - 1];
  if (kind === 'type' && last && last.k === 'type' && now() - last.t < 2000) { last.a = copy(S.answers); last.t = now(); return; }
  logEntry({ k: kind, a: copy(S.answers) });
}
```

- Record keyboard shortcuts with the entry (`ks: 'Ctrl+B'`) when the task teaches them.
- Lightweight events (`load`, `fs` for full screen, navigation) are shown in the replay but not counted as edits.
- Large models: store operations (old and new value) rather than snapshots, and fold the oldest half into a base snapshot when the log passes a few hundred KB (check that the fold replays to the same result). Keep state and submission well under 1 MB.

## Replay in review.html

A scrubber over the log, Play/Pause (1x/4x/16x for long logs), a caption per step with its time, idle gaps compressed. Rebuild the work at step i from the entries up to i with the same code the student page uses. At the end compare with the submitted work and show a warning banner if they differ (the submitted work is what counts). Escape every caption.

## Outside-paste tracking

Record text pasted from outside the zest; do not block it.

```javascript
document.addEventListener('copy', function () { S.clip = String(window.getSelection ? window.getSelection() : ''); });
$('answer').addEventListener('paste', function (e) {
  var t = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
  if (!t) return;
  var out = t !== S.clip;   // not something copied inside the page
  logEntry(out ? { k: 'paste', src: 'out', len: t.length, x: t.slice(0, 160) } : { k: 'paste', src: 'in', len: t.length });
});
```

For rich editors that copy HTML, tag your own clipboard HTML (`data-clip="<id>"`) and compare that as well as the text. Summarise in the artifacts (`stats.pastesOut`, `stats.pastedChars`, up to 20 `stats.pastes` with time, length and the first 160 characters) and show them in review: "Pasted 412 characters from outside at 3:12".

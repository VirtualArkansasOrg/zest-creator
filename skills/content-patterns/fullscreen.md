# Full Screen (Chromebooks)

## How Zest does it

- `zest.json`: `"permissions": ["fullscreen"]`. On upload the server copies it into the item's permissions (only when the picker left them empty); replacing files later does **not** change a copy's permissions, so a teacher ticks Fullscreen in the picker for copies made before.
- The wrapper (`src/routes/embed.js`) then puts `allow="fullscreen *; ...others 'none'"` on the content iframe and shows its own Fullscreen button in a 48 px hover strip across the bottom, which full-screens the wrapper div.
- **That strip takes every click in the bottom 48 px of the content**, even where the button is not shown. Keep controls out of it (bottom padding of 56 px on the scrolling area, or controls in a top bar). zest-verify fails a control whose centre is under it and warns when one overlaps it.
- Canvas's own iframe must also allow fullscreen; only a real Canvas test shows that (Canvas checklist).

## In-app button

The hover strip is hard to find on touch screens, so add a button in the top bar.

```javascript
function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
function fsNote(msg) { var n = $('fs-note'); n.textContent = msg; n.className = 'banner info show'; setTimeout(function () { n.className = 'banner info'; }, 8000); }
var NO_FS = 'Full screen isn’t allowed here; ask your teacher to turn on Fullscreen in the Zest settings.';
$('btn-fs').addEventListener('click', function () {
  if (fsElement()) { var x = document.exitFullscreen || document.webkitExitFullscreen; try { var q = x && x.call(document); if (q && q.catch) q.catch(function () {}); } catch (e) {} return; }
  // Check first: asking anyway makes Chrome log a "Permissions policy violation".
  if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled)) { fsNote(NO_FS); return; }
  var el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  try { var p = req.call(el); if (p && p.catch) p.catch(function () { fsNote(NO_FS); }); } catch (e) { fsNote(NO_FS); }
});
function onFs() { $('btn-fs').textContent = fsElement() ? 'Exit full screen' : 'Full screen'; logEntry({ k: 'fs', on: !!fsElement() }); }
document.addEventListener('fullscreenchange', onFs);
document.addEventListener('webkitfullscreenchange', onFs);
```

- Label it "Full screen", tooltip "Full screen (Esc to exit)"; it must be right however full screen ends (Esc, the Chromebook key, the wrapper's button).
- Never an alert; never F11 (the browser's).
- Chrome swallows the Esc that leaves full screen: an open dialog or edit must still close with a second Esc.

## Fill the space

Lay the page out as a 100%-height flex column (`html, body { height: 100% }`, `.app { display: flex; flex-direction: column; height: 100%; min-height: 480px }`, the work area `flex: 1 1 auto; min-height: 0; overflow: auto`). In full screen, ours or the wrapper's, it then grows to 1366x768 or 1920x1080; reflow canvases on `resize`. review.html gets the same button and layout.

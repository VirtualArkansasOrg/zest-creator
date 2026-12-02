# Preview Mode and the Sample Submission

Opened outside Canvas (a teacher trying the file, a QR code at a conference, zest-verify, a screenshot), a zest gets no `zest-context` from the wrapper, so `Zest.onReady()` never fires and the page stays blank. Preview mode starts the activity anyway after ~1.2 s, with a banner and no server calls. It is what makes every zest testable and screenshot-able without a server.

## index.html

```html
<div class="banner preview" id="preview-banner" role="note"><b>Preview:</b> try it out. Nothing is saved or submitted.</div>
```

```javascript
var S = { mode: null };   // null until started: 'preview' or 'live'
function startPreview() {
  if (S.mode) return;
  S.mode = 'preview';
  applySettings(DEFAULTS);                 // no Zest.getParameter(): no context
  fresh();
  $('preview-banner').className = 'banner preview show';
  render();
}
function startLive() {
  if (S.mode === 'live') return;
  S.mode = 'live';                         // a late context replaces the preview cleanly
  $('preview-banner').className = 'banner preview';
  applySettings({ difficulty: Zest.getParameter('difficulty', DEFAULTS.difficulty) });
  fresh();
  render();
  Zest.loadState().then(function (st) { if (restoreState(st)) render(); });
}
Zest.onReady(function () { startLive(); });
setTimeout(function () { if (!S.mode && !Zest.isReady()) startPreview(); }, 1200);
```

Rules for preview:
- Everything works; nothing calls `saveState`, `submitScore` or `submitWork` (guard with `if (S.mode !== 'live')`).
- Submit shows the result in the page, says nothing was sent, and keeps the would-be submission in `sessionStorage` (key `<slug>-preview`) so `review.html` opened next can show it.
- A context that arrives after the preview started switches to live without a reload (verify checks this with a 2.5 s delay).

## review.html

```javascript
var shown = null;
Zest.onReady(function () {
  if (shown === 'live') return;
  shown = 'live';
  $('preview-banner').className = 'banner preview';
  if (!Zest.isReviewMode()) { message('This page is for SpeedGrader.'); return; }
  var sub = Zest.getSubmission();
  if (!sub) { message('No submission yet from this student.'); return; }
  load(sub);
});
setTimeout(function () {
  if (shown || Zest.isReady()) return;
  shown = 'preview';
  $('preview-banner').className = 'banner preview show';
  var mine = null;
  try { mine = JSON.parse(sessionStorage.getItem(PREVIEW_KEY) || 'null'); } catch (e) { mine = null; }
  load(mine && mine.artifacts ? mine : sampleSubmission());
}, 1200);
```

`sampleSubmission()` returns a made-up student ("Avery Student") with realistic artifacts in the current format: a mostly good attempt with one or two checks failing, an outside paste and a few history steps, so the teacher sees every part of the page. It doubles as documentation of the artifact format.

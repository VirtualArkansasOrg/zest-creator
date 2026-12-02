# Chromebook Keyboards and Shortcuts

Most students use Chromebooks in Chrome. Plan shortcuts around what Chrome keeps for itself.

- **Chrome keeps** Ctrl+T, Ctrl+W, Ctrl+N, Ctrl+Shift+T/N/W, Ctrl+Tab, Ctrl+PageUp/PageDown, and on some systems Ctrl+1..9, Ctrl+0, Ctrl+-/= (tab switching, zoom). A page cannot have them. Offer a button or menu command for everything; use the web version of the app the zest imitates (for example Ctrl+Alt+PageUp/PageDown to switch sheets).
- **Headless tests cannot show this**: Playwright delivers these keys to the page. List the zest's risky shortcuts in `plan.chromeKeys`; they go on the Canvas checklist for a real Chromebook.
- **F keys** are Search + top-row key on a Chromebook (F4 is Search+4 or the 4th top-row key with Search). Say so in the shortcuts help.
- **Ctrl+Shift+digit**: `event.key` is the shifted symbol (`$`, `%`, `!`), so match `event.code`:

```javascript
document.addEventListener('keydown', function (e) {
  var ctrl = e.ctrlKey || e.metaKey;                 // Cmd on a Mac
  if (ctrl && e.shiftKey && e.code === 'Digit4') { e.preventDefault(); formatCurrency(); return; }
  if (ctrl && !e.shiftKey && !e.altKey && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); toggleBold(); return; }
  if (e.altKey && e.code === 'Equal') { e.preventDefault(); autoSum(); }
});
```

- Do not fire app shortcuts while the student types in a text box that should get the keys (a formula bar, a name box, a dialog); check `e.target`.
- Show the shortcut in tooltips ("Bold (Ctrl+B)") and in a Shortcuts help panel; record which ones were used in the history (`ks`).
- Test shortcuts with real presses (`h.press('Control+Shift+Digit4')`).

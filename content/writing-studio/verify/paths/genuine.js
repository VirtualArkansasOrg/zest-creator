// A genuine writer through every stage with real keys: notes, an outline, a
// draft typed with a human rhythm (uneven gaps, pauses after sentences,
// thinking pauses, typos fixed with Backspace), a short tab switch followed by
// re-reading, revisions, and the reflection. Expect a complete checklist and
// no flags. options.fast types quickly (single faults); options.fault skips or
// breaks one checklist item; options.resume finishes saved work (upgrade).
const L = require('./lib');
const { TEXT } = L;

module.exports = async function (page, h) {
  const o = h.options || {};
  const fast = !!(o.fast || o.resume);
  const typeIn = async (text, seed, extra) => (fast ? L.fastType(h, text) : L.humanType(h, text, Object.assign({ seed }, extra || {})));
  if (o.resume) { if (await h.locator('#recorded.show').isVisible()) await h.click('#recorded-ok'); }
  else await L.begin(h);

  // Brainstorm: eight sticky notes typed with real keys (Enter starts the next one), kinds
  // from the menu (two by keyboard), sources: a teacher source, a new source of my own, reused.
  if (o.fault !== 'brainstorm') {
    await L.stage(h, 'brainstorm');
    if (!(await L.noteIds(h)).length) {
      await L.addNotes(h, TEXT.notes.map(n => n[0]));
      const ids = await L.noteIds(h);
      for (let i = 0; i < TEXT.notes.length; i++) {
        await L.setKind(h, ids[i], TEXT.notes[i][1], i < 2 ? 'keys' : 'mouse');
        const src = TEXT.notes[i][2];
        if (src) await L.setSource(h, ids[i], src, ['Dr. Kim, sleep researcher', 'https://example.org/teen-sleep']);
        else await L.closePop(h);
      }
      h.expect((await h.text('#note-' + ids[5] + ' [data-act="src"]')).includes('Dr. Kim'), 'a source of my own is reused on a second note', await h.text('#note-' + ids[5] + ' [data-act="src"]'));
    }
    await h.checkpoint('brainstorm');
    if (h.viewport[0] === 1024 && !fast) await h.screenshot('brainstorm-1024', 'the sticky-note board at 1024x680');
  }

  // Outline: built from the notes in board order; Tab indents details under main points.
  await L.stage(h, 'outline');
  if (o.fault !== 'brainstorm') {
    const lv = await h.eval(() => Array.prototype.map.call(document.querySelectorAll('#outline .orow'), r => [r.getAttribute('data-id'), +r.getAttribute('data-lv')]));
    h.expect(lv.length === TEXT.notes.length || o.resume, 'the outline starts with every note, in board order', lv.length);
    for (let i = 0; i < lv.length && i < TEXT.levels.length; i++) if (TEXT.levels[i] === 2 && lv[i][1] === 1) { await L.field(h, lv[i][0]); await h.press('Tab'); }
    h.expect((await L.rows(h)).map(r => r.split(':')[0]).join('') === TEXT.levels.join('') || o.resume, 'Tab indents details under main points', (await L.rows(h)).join(' | '));
  }
  if (!(await h.value('#f-th')).trim()) { await L.field(h, 'th'); await L.fastType(h, TEXT.thesis); }
  if (o.fault === 'brainstorm' && !(await h.eval(() => document.querySelectorAll('#outline .orow').length))) {
    for (let i = 0; i < 3; i++) { await h.click('#btn-additem'); await h.press('Shift+Tab'); await L.fastType(h, TEXT.notes[i * 3 + 1 > 7 ? 7 : i * 3 + 1][0]); await h.press('Enter'); await h.press('Tab'); await L.fastType(h, 'Evidence for point ' + (i + 1) + ' from the sources'); }
  }
  await h.checkpoint('outline');

  // Draft
  await L.stage(h, 'draft');
  const have = await h.value('#f-dr');
  if (!have.trim()) {
    await L.field(h, 'dr');
    await typeIn(TEXT.draft[0], 11);
    await h.press('Enter'); await h.press('Enter');
    await typeIn(TEXT.draft[1], 12);
    await h.checkpoint('mid-draft');
    if (h.viewport[0] === 1024 && !fast) await h.screenshot('mid-draft-1024', 'mid-draft with the paste meter at 1024x680');
    if (!fast) { await L.leavePage(h, 6000); await h.sleep(4000); }   // looked at the sources tab, came back, re-read
    await h.press('Enter'); await h.press('Enter');
    await typeIn(TEXT.draft[2], 13, { think: 6, typo: 0.04 });
    await h.press('Enter'); await h.press('Enter');
    await typeIn(TEXT.draft[3], 14);
  } else {
    // Resume: add the paragraphs that are not there yet.
    for (const p of TEXT.draft) if (!have.includes(p.slice(0, 40))) { await L.field(h, 'dr'); await h.press('Enter'); await h.press('Enter'); await L.fastType(h, p); }
    await h.checkpoint('mid-draft');
  }
  h.expect(L.words(await h.value('#f-dr')) >= 150, 'the draft has at least 150 words', L.words(await h.value('#f-dr')));

  // Revise: starts as a copy of the draft
  await L.stage(h, 'revise');
  let fi = await h.value('#f-fi');
  if (!o.resume) h.expect(fi === await h.value('#f-dr'), 'Revise starts as a copy of the draft');
  if (!fi.includes(TEXT.reviseInsert.slice(1, 40))) {
    const at = fi.indexOf(TEXT.reviseAfter) + TEXT.reviseAfter.length;
    await L.setCaret(h, 'fi', at);
    await typeIn(TEXT.reviseInsert, 15);
  }
  fi = await h.value('#f-fi');
  if (!fi.includes('wake up first')) { await L.field(h, 'fi'); await typeIn(TEXT.reviseEnd, 16); }
  if (o.fault === 'words') {   // cut the counterargument paragraph: the final drops below the word range
    fi = await h.value('#f-fi');
    const a = fi.indexOf(TEXT.draft[2].slice(0, 30)), b = fi.indexOf(TEXT.draft[3].slice(0, 20));
    await L.setCaret(h, 'fi', a, b);
    await h.press('Backspace');
  }
  await h.checkpoint('revise');

  // Reflect
  if (o.fault !== 'reflect') {
    await L.stage(h, 'reflect');
    for (let i = 0; i < TEXT.reflect.length; i++) {
      if (!(await h.value('#f-r' + (i + 1))).trim()) { await L.field(h, 'r' + (i + 1)); await L.fastType(h, TEXT.reflect[i]); }
    }
    await h.checkpoint('reflect');
  }

  await L.submit(h);
  if (h.mode === 'live') h.expect(/Submitted/.test(await h.text('#r-title')), 'the result says Submitted', await h.text('#r-title'));
};

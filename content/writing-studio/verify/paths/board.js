// The sticky-note board with real input: kinds by menu and keyboard, a teacher
// source, a new source of my own (with markup and a javascript: address) reused
// on a second note, the quote marker, renaming a kind (with markup), adding and
// recolouring kinds, filtering, Group by kind, dragging a note with the mouse and
// with a finger, Alt+arrow moves, two-click delete. Then the outline shows the
// kinds and sources. Nothing typed may become markup on the page.
const L = require('./lib');
const EVIL = 'Smith 2024 <img src=x data-zvpwn=1 onerror="window.__zvPwned=1">';
module.exports = async function (page, h) {
  await L.begin(h);
  await L.stage(h, 'brainstorm');
  await L.addNotes(h, ['Teens need more sleep', 'Kids come to the nurse exhausted', '8 to 10 hours a night', 'Only 3 in 10 teens get 8 hours', 'Buses would cost more', 'Change the bus routes']);
  let ids = await L.noteIds(h);
  await L.setKind(h, ids[0], 'reason', 'mouse');
  await L.setKind(h, ids[1], 'quote', 'keys');                    // a quote asks "Which source?"
  h.expect(/Which source/.test(await h.text('#pop')), 'choosing Interesting quote asks for a source');
  await L.setSource(h, ids[1], 't0');
  await L.setKind(h, ids[2], 'stat', 'mouse');
  await L.setSource(h, ids[2], 'new', [EVIL, 'javascript:window.__zvPwned=1']);
  await L.setKind(h, ids[3], 'stat', 'keys');
  await L.setSource(h, ids[3], 'm1');                             // reuse my source
  await L.setKind(h, ids[4], 'other', 'mouse'); await L.closePop(h);
  await L.setKind(h, ids[5], 'answer', 'keys'); await L.closePop(h);
  await h.click(`#note-${ids[1]} [data-act="src"]`); await h.click('#pop .pi[data-q="q"]');   // exact quote
  h.expect((await h.text(`#note-${ids[1]} [data-act="src"]`)).indexOf('“”') === 0, 'the quote marker shows on the source chip');
  h.expect((await h.text(`#note-${ids[3]} [data-act="src"]`)).includes('Smith 2024'), 'the reused source shows on the second note');
  await h.checkpoint('sourced');

  // Rename a kind (with markup), add a kind with a role, recolour one.
  await h.click('#btn-kinds');
  await h.click('input.kname[data-k="reason"]', { clickCount: 3 });
  await h.press('Control+A'); await h.type('Health <b>reason</b>', { delay: 5 }); await h.press('Tab');
  h.expect((await h.text('#legend')).includes('Health <b>reason</b>'), 'the renamed kind shows as text', await h.text('#legend'));
  await h.click('#new-kind-name'); await h.type('Personal story', { delay: 5 });
  await h.select('#new-kind-role', 'support');
  await h.click('#btn-addkind');
  await h.click('.sw[data-k="reason"][data-c="pink"]');
  h.expect((await h.locator('.lg').count()) === 13, 'the new kind is in the legend');
  await h.click('#btn-kinds');

  // Filter by a kind, then group by kind (a recorded move) and back.
  await h.click('.lg[data-k="stat"]');
  h.expect((await h.locator('#board .note.dim').count()) === 4, 'filtering highlights only the statistics');
  await h.click('.lg[data-k="stat"]');
  await h.click('#btn-group');
  h.expect((await h.locator('#board .gcol').count()) >= 5, 'Group by kind arranges the notes in columns');
  await h.checkpoint('grouped');
  await h.click('#btn-group');

  // Drag with the mouse and with a finger; Alt+arrow moves.
  ids = await L.noteIds(h);
  const last = ids[ids.length - 1];
  await L.dragTo(h, page, `#note-${last} .handle`, `#note-${ids[0]}`, 'before');
  h.expect((await L.noteIds(h))[0] === last, 'dragging a note with the mouse moves it', (await L.noteIds(h)).join());
  await L.touchDrag(h, page, `#note-${last} .handle`, `#note-${ids[1]}`, 'after');
  h.expect((await L.noteIds(h)).indexOf(last) === 2, 'dragging a note with a finger moves it', (await L.noteIds(h)).join());
  await h.click('#f-' + last); await h.press('Alt+ArrowRight');
  h.expect((await L.noteIds(h)).indexOf(last) === 3, 'Alt+Right moves a note later', (await L.noteIds(h)).join());

  // Two-click delete.
  await h.click('#btn-addnote'); await h.type('temporary', { delay: 5 });
  const tmp = (await L.noteIds(h)).pop();
  await h.click(`#note-${tmp} [data-act="del"]`);
  h.expect((await L.noteIds(h)).includes(tmp), 'one click only arms Delete');
  await h.click(`#note-${tmp} [data-act="del"]`);
  h.expect(!(await L.noteIds(h)).includes(tmp), 'the second click deletes the note');

  // Nothing typed became markup.
  const pwn = await h.eval(() => ({ flag: !!window.__zvPwned, marked: document.querySelectorAll('[data-zvpwn], #board img, #legend b, #pop img').length }));
  h.expect(!pwn.flag && !pwn.marked, 'kind names and source text stay text on the page', JSON.stringify(pwn));

  // The outline keeps kinds (left border) and sources.
  await L.stage(h, 'outline');
  const meta = await h.eval(() => Array.prototype.map.call(document.querySelectorAll('#outline .orow'), r => r.querySelector('.ometa') ? r.querySelector('.ometa').textContent : ''));
  h.expect(meta.some(t => t.includes('Health <b>reason</b>')) && meta.some(t => t.includes('Smith 2024')) && meta.some(t => t.includes('Source A')), 'outline items show the kind and source chips', meta.join(' | '));
  const edge = await h.eval((id) => { const it = Array.prototype.find.call(document.querySelectorAll('#outline .orow'), r => r.textContent.includes('Health')); return it ? getComputedStyle(it).borderLeftColor : ''; });
  h.expect(edge === 'rgb(173, 20, 87)', 'the outline border follows the kind colour (recoloured pink)', edge);
  await L.stage(h, 'draft'); await L.field(h, 'dr'); await h.type('A short start.', { delay: 10 });
  await L.submit(h);
};

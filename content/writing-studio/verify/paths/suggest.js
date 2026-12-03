// "Suggest an order": notes in every role, evidence linked to a reason with
// "Goes with"; preview, then Accept (or, with options.cancel, Cancel: nothing
// changes). Checks the exact nested result and the thesis.
const L = require('./lib');
const NOTES = [['We should start school at 8:30', 'claim'], ['Teens need more sleep', 'reason'], ['8 to 10 hours a night', 'stat', 't0'], ['So 7:30 is too early', 'insight'],
  ['Attendance goes up', 'reason'], ['Seattle slept 30 minutes more', 'stat', 't1'], ['Body clocks shift in puberty', 'fact', 't0'], ['Buses cost money', 'other'], ['Routes can be changed', 'answer'],
  ['Ask the board to try it', 'wrap'], ['How much do buses cost?', 'question']];
module.exports = async function (page, h) {
  await L.begin(h);
  await L.stage(h, 'brainstorm');
  await L.addNotes(h, NOTES.map(n => n[0]));
  const ids = await L.noteIds(h);
  for (let i = 0; i < NOTES.length; i++) { await L.setKind(h, ids[i], NOTES[i][1], i % 2 ? 'keys' : 'mouse'); if (NOTES[i][2]) await L.setSource(h, ids[i], NOTES[i][2]); else await L.closePop(h); }
  await h.select(`#note-${ids[3]} select.link`, ids[2]);   // the insight goes with the statistic
  await h.select(`#note-${ids[6]} select.link`, ids[1]);   // the fact goes with reason 1 (it sits after reason 2 on the board)
  await h.checkpoint('board-full');
  await L.stage(h, 'outline');
  const before = await L.rows(h);
  await h.click('#btn-suggest');
  await h.waitFor('#suggest.show');
  h.expect((await h.locator('#suggest-body .orow').count()) === 14, 'the preview shows the whole structure', await h.locator('#suggest-body .orow').count());
  await h.checkpoint('preview');
  if (h.options.cancel) {
    await h.click('#suggest-cancel');
    h.expect(JSON.stringify(await L.rows(h)) === JSON.stringify(before) && !(await h.value('#f-th')), 'Cancel leaves the outline and the thesis unchanged');
  } else {
    await h.click('#suggest-ok');
    const r = await L.rows(h);
    h.expect(r.join(' | ') === ['1:Introduction', '2:We should start school at 8:30', '1:Teens need more sleep', '2:8 to 10 hours a night', '3:So 7:30 is too early', '2:Body clocks shift in puberty', '1:Attendance goes up', '2:Seattle slept 30 minutes more', '1:Buses cost money', '2:Routes can be changed', '1:Conclusion', '2:Ask the board to try it', '1:Unplaced: drag these where they fit', '2:How much do buses cost?'].join(' | '), 'the accepted order is the Argument skeleton', r.join(' | '));
    h.expect((await h.value('#f-th')) === NOTES[0][0], 'the claim note fills the empty thesis');
    await h.checkpoint('accepted');
  }
  await L.stage(h, 'draft'); await L.field(h, 'dr'); await h.type('A short start.', { delay: 10 });
  await L.submit(h);
};

// The gentle structure check on the board, one fault at a time: a statistic
// without a source gives only that message; with a source, nothing; then a
// reason without evidence gives only that message.
const L = require('./lib');
const NOTES = [['We should start at 8:30', 'claim'], ['Teens need more sleep', 'reason'], ['8 to 10 hours a night', 'stat'], ['Attendance goes up', 'reason'], ['Seattle slept 30 minutes more', 'fact'],
  ['Buses cost money', 'other'], ['Routes can change', 'answer'], ['Ask the board to try it', 'wrap']];
async function messages(h) { return h.eval(() => Array.prototype.map.call(document.querySelectorAll('#structure li'), l => l.textContent)); }   // hidden ones count too
module.exports = async function (page, h) {
  await L.begin(h);
  await L.stage(h, 'brainstorm');
  await L.addNotes(h, NOTES.map(n => n[0]));
  const ids = await L.noteIds(h);
  for (let i = 0; i < NOTES.length; i++) { await L.setKind(h, ids[i], NOTES[i][1], 'mouse'); await L.closePop(h); }
  await h.sleep(400);
  h.expect(JSON.stringify(await messages(h)) === JSON.stringify(['1 statistic has no source yet.']), 'a statistic without a source: only that message', JSON.stringify(await messages(h)));
  await L.setSource(h, ids[2], 't0');
  await h.sleep(400);
  h.expect((await messages(h)).length === 0 && /every part has a note/.test(await h.text('#structure')), 'with its source: no messages', await h.text('#structure'));
  await h.click(`#note-${ids[4]} [data-act="del"]`); await h.click(`#note-${ids[4]} [data-act="del"]`);
  await h.sleep(400);
  h.expect(JSON.stringify(await messages(h)) === JSON.stringify(['Reason 2 has no evidence yet.']), 'a reason without evidence: only that message', JSON.stringify(await messages(h)));
  await h.checkpoint('structure');
  await L.stage(h, 'draft'); await L.field(h, 'dr'); await h.type('A short start.', { delay: 10 });
  await L.submit(h);
};

// pasteMode block: an outside paste and an outside drop are refused with a
// message, the text does not change, both are recorded as attempts, no meter.
const L = require('./lib');
module.exports = async function (page, h) {
  await L.begin(h);
  await L.stage(h, 'brainstorm');
  await L.addNotes(h, ['My first idea']);
  const nid = (await L.noteIds(h))[0];
  await L.paste(h, nid, 'Text copied from a website about sleep.');
  h.expect((await h.value('#f-' + nid)) === 'My first idea', 'a paste into a sticky note is refused too');
  await L.stage(h, 'draft');
  await L.field(h, 'dr');
  await h.type('These are my own words about school start times.', { delay: 20 });
  const before = await h.value('#f-dr');
  h.expect(!(await h.locator('#meter').isVisible()), 'no paste meter in block mode');
  await L.paste(h, 'dr', 'Adolescent sleep research consistently demonstrates that later start times improve outcomes.');
  await h.waitFor('#paste-msg.show');
  h.expect(/turned off/.test(await h.text('#paste-msg')), 'the refusal message says pasting is turned off', await h.text('#paste-msg'));
  h.expect((await h.value('#f-dr')) === before, 'the refused paste did not change the text');
  await h.checkpoint('refused');
  await L.drop(h, 'dr', 'Dragged text from another window.');
  h.expect((await h.value('#f-dr')) === before, 'the refused drop did not change the text');
  await L.submit(h);
};

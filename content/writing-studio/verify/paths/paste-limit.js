// pasteMode limit (default 10%): a small outside paste is accepted and the
// meter is exactly right; a large one is refused; moving own text inside the
// zest is recorded as a move and not counted; typing over the pasted text
// does not reduce the pasted total.
const L = require('./lib');
const OWN = 'Teenagers are tired in the morning because their sleep schedule shifts later during puberty. My first class starts at seven thirty and most of my friends are still yawning by the second bell. A later start would let us sleep more and pay attention in class.';
const SMALL = 'Sleep matters for teens. ';   // 25 characters
module.exports = async function (page, h) {
  await L.begin(h);
  await L.stage(h, 'draft');
  await L.field(h, 'dr');
  await h.type(OWN, { delay: 12 });
  await h.press('Enter');
  const typed = OWN.length + 1;
  await L.paste(h, 'dr', SMALL);
  h.expect((await h.value('#f-dr')).endsWith(SMALL), 'the small paste was accepted');
  const pct = Math.round(25 / (25 + typed) * 100);
  const want = `Pasted: 25 characters (${pct}% of your writing) · limit 10%`;
  h.expect((await h.text('#meter')).trim() === want, 'the meter is exact', `${await h.text('#meter')} / want ${want}`);
  await h.checkpoint('pasted');

  const big = 'According to many experts, '.repeat(8).slice(0, 200);
  const before = await h.value('#f-dr');
  await L.paste(h, 'dr', big);
  await h.waitFor('#paste-msg.show');
  h.expect(/limit/.test(await h.text('#paste-msg')), 'the refusal message names the limit', await h.text('#paste-msg'));
  h.expect((await h.value('#f-dr')) === before, 'the refused paste did not change the text');
  await h.checkpoint('refused');

  // Move own text: select the first sentence, Ctrl+C, paste it at the end.
  const first = OWN.slice(0, OWN.indexOf('.') + 1);
  await L.setCaret(h, 'dr', 0, first.length);
  await h.press('Control+C');
  await L.setCaret(h, 'dr', (await h.value('#f-dr')).length);
  await h.press('Enter');
  await L.paste(h, 'dr', first);
  h.expect((await h.value('#f-dr')).endsWith(first), 'own text was moved');
  h.expect((await h.text('#meter')).indexOf('Pasted: 25 characters') === 0, 'moving own text is not counted as a paste', await h.text('#meter'));

  // Type over the pasted text: the total stays 25.
  const v = await h.value('#f-dr'), at = v.indexOf(SMALL);
  await L.setCaret(h, 'dr', at, at + SMALL.length);
  await h.type('Getting enough sleep is a big deal. ', { delay: 15 });
  await h.sleep(400);
  h.expect(!(await h.value('#f-dr')).includes(SMALL), 'the pasted text was typed over');
  await h.sleep(400);
  h.expect((await h.text('#meter')).indexOf('Pasted: 25 characters') === 0, 'typing over a paste does not reduce the pasted total', await h.text('#meter'));

  // Undo (Ctrl+Z) twice brings the pasted text back; it is not a new paste. Redo (Ctrl+Y) re-applies the typing.
  const typedOver = await h.value('#f-dr');
  await h.press('Control+Z'); await h.press('Control+Z');
  h.expect((await h.value('#f-dr')) === v, 'Ctrl+Z twice restores the text before typing over it', (await h.value('#f-dr')).slice(-80));
  await h.sleep(400);
  h.expect((await h.text('#meter')).indexOf('Pasted: 25 characters') === 0, 'undo does not count as pasting', await h.text('#meter'));
  await h.press('Control+Y'); await h.press('Control+Y');
  h.expect((await h.value('#f-dr')) === typedOver, 'Ctrl+Y twice re-applies the typing');
  await L.submit(h);
};

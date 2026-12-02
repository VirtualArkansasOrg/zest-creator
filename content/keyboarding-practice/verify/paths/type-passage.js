// Type the whole passage with real key presses (Enter for line breaks), then
// submit through the confirmation dialog. options.typoEvery: type a wrong
// character at every nth position (single-fault test).
module.exports = async function (page, h) {
  const passage = await h.eval(() => {
    const spans = document.querySelectorAll('#text-display .char');
    return Array.prototype.map.call(spans, s => s.textContent).join('');
  });
  h.expect(passage.length > 100, 'the passage is shown', `${passage.length} characters`);
  const every = h.options.typoEvery || 0;
  const typed = every ? passage.split('').map((c, i) => (i % every === every - 1 && c !== '\n' ? (c === 'x' ? 'y' : 'x') : c)).join('') : passage;
  await h.click('#typing-input');
  const half = Math.floor(typed.length / 2);
  await h.type(typed.slice(0, half), { delay: 4 });
  await h.checkpoint('half');
  await h.type(typed.slice(half), { delay: 4 });
  if (!every) h.expect((await h.text('#state-pill')) === 'Complete', 'typing the whole passage marks it complete', await h.text('#state-pill'));
  await h.submit(async () => {
    await h.click('#btn-submit');
    await h.waitFor('#results-modal.show');
    await h.checkpoint('confirm');
    await h.click('#btn-confirm');
  }, { retry: () => h.click('#btn-confirm') });
  await h.sleep(300);
  h.expect((await h.text('#modal-title')) === 'Submitted', 'the dialog says Submitted', await h.text('#modal-title'));
};

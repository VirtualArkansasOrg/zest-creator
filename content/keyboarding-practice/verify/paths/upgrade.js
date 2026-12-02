// Work saved by an earlier version, opened in this one: the typed text must
// be back in the box, and the student must be able to finish and submit.
module.exports = async function (page, h) {
  const saved = h.options.fixture.state || {};
  const typedBefore = saved.typedText || '';
  h.expect((await h.value('#typing-input')) === typedBefore, 'the typed text is back', `${typedBefore.length} characters saved`);
  const passage = await h.eval(() => Array.prototype.map.call(document.querySelectorAll('#text-display .char'), s => s.textContent).join(''));
  h.expect(passage.startsWith(typedBefore), 'the saved text still matches the passage');
  await h.click('#typing-input');
  await h.press('End');
  await h.press('Control+End');
  if (typedBefore.length < passage.length) await h.type(passage.slice(typedBefore.length), { delay: 4 });
  await h.submit(async () => {
    await h.click('#btn-submit');
    await h.waitFor('#results-modal.show');
    await h.click('#btn-confirm');
  });
};

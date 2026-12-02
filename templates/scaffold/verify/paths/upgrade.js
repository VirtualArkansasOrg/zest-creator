// Work saved by an earlier version of this zest (verify/fixtures/<version>/)
// opened in this one: it must be back on screen, and the student must be able
// to finish and submit. Extend this when the state format changes.
module.exports = async function (page, h) {
  const st = h.options.fixture.state || {};
  const a = st.answers || {};
  if (a.choice) h.expect(await h.locator(`input[name="choice"][value="${a.choice}"]`).isChecked(), 'the chosen answer is kept');
  h.expect((await h.value('#answer')) === (a.text || ''), 'the written answer is kept');
  if (!a.choice) await h.click('input[name="choice"][value="b"]');
  if (!/because/.test(a.text || '')) { await h.click('#answer'); await h.press('Control+End'); await h.type(' I know because plants use it for sugar.'); }
  await h.submit(async () => { await h.click('#submit'); await h.click('#submit'); }, { retry: () => h.click('#submit') });
};

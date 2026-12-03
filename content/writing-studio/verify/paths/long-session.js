// A 5,000-word essay written over four sessions (generated with the same
// simulator the unit tests use) is put on the "server" and the zest reopened:
// it must load, keep every word, save and submit well under the size limits.
const sim = require('../../tests/sim.js');
module.exports = async function (page, h) {
  const st = sim.longState(5000, 4);
  const bytes = JSON.stringify(st).length;
  h.expect(bytes < 600000, 'a 5,000-word, four-session state is under 600 KB', bytes + ' bytes');
  await page.evaluate(([key, state]) => {
    const s = JSON.parse(localStorage.getItem(key) || '{}');
    s.state = state; s.version = (s.version || 0) + 1; s.updatedAt = new Date().toISOString();
    localStorage.setItem(key, JSON.stringify(s));
    Object.keys(localStorage).forEach((k) => { if (k.indexOf('zest-harness:') !== 0) localStorage.removeItem(k); });
    const f = document.getElementById('content-frame'); f.src = f.src.split('#')[0];
  }, ['zest-harness:writing-studio', st]);
  await page.waitForTimeout(800);
  await h.locator('#stepper').waitFor({ state: 'visible' });
  await h.locator('#f-fi').waitFor({ state: 'attached' });
  const t0 = Date.now();
  while (Date.now() - t0 < 8000 && (await h.value('#f-fi')) !== st.fields.fi) await h.sleep(200);
  h.expect((await h.value('#f-fi')) === st.fields.fi, 'the whole final essay is back', `${(await h.value('#f-fi')).length} of ${st.fields.fi.length} characters`);
  h.expect(/[45],\d{3} words/.test(await h.text('#words')), 'the word count shows thousands of words', await h.text('#words'));
  await h.click('#step-revise');
  await h.click('#f-fi');
  await h.press('Control+End');
  await h.type(' The end.', { delay: 30 });
  await h.waitForSaved();
  const rec = await page.evaluate(() => window.__zest);
  h.expect(rec.stateBytes > 100000 && rec.stateBytes < 600000, 'the saved state is complete and under 600 KB', rec.stateBytes + ' bytes');
  await h.submit(async () => { await h.click('#submit'); await h.click('#submit'); }, { retry: () => h.click('#submit') });
  const sub = await h.getSubmission();
  h.expect(sub && sub.bytes < 600000, 'the submission is under 600 KB', sub && sub.bytes);
};

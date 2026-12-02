// Lab work saved by an earlier version: the hypothesis and any analysis come
// back, and the student can finish the lab from where they were and submit.
module.exports = async function (page, h) {
  const st = h.options.fixture.state || {};
  h.expect((await h.value('#hypothesis')) === (st.hypothesis || ''), 'the hypothesis is kept');
  if (st.analysisPatterns) h.expect((await h.value('#analysis-patterns')) === st.analysisPatterns, 'the analysis is kept');
  if (await h.locator('#phase-2').isVisible()) {
    await h.click('#btn-run');
    await h.locator('#btn-to-compare:not([disabled])').waitFor({ timeout: 15000 });
    await h.click('#btn-to-compare');
  }
  if (await h.locator('#phase-4').isVisible()) await h.click('#btn-to-analysis');
  for (const sel of ['#analysis-patterns', '#analysis-hypothesis', '#analysis-explanation', '#analysis-conclusion']) {
    if (!(await h.value(sel)).trim()) { await h.click(sel); await h.type('Finished after the update.', { delay: 3 }); }
  }
  await h.submit(() => h.click('#btn-submit'));
};

// The whole lab with real input: hypothesis, one changed variable, the
// ten-day simulation, the comparison and the four analysis answers.
module.exports = async function (page, h) {
  await h.select('#variable-choice', 'sunlight');
  await h.click('#hypothesis');
  await h.type('I predict the plant with more sunlight will grow taller because light powers photosynthesis.');
  await h.click('#btn-to-setup');
  await h.select('#b-sunlight', 'high');
  await h.checkpoint('setup');
  h.expect(!(await h.locator('#setup-warning').isVisible()), 'one changed variable gives no fair-test warning');
  await h.click('#btn-run');
  // The simulation animates ten days at 0.7 s each.
  await h.locator('#btn-to-compare:not([disabled])').waitFor({ timeout: 15000 });
  await h.click('#btn-to-compare');
  await h.waitFor('#compare-chart svg');
  await h.checkpoint('compare');
  await h.click('#btn-to-analysis');
  const answers = {
    '#analysis-patterns': 'Trial B grew taller every day after day three.',
    '#analysis-hypothesis': 'Supported: the plant with more sunlight was taller.',
    '#analysis-explanation': 'More light means more photosynthesis, so more sugar for growth.',
    '#analysis-conclusion': 'Sunlight affects plant height; next I would test water.',
  };
  for (const [sel, text] of Object.entries(answers)) { await h.click(sel); await h.type(text, { delay: 5 }); }
  await h.submit(() => h.click('#btn-submit'));
  await h.waitFor('#phase-6');
  h.expect((await h.text('#final-msg')).includes('submitted'), 'completion screen says it was submitted');
};

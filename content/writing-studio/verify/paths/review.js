// review.html with the genuine path's real submission: the replay ends on the
// submitted text, scrubbing to the start shows the first step, the stage tabs
// and the provenance toggle work. Then the built-in sample (which has a flag):
// clicking a flag moves the replay to its span; screenshots of the flag, the
// oral questions, the revision diff and the highlights.
module.exports = async function (page, h) {
  if (h.options.crafted) return;
  h.expect(!(await h.locator('#mismatch').isVisible()), 'the replay ends exactly on the submitted text');
  const last = await h.text('#caption');
  await h.locator('#scrub').fill('0');
  await h.sleep(200);
  const first = await h.text('#caption');
  h.expect(first && first !== last, 'scrubbing to the start shows the first step', first);
  await h.click('#tab-diff');
  h.expect(/% changed/.test(await h.text('#stage-view')), 'the revision tab shows how much changed', (await h.text('#stage-view')).slice(0, 120));
  h.expect((await h.text('#flags')).includes('No flags'), 'a genuine writer has no flags', (await h.text('#flags')).slice(0, 120));
  h.expect((await h.locator('#oral li').count()) >= 4, 'at least four oral check-in questions');
  await h.click('#tab-brainstorm');
  h.expect((await h.locator('#stage-view .rcard').count()) === 8, 'the Brainstorm tab shows the eight notes as submitted', await h.locator('#stage-view .rcard').count());
  h.expect(/Evidence: .*Useful statistic/.test(await h.text('#stage-view')), 'the breakdown by role and kind', (await h.text('#stage-view')).slice(0, 200));
  await h.click('#tab-outline');
  h.expect((await h.locator('#stage-view .ritem.lv2').count()) === 4 && /Dr\. Kim/.test(await h.text('#stage-view')), 'the Outline tab shows the nesting and the source chips');
  const su = await h.text('#sources-used');
  h.expect(/Source A[\s\S]*Notes 3/.test(su) && /Source B[\s\S]*not used/.test(su) && /Dr\. Kim[\s\S]*Notes 4, 6/.test(su) && /https:\/\/example\.org/.test(su), 'Sources used: each source with its notes; an unused one is marked', su);
  h.expect(!(await h.locator('#sources-used a').count()), 'student web addresses are text, not links');

  // The sample (opened directly): it has a flag.
  const back = page.url();
  await page.goto(new URL('/content/writing-studio/review.html', back).href);
  await page.locator('.flag').first().waitFor({ timeout: 5000 });
  const before = await h.locator('#scrub').inputValue();
  await h.click('.flag');
  await h.sleep(300);
  h.expect((await h.locator('#scrub').inputValue()) !== before, 'clicking a flag moves the replay');
  h.expect(/Back after/.test(await h.text('#caption')), 'the replay caption describes the burst', await h.text('#caption'));
  await h.screenshot('review-flag', 'sample review: a flag selected, the replay at its span');
  await h.eval(() => document.getElementById('oral-card').scrollIntoView({ block: 'start' }));
  await h.screenshot('review-oral', 'sample review: oral check-in questions');
  await h.click('#tab-brainstorm');
  await h.eval(() => document.getElementById('stage-card').scrollIntoView({ block: 'start' }));
  await h.screenshot('review-brainstorm', 'sample review: the board as submitted, breakdown and structure check');
  await h.click('#tab-outline');
  await h.eval(() => document.getElementById('stage-card').scrollIntoView({ block: 'start' }));
  await h.screenshot('review-outline', 'sample review: the outline with kinds, sources and structure parts');
  await h.eval(() => document.getElementById('sources-card').scrollIntoView({ block: 'start' }));
  await h.screenshot('review-sources', 'sample review: sources used');
  await h.click('#tab-diff');
  await h.eval(() => document.getElementById('stage-card').scrollIntoView({ block: 'start' }));
  await h.screenshot('review-diff', 'sample review: draft to final diff');
  await h.click('#tab-final');
  await h.click('#hl-toggle');
  h.expect((await h.locator('#stage-view .pv-p, #stage-view .pv-b').count()) > 0, 'highlights show pasted text and the fast burst');
  await h.eval(() => document.getElementById('stage-card').scrollIntoView({ block: 'start' }));
  await h.screenshot('review-highlight', 'sample review: where the text came from');
  await h.eval(() => document.getElementById('log-card').scrollIntoView({ block: 'start' }));
  await h.screenshot('review-log', 'sample review: paste log and what the student was told');
  await page.goto(back);
  await page.waitForTimeout(1500);
};

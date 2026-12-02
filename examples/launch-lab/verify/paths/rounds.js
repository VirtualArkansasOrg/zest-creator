// Every round: work out the angle from the range formula, type it, lock it in
// with Enter and launch; then submit from the results screen.
// options.miss: a round number to aim 6 degrees off (single-fault test).
// options.practice: also fire one practice shot per round.
module.exports = async function (page, h) {
  const rounds = Number((await h.text('#roundsNum')).trim());
  h.expect(rounds > 0, 'rounds shown', rounds);
  // Resuming saved work: carry on from the round and step it was left at.
  const startRound = h.options.resume ? Number(/Round (\d+)/i.exec(await h.text('#roundLabel'))[1]) : 1;
  for (let r = startRound; r <= rounds; r++) {
    if (h.options.resume && r === startRound) {
      const label = (await h.text('#primaryBtn')).trim();
      if (/Next target|See results/.test(label)) { await h.click('#primaryBtn'); continue; }
      if (/Launch/.test(label)) {
        await h.click('#primaryBtn');
        await h.frame().locator('#primaryBtn').filter({ hasText: /Next target|See results/ }).waitFor({ timeout: 15000 });
        await h.click('#primaryBtn');
        continue;
      }
    }
    const target = parseFloat(await h.text('#targetText'));
    const v = parseFloat(await h.text('#speedText'));
    let angle = 0.5 * Math.asin(target * 9.8 / (v * v)) * 180 / Math.PI;
    if (h.options.miss === r) angle += 6;
    await h.click('#angleNum', { clickCount: 3 });
    await h.press('Control+A');
    await h.type(angle.toFixed(1));
    await h.press('Enter');
    await h.locator('#primaryBtn', { hasText: 'Launch' }).waitFor();
    if (r === 1) await h.checkpoint('locked');
    await h.click('#primaryBtn');
    await h.frame().locator('#primaryBtn').filter({ hasText: /Next target|See results/ }).waitFor({ timeout: 15000 });
    if (r === 2) await h.checkpoint('landed');
    if (h.options.practice) {
      await h.click('#secondaryBtn');
      await h.frame().locator('#primaryBtn').filter({ hasText: /Next target|See results/ }).waitFor({ timeout: 15000 });
    }
    await h.click('#primaryBtn');
  }
  await h.waitFor('#submitBtn');
  await h.checkpoint('results');
  await h.submit(() => h.click('#submitBtn'));
};

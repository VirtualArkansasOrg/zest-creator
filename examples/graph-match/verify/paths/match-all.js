// Match every graph with the keyboard: focus each unlocked slider and press
// the arrow keys until it reaches the target, then Check and go on. The targets
// are the package's default list (assessment.json), as a student sees them with
// the default "Which graphs" setting. options.hintOn: a graph number (1-based)
// where the student takes the hint first (1 point instead of 2).
const config = require('../../assessment.json');
module.exports = async function (page, h) {
  if (await h.locator('#btn-start').isVisible()) await h.click('#btn-start');
  const list = config.challenges;
  // options.resume: carry on from the graph the saved work was on.
  const from = h.options.resume && !(await h.locator('#btn-submit').isVisible()) ? Number(/Graph (\d+)/.exec(await h.text('#kicker'))[1]) - 1 : (h.options.resume ? list.length : 0);
  for (let i = from; i < list.length; i++) {
    const ch = list[i];
    if (await h.locator('#btn-next').isVisible()) { await h.click('#btn-next'); await h.sleep(300); continue; }
    if (h.options.hintOn === i + 1) { await h.click('#btn-hint'); await h.sleep(300); }
    for (const p of ['a', 'h', 'k']) {
      const slider = h.locator(`#r-${p}`);
      if (await slider.isDisabled()) continue;
      await slider.focus();
      for (let n = 0; n < 40; n++) {
        const v = parseFloat(await slider.inputValue());
        if (Math.abs(v - ch[p]) < 1e-9) break;
        await h.press(v < ch[p] ? 'ArrowRight' : 'ArrowLeft');
      }
    }
    if (i === 1) await h.checkpoint('matching');
    await h.click('#btn-check');
    await h.locator('#btn-next').waitFor({ timeout: 5000 });
    if (i === 1) await h.checkpoint('matched');
    // Next is ignored while the match animation plays; press until it moves on.
    for (let n = 0; n < 20; n++) {
      await h.click('#btn-next');
      await h.sleep(250);
      const moved = i === list.length - 1 ? await h.locator('#btn-submit').isVisible() : (await h.text('#kicker')).includes(`${i + 2} of`);
      if (moved) break;
    }
  }
  await h.waitFor('#btn-submit');
  await h.checkpoint('results');
  await h.submit(() => h.click('#btn-submit'));
};

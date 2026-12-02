// Open all four locks with real taps: spin the year and word wheels, pick the
// insignia, order the timeline cards. The zest submits by itself when the door
// opens. options.hint: a lock id whose hint is used (two taps), costing 5 points.
// options.wrongFirst: try a wrong year once first (wrong tries cost nothing).
// options.resume: carry on from saved work (locks already open are left alone).
module.exports = async function (page, h) {
  if (await h.locator('#start-btn').isVisible()) await h.click('#start-btn');
  async function spin(target) {
    for (let i = 0; i < target.length; i++) {
      for (let n = 0; n < 12; n++) {
        if ((await h.text(`#win-${i} .wc`)).trim() === target[i]) break;
        await h.click(`[data-act="up"][data-i="${i}"]`);
      }
    }
  }
  async function hint(id) {
    if (h.options.hint !== id) return;
    await h.click('#hint-btn'); await h.click('#hint-btn');
  }
  async function select(id) { await h.click(`#chips [data-lock="${id}"]`); await h.sleep(200); }
  async function isOpen() { return h.locator('.open-banner').isVisible(); }
  async function tryOpen() {
    await h.click('[data-act="try"]');
    await h.frame().locator('.open-banner').waitFor({ timeout: 5000 });
    await h.sleep(400);
  }
  await select('l1');
  if (!(await isOpen())) {
    if (h.options.wrongFirst) { await spin('1863'); await h.click('[data-act="try"]'); await h.sleep(700); }
    await hint('l1'); await spin('1776'); await tryOpen();
  }
  await select('l2');
  if (!(await isOpen())) { await hint('l2'); await spin('WELFARE'); await h.checkpoint('word-lock'); await tryOpen(); }
  await select('l3');
  if (!(await isOpen())) { await hint('l3'); await h.click('[data-act="pick"][data-id="eagle"]'); await tryOpen(); }
  await select('l4');
  await hint('l4');
  await h.submit(async () => {
    // A resumed timeline may already have cards picked: tap only the missing ones, in order.
    for (const id of ['C', 'E', 'A', 'B', 'D']) {
      const card = h.locator(`[data-act="ord"][data-id="${id}"]`);
      if (!/picked/.test(await card.getAttribute('class'))) await card.click();
    }
    await h.checkpoint('timeline');
    await h.click('[data-act="try"]');
  }, { retry: () => h.click('#retry-btn') });
};

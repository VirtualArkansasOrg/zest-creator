// The other kind sets (saved in the settings editor): each legend, for screenshots.
const L = require('./lib');
const base = require('../../assessment.json');
module.exports = async function (page, h) {
  for (const p of ['narrative', 'informative', 'literary']) {
    const cfg = JSON.parse(JSON.stringify(base)); cfg.categories.preset = p;
    await page.evaluate(([key, c]) => { const s = JSON.parse(localStorage.getItem(key) || '{}'); s.configOverride = c; s.state = null; localStorage.setItem(key, JSON.stringify(s)); }, ['zest-harness:writing-studio', cfg]);
    await page.goto(page.url().replace('fresh=1', 'fresh=0'));
    await page.waitForTimeout(1800);
    await L.begin(h);
    await L.stage(h, 'brainstorm');
    await L.addNotes(h, ['An idea']);
    const id = (await L.noteIds(h))[0];
    await h.click(`#note-${id} [data-act="kind"]`);
    const names = await h.eval(() => Array.prototype.map.call(document.querySelectorAll('#pop .pi'), b => b.getAttribute('data-v')));
    h.expect(names.length > 6, p + ': the kind menu has the ' + p + ' kinds', names.join());
    await h.screenshot('legend-' + p, p + ' kinds: legend and menu with hints');
    await h.press('Escape');
  }
  await L.stage(h, 'draft'); await L.field(h, 'dr'); await h.type('A short start.', { delay: 10 });
  await L.submit(h);
};

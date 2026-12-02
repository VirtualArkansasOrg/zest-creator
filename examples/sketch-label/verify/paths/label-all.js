// Label the cell with real pointer input: for each part, drag an arrow and
// tap-to-place a typed label; one freehand pen stroke; Undo/Redo once; then
// the explanation and a two-tap submit. options.skip: a part to leave out.
const PARTS = ['cell wall', 'cell membrane', 'nucleus', 'chloroplast', 'vacuole', 'mitochondrion'];
module.exports = async function (page, h) {
  const box = await h.locator('#board').boundingBox();
  const s = Math.min(box.width / 800, box.height / 600);
  const ox = box.x + (box.width - 800 * s) / 2, oy = box.y + (box.height - 600 * s) / 2;
  const at = (x, y) => [ox + x * s, oy + y * s];   // viewBox (800x600) -> screen
  async function drag(from, to) {
    const a = at(...from), b = at(...to);
    await page.mouse.move(a[0], a[1]); await page.mouse.down();
    await page.mouse.move(b[0], b[1], { steps: 8 }); await page.mouse.up();
  }
  const parts = PARTS.filter(p => p !== h.options.skip);
  for (let i = 0; i < parts.length; i++) {
    const y = 70 + i * 85;
    await h.click('[data-tool="arrow"]');
    await drag([700, y], [560, y + 20]);
    await h.click('[data-tool="label"]');
    const p = at(640, y - 18);
    await page.mouse.click(p[0], p[1]);
    await h.waitFor('#lb-input');
    await h.click('#lb-input');
    await h.type(parts[i]);
    await h.click('#lb-ok');
    if (i === 2) await h.checkpoint('labelling');
  }
  await h.click('[data-tool="pen"]');
  await h.click('[data-color="1"]');
  await drag([300, 300], [340, 330]);
  await h.click('#undo');
  await h.click('#redo');
  await h.click('#answer');
  await h.type('The chloroplast uses light energy to make sugar (glucose) by photosynthesis.', { delay: 5 });
  await h.checkpoint('labelled');
  await h.submit(async () => { await h.click('#submit'); await h.click('#submit'); }, { retry: () => h.click('#submit') });
  if (h.mode === 'live') await h.frame().locator('#result-title', { hasText: 'Submitted' }).waitFor({ timeout: 5000 });
};

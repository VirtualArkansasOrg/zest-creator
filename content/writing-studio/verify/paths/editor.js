// The teacher's settings editor: change the title, the paste mode and the
// draft minimum; save; a student launch gets them; Reset to default deletes.
module.exports = async function (page, h) {
  await h.waitFor('#f-title');
  h.expect((await h.value('#f-title')).length > 0, 'the default config is loaded into the form', await h.value('#f-title'));
  h.expect((await h.value('#f-instructions')).length > 50, 'the instructions are loaded');
  await h.click('#f-title', { clickCount: 3 });
  await h.press('Control+A');
  await h.type('Period 3: Should high schools start later?');
  await h.select('#f-paste-mode', 'block');
  await h.click('#f-min-draft', { clickCount: 3 });
  await h.press('Control+A');
  await h.type('300');
  await h.screenshot('editor-filled', 'settings editor with changes');
  await h.click('#btn-save');
  await h.frame().locator('#status', { hasText: 'Saved' }).waitFor({ timeout: 5000 });
  const rec = await page.evaluate(() => window.__zest);
  const c = rec.lastConfig || {};
  h.expect(rec.configSaves === 1 && c.title === 'Period 3: Should high schools start later?', 'Zest.saveConfig sent the new title', JSON.stringify(c.title));
  h.expect(c.paste && c.paste.mode === 'block' && c.stages && c.stages.draft && c.stages.draft.minWords === 300, 'paste mode and draft minimum saved', JSON.stringify([c.paste, c.stages && c.stages.draft]));
  h.expect(Array.isArray(c.sources) && c.sources.length === 2 && Array.isArray(c.reflectionQuestions), 'sources and questions round-trip');

  const slug = new URL(page.url()).searchParams.get('zest');
  await page.goto(page.url().replace('/harness/editor.html', '/harness/embed.html').replace('fresh=1', 'fresh=0'));
  await page.waitForTimeout(2200);
  const student = page.frames().find(f => f.url().includes(`/content/${slug}/index.html`));
  const text = student ? await student.evaluate(() => document.body.innerText) : '';
  h.expect(text.includes('Period 3'), 'the student page shows the saved title');
  h.expect(/Pasting from outside is turned off/.test(text), 'the student page uses the saved paste mode');
  h.expect(/300 words/.test(text), 'the student page uses the saved draft minimum');

  await page.goto(page.url().replace('/harness/embed.html', '/harness/editor.html'));
  await page.waitForTimeout(1500);
  const ed = page.frames().find(f => f.url().includes(`/content/${slug}/editor.html`));
  await ed.locator('#btn-reset').click();
  await ed.locator('#btn-reset').click();
  await ed.locator('#status', { hasText: 'Students get the default' }).waitFor({ timeout: 5000 });
  h.expect((await page.evaluate(() => window.__zest.configDeletes)) === 1, 'Reset to default deletes the saved config (Zest.deleteConfig)');
};

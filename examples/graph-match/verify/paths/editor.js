// The teacher's settings editor: rename the activity and save; a student launch
// then gets the saved config (the harness keeps it like the server's config
// cascade); Reset to default (two clicks) deletes it again.
module.exports = async function (page, h) {
  await h.waitFor('#f-title');
  h.expect((await h.value('#f-title')).length > 0, 'the default config is loaded into the form', await h.value('#f-title'));
  await h.click('#f-title', { clickCount: 3 });
  await h.press('Control+A');
  await h.type('Graph Match: Period 3');
  await h.click('#btn-save');
  await h.frame().locator('#status', { hasText: 'Saved' }).waitFor({ timeout: 5000 });
  const rec = await page.evaluate(() => window.__zest);
  h.expect(rec.configSaves === 1 && rec.lastConfig && rec.lastConfig.title === 'Graph Match: Period 3', 'Zest.saveConfig sent the new title', JSON.stringify(rec.lastConfig && rec.lastConfig.title));
  await h.screenshot('editor-saved', 'settings editor after saving');

  // A student launch uses the saved config.
  const slug = new URL(page.url()).searchParams.get('zest');
  await page.goto(page.url().replace('/harness/editor.html', '/harness/embed.html').replace('fresh=1', 'fresh=0'));
  await page.waitForTimeout(2000);
  const student = page.frames().find(f => f.url().includes(`/content/${slug}/index.html`));
  const ctx = await page.evaluate(() => window.__zest.assessmentConfig);
  h.expect(ctx && ctx.title === 'Graph Match: Period 3', 'the student launch carries the saved config', JSON.stringify(ctx && ctx.title));
  h.expect(student && (await student.evaluate(() => document.body.innerText)).includes('Period 3'), 'the student page shows the saved title');

  // Reset to default.
  await page.goto(page.url().replace('/harness/embed.html', '/harness/editor.html'));
  await page.waitForTimeout(1500);
  const ed = page.frames().find(f => f.url().includes(`/content/${slug}/editor.html`));
  await ed.locator('#btn-reset').click();
  await ed.locator('#btn-reset').click();
  await ed.locator('#status', { hasText: 'Students get the default' }).waitFor({ timeout: 5000 });
  h.expect((await page.evaluate(() => window.__zest.configDeletes)) === 1, 'Reset to default deletes the saved config (Zest.deleteConfig)');
};

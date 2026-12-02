// Launch at the angles in options.angles (default: the low angle from the
// range formula), then submit. The recorded run fired 30 then 22.4 degrees.
module.exports = async function (page, h) {
  const angles = h.options.angles || [0.5 * Math.asin(45 * 9.8 / (25 * 25)) * 180 / Math.PI];
  for (const a of angles) {
    await h.click('#angle', { clickCount: 3 });
    await h.press('Control+A');
    await h.type(Number(a).toFixed(1));
    await h.press('Enter');
    await h.sleep(2300);   // the flight animation takes 1.8 s
  }
  await h.waitFor('#submit-btn');
  await h.checkpoint('hit');
  await h.submit(() => h.click('#submit-btn'));
  await h.sleep(300);
  h.expect(/Submitted/.test(await h.text('#submit-msg') + await h.text('#result-card')), 'says it was submitted');
};

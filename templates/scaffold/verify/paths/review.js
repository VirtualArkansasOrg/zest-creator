// review.html: the replay ends exactly on the submitted answers (no mismatch
// warning), and scrubbing to the first step shows the first change.
module.exports = async function (page, h) {
  if (h.options.crafted) return;
  h.expect(!(await h.locator('#mismatch').isVisible()), 'the replay ends on the submitted answers');
  await h.locator('#scrub').fill('0');
  h.expect((await h.text('#caption')).includes('Chose'), 'scrubbing to the start shows the first step', await h.text('#caption'));
};

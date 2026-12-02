// Rounds saved by an earlier version: the hits so far are kept, and the
// student carries on from the same round and submits.
const rounds = require('./rounds');
module.exports = async function (page, h) {
  const st = h.options.fixture.state || {};
  const hits = (st.rounds || []).filter(r => r.hit).length;
  h.expect(Number(await h.text('#hitsNum')) === hits, `the ${hits} hit(s) so far are kept`, await h.text('#hitsNum'));
  if (await h.locator('#submitBtn').isVisible()) { await h.submit(() => h.click('#submitBtn')); return; }
  h.options.resume = true;
  await rounds(page, h);
};

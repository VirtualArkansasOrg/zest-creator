// Work saved by an earlier version opened in this one: every box is back as
// saved, and the student can finish (resume the genuine path) and submit.
const genuine = require('./genuine');
module.exports = async function (page, h) {
  const st = h.options.fixture.state || {};
  const f = st.fields || {};
  for (const id of Object.keys(f)) {
    if (!(await h.locator('#f-' + id).count())) continue;
    h.expect((await h.value('#f-' + id)) === f[id], `box ${id} is kept`, `${(await h.value('#f-' + id)).length} vs ${String(f[id]).length} characters`);
  }
  h.expect((await h.locator('#board .note').count()) === (st.notes || []).length, 'every sticky note is back', (st.notes || []).length);
  h.options.resume = true;
  await genuine(page, h);
};

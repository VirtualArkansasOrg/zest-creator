// Locks opened with an earlier version stay open; the student opens the rest.
const escape = require('./escape');
module.exports = async function (page, h) {
  const st = h.options.fixture.state || {};
  const open = Object.keys(st.locks || {}).filter(k => st.locks[k] && st.locks[k].open).length;
  h.expect((await h.text('#opencount')).includes(String(open)), `the ${open} open lock(s) are kept`, await h.text('#opencount'));
  h.options.resume = true;
  await escape(page, h);
};

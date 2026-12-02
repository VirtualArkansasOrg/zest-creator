// Graphs matched with an earlier version stay matched; the student finishes the rest.
const matchAll = require('./match-all');
module.exports = async function (page, h) {
  const st = h.options.fixture.state || {};
  const done = (st.items || []).filter(it => it && it.status === 'matched').length;
  const dots = await h.eval(() => document.querySelectorAll('#dots .matched, #dots .hinted').length);
  h.expect(dots === done, `the ${done} matched graph(s) are kept`, `dots marked: ${dots}`);
  h.options.resume = true;
  await matchAll(page, h);
};

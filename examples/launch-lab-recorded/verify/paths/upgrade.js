// Launches saved by an earlier version are still there; the student can submit.
module.exports = async function (page, h) {
  const st = h.options.fixture.state || {};
  const n = (st.attempts || []).length;
  h.expect(n === 0 || (await h.value('#angle')) === String(st.attempts[n - 1].angle), 'the last launch angle is back in the box');
  await h.waitFor('#submit-btn');
  await h.submit(() => h.click('#submit-btn'));
};

// Answer all three questions with real clicks and submit. options.fault: a
// question id to answer wrongly (single-fault test).
module.exports = async function (page, h) {
  const right = { q1: 'b', q2: 'b', q3: 'c' };
  for (const q of Object.keys(right)) {
    const value = h.options.fault === q ? 'a' : right[q];
    await h.click(`input[name="${q}"][value="${value}"]`);
  }
  await h.checkpoint('answered');
  await h.submit(() => h.click('#submit-btn'));
  h.expect((await h.text('#result')).includes('Score submitted'), 'result message shown', await h.text('#result'));
};

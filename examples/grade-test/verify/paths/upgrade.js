// Answers saved by an earlier version are ticked again, and the quiz can be submitted.
module.exports = async function (page, h) {
  const answers = (h.options.fixture.state || {}).answers || {};
  for (const q of Object.keys(answers)) {
    if (!answers[q]) continue;
    h.expect(await h.locator(`input[name="${q}"][value="${answers[q]}"]`).isChecked(), `${q} is still answered ${answers[q]}`);
  }
  await h.submit(() => h.click('#submit-btn'));
};

// The sample task done the way a student would: click an answer, type the
// explanation, submit with two clicks. options.fault names one check to fail.
module.exports = async function (page, h) {
  await h.click(`input[name="choice"][value="${h.options.fault === 'choice' ? 'a' : 'b'}"]`);
  await h.checkpoint('chosen');
  await h.click('#answer');
  await h.type(h.options.fault === 'because'
    ? 'Plants take in carbon dioxide and use light to make sugar.'
    : 'Plants take in carbon dioxide because they use it to make sugar.');
  await h.submit(async () => { await h.click('#submit'); await h.click('#submit'); }, { retry: () => h.click('#submit') });
  if (h.mode === 'live') h.expect((await h.text('#r-title')) === 'Submitted', 'the result says Submitted', await h.text('#r-title'));
};

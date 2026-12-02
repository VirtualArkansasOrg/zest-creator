// A drawing saved by an earlier version: the marks come back (the drawing
// log replays to the same labels), the answer is kept, and the student can
// finish and submit.
module.exports = async function (page, h) {
  const st = h.options.fixture.state || {};
  h.expect((await h.value('#answer')) === (st.answer || ''), 'the written answer is kept');
  const marks = await h.eval(() => document.querySelectorAll('#ink > *, #overlay > *').length);
  h.expect(marks > 0, 'the saved drawing is back on the board', `${marks} marks`);
  const labelled = Number((/(\d+)\s*\/\s*\d+/.exec(await h.text('#count')) || [])[1] || 0);
  h.expect(labelled > 0, 'the labelled parts are counted again', await h.text('#count'));
  if (!(await h.value('#answer')).trim()) { await h.click('#answer'); await h.type('Chloroplasts make sugar from light by photosynthesis.', { delay: 3 }); }
  await h.submit(async () => { await h.click('#submit'); await h.click('#submit'); }, { retry: () => h.click('#submit') });
};

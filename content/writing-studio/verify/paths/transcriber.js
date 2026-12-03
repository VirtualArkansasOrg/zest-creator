// A student who reads from another screen: starts normally, leaves the page
// for 6 s, comes back and types three finished sentences at an even, fast
// rhythm with no corrections. Expect the away-then-burst flag (and only that).
const L = require('./lib');
module.exports = async function (page, h) {
  await L.begin(h);
  await L.stage(h, 'brainstorm');
  await L.addNotes(h, ['Start later', 'Teens need sleep']);
  await L.stage(h, 'outline');
  await L.stage(h, 'draft');
  await L.field(h, 'dr');
  await L.humanType(h, 'Schools should start later in the morning.', { seed: 21 });
  await L.leavePage(h, 6000);
  await h.sleep(1200);
  await L.steadyType(h, ' Research shows that adolescents experience a natural shift in their circadian rhythms, which makes it difficult for them to fall asleep before eleven at night. Early start times therefore deprive students of essential rest. Consequently, many districts have reconsidered their schedules.');
  await h.checkpoint('burst');
  await L.submit(h);
  const sub = await h.getSubmission();
  const f = sub && sub.artifacts && sub.artifacts.flags && sub.artifacts.flags[0];
  h.expect(f && /Back after/.test(f.caption || '') && f.f === 'dr', 'the flag says what happened and where', f && f.caption);
};

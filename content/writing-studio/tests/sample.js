// The "Avery Student" sample shown by review.html in preview: a genuine essay
// process (typed with the average-student rhythm from sim.js) with one episode
// worth a conversation: two minutes away, then an outside paste of one
// sentence and 46 words typed steadily with no planning pauses. build.js embeds
// the result; it doubles as documentation of the submission format.
'use strict';
const C = require('../src/core.js');
const sim = require('./sim.js');

const T = {
  bs: "- I'm always tired in first period\n- bus comes at 6:40\n- teens body clock (Source A)\n- Seattle changed times (Source B)\n- sports and jobs could be a problem\n- my little brother needs to get picked up",
  pts: [['Teens cannot fall asleep early', 'Source A: body clock shifts, need 8 to 10 hours'], ['A later start helps attendance', 'Source B: Seattle students slept 30 min more'], ['Bus and sports problems can be fixed', 'change routes, move practice later']],
  p1: 'Every morning my alarm goes off at 5:45 so I can catch the bus at 6:40. By the time first period starts I can barely keep my eyes open, and I am not the only one. Our high school should start at 8:30 because students would be healthier and would learn more.',
  p2: 'The main reason is sleep. Teenagers are not just lazy. According to Source A, during puberty the body clock shifts later, so most teens do not feel tired until around 11 p.m. If we have to get up before six, there is no way to get the 8 to 10 hours that experts recommend.',
  paste: ' Chronic sleep deprivation in adolescents has been associated with impaired memory consolidation and reduced academic performance.',
  burst: ' Furthermore, adolescents who obtain adequate sleep demonstrate improved emotional regulation and decision-making. Later start times would therefore support not only academic achievement but also the overall well-being of students. Schools have a responsibility to align their schedules with the biological needs of the young people they serve.',
  p3: 'Some people will say that a later start would mess up buses and sports. Those are real problems. But Source B shows that a whole district in Seattle made the change, and students there slept about half an hour more. If they can do it, we can too. Coaches could move practice a little later and the district could change bus routes.',
  p4: 'Starting school at 8:30 would not fix everything, but it would help students be awake for their own education.',
  r1: 'The hardest part was the paragraph about buses and sports because I had to explain the other side without making my argument sound weak.',
  r2: 'I changed some words that sounded too casual, like mess up, and I added a sentence to my conclusion asking the school board to try it.',
};

function build() {
  const w = new sim.Writer('average', 31);
  const P = sim.PROFILES.average;
  const day = Date.UTC(2026, 10, 16, 14, 5);
  w.rec.event({ k: 's', t: 0, at: new Date(day).toISOString() });
  w.wait(14000); w.rec.event({ k: 'ack', t: w.t });
  w.kinds('argument');
  w.stage('brainstorm');
  const n = {};
  n.claim = w.note('Our school should start at 8:30', 'claim');
  n.r1 = w.note("Teens can't fall asleep early", 'reason');
  n.s1 = w.note('Teens need 8 to 10 hours of sleep', 'stat', { src: 't0', link: n.r1 });
  n.i1 = w.note("If the alarm is at 5:45 there's no way to get 8 hours", 'insight', { link: n.s1 });
  n.r2 = w.note('A later start helps attendance', 'reason');
  n.s2 = w.note('Seattle students slept about 30 minutes more', 'stat', { src: 't1', link: n.r2 });
  w.wait(2000); w.rec.event({ k: 'sa', t: w.t, id: 'm1' }); w.field('m1a'); w.type('Ms. Lopez, school nurse (interview)', { noAway: true }); w.field('m1b'); w.type('talked on Nov. 12', { noAway: true });
  n.q1 = w.note('Kids come to my office exhausted every morning', 'quote', { src: 'm1', link: n.r2 });
  w.rec.event({ k: 'nq', t: w.t, id: n.q1, q: 'q' });
  n.o1 = w.note('Buses and sports would be harder', 'other');
  n.a1 = w.note('Change bus routes and move practice later', 'answer', { link: n.o1 });
  n.w1 = w.note('Ask the school board to try it for one year', 'wrap');
  n.qq = w.note('How much would new bus routes cost?', 'question');
  n.h = w.note('My alarm goes off at 5:45', 'hook');
  w.stage('outline'); w.buildOutline();
  const cfg0 = C.resolveConfig(require('../assessment.json'), {});
  const sg = C.suggestOutline(w.doc, cfg0, w.seqO);
  w.wait(6000); w.rec.event({ k: 'og', t: w.t, ord: sg.ord, del: sg.del, th: sg.th }); w.seqO = sg.next;
  // give the introduction heading words of its own
  w.stage('draft'); w.field('dr');
  w.type(T.p1, { noAway: true }); w.key('\n'); w.wait(300); w.key('\n'); w.wait(6000);
  w.type(T.p2, { noAway: true });
  // the episode: away for two minutes, back, paste a sentence, then a steady burst
  w.away(128000); w.wait(9000);
  w.paste(T.paste);
  w.wait(1800);
  w.P = sim.PROFILES.transcriber;
  w.type(T.burst, { steady: true });
  w.P = P;
  w.wait(12000); w.key('\n'); w.wait(200); w.key('\n'); w.wait(5000);
  w.type(T.p3, { noAway: true }); w.key('\n'); w.wait(200); w.key('\n'); w.wait(7000);
  w.type(T.p4, { noAway: true });
  // next day: revise and reflect
  w.wait(3000);
  w.rec.event({ k: 's', t: w.t + 1000, at: new Date(day + 86400000).toISOString() }); w.wait(1000);
  w.stage('revise'); w.seed(); w.field('fi');
  const fi = () => w.doc.fields.fi;
  function replace(find, by) {   // select a phrase and type over it
    const at = fi().indexOf(find); if (at < 0) throw new Error('sample: not found ' + find);
    w.wait(4000); w.rec.edit('fi', w.t, at, find.length, '', 'del'); w.caret.fi = at; w.wait(900); w.type(by, { noAway: true });
  }
  replace('mess up', 'cause problems for');
  replace('Teenagers are not just lazy.', 'Teenagers are not just being lazy when they are tired.');
  w.caret.fi = fi().length; w.wait(5000); w.key(' '); w.wait(400);
  w.type('I think the school board should try it for one year and see what happens.', { noAway: true });
  w.stage('reflect'); w.field('r1'); w.type(T.r1, { noAway: true }); w.field('r2'); w.type(T.r2, { noAway: true });
  return w;
}

function sample() {
  const w = build();
  const cfg = C.resolveConfig(require('../assessment.json'), {});
  const art = C.makeArtifacts({ cfg, doc: w.doc, log: w.log, seeded: true, outlinePoints: 3, ack: 14000, version: '1.0.0', submittedAt: '2026-11-17T15:02:00.000Z' });
  return { userName: 'Avery Student', submittedAt: '2026-11-17T15:02:00.000Z', score: null, maxScore: null, artifacts: art };
}
module.exports = { sample, build, T };
if (require.main === module) {
  const s = sample();
  console.log(JSON.stringify({ bytes: JSON.stringify(s).length, flags: s.artifacts.flagKinds, captions: s.artifacts.flags.map(f => f.caption), stats: { typed: s.artifacts.stats.typedChars, pasted: s.artifacts.stats.pastedChars, share: s.artifacts.stats.pasteShare, active: s.artifacts.stats.activeMs, sessions: s.artifacts.stats.sessions }, checks: s.artifacts.checks.filter(c => !c.pass).map(c => c.id), words: s.artifacts.finalWords, oral: s.artifacts.oral.map(q => q.q) }, null, 1));
}

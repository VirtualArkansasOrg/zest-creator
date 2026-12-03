// pasteMode allow: a 400-character outside paste is accepted and recorded;
// the meter shows the share without a limit; the big-insert flag is raised.
const L = require('./lib');
const P = 'Later school start times are associated with longer sleep duration, improved attendance, fewer tardies, and better academic performance among adolescents, according to numerous studies. ';
module.exports = async function (page, h) {
  await L.begin(h);
  await L.stage(h, 'draft');
  await L.field(h, 'dr');
  await h.type('I think school should start later. Here is what I found when I looked it up for this essay:', { delay: 20 });
  await h.press('Enter');
  const text = (P + P + P).slice(0, 400);
  await L.paste(h, 'dr', text);
  h.expect((await h.value('#f-dr')).endsWith(text), 'the paste was accepted');
  const m = (await h.text('#meter')).trim();
  h.expect(/^Pasted: 400 characters \(\d+% of your writing\)$/.test(m), 'the meter shows the share and no limit', m);
  await h.checkpoint('pasted');
  await L.submit(h);
};

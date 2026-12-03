// Flag rates on simulated writers (node tests/tune.js). Used to set the
// thresholds in src/core.js; the numbers go in NOTES.md.
'use strict';
const C = require('../src/core.js');
const sim = require('./sim.js');
const cfg = C.resolveConfig({ stages: { revise: { on: false } } }, {});
const N = +process.argv[2] || 40;
function rate(name, make) {
  const kinds = {}; let any = 0, ms = 0;
  for (let s = 1; s <= N; s++) {
    const w = make(s);
    const t = Date.now(); const a = C.analyze(w.log, cfg); ms += Date.now() - t;
    if (a.flags.length) any++;
    for (const k of a.kinds) kinds[k] = (kinds[k] || 0) + 1;
  }
  console.log(name.padEnd(34), 'flagged', String(any).padStart(3), '/', N, JSON.stringify(kinds), (ms / N).toFixed(0) + ' ms');
}
for (const p of ['average', 'fast', 'slow', 'composer']) rate('genuine ' + p + ' (400 words)', (s) => sim.writeEssay(p, s, 400).w);
rate('transcriber (120 words)', (s) => sim.transcribe(s, 120));
rate('fast transcriber (120 words)', (s) => sim.transcribe(s, 120, { profile: 'fast-transcriber' }));
rate('away then transcribe (120 words)', (s) => sim.transcribe(s, 120, { awayFirst: true }));
rate('away-burst inside genuine (average)', (s) => sim.awayBurst(s));
rate('away-burst inside genuine (fast)', (s) => sim.awayBurst(s, { genuine: 'fast' }));

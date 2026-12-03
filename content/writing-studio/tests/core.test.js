// Unit tests for the Writing Studio core (node tests/core.test.js). Not packaged.
'use strict';
const C = require('../src/core.js');
const sim = require('./sim.js');
let pass = 0, fail = 0;
function ok(c, m, d) { if (c) pass++; else { fail++; console.log('  FAIL ' + m + (d !== undefined ? ' (' + d + ')' : '')); } }
function eq(a, b, m) { const x = JSON.stringify(a), y = JSON.stringify(b); ok(x === y, m, 'got ' + x.slice(0, 200) + ', want ' + y.slice(0, 200)); }

// ---- encodings
eq(C.decGaps([0, 10, 150, 610, 620, 99999, 3600000].map(C.encGap).join('')), [0, 10, 150, 610, 620, 100000, 3600000], 'gap encoding round trip (10 ms units)');
eq(C.unrle(C.rle('tttppqttt')), 'tttppqttt', 'provenance RLE round trip');
eq(C.rle(''), '', 'empty RLE');

// ---- recording and exact replay (random editing)
(function () {
  const r = sim.rng(5);
  for (let round = 0; round < 30; round++) {
    const log = [], doc = C.emptyDoc(), rec = new C.Recorder(log, doc);
    let t = 0;
    rec.event({ k: 'ki', t: 0, cats: C.presetKinds('argument') });
    let nN = 0, nO = 0;
    const fields = ['dr', 'th', 'fi'];
    for (let step = 0; step < 400; step++) {
      t += 50 + r() * 3000;
      const live = fields.filter(x => C.has(doc.fields, x));
      const f = live[Math.floor(r() * live.length)], len = doc.fields[f].length, p = Math.floor(r() * (len + 1)), x = r();
      if (x < 0.6) rec.key(f, p, 'abc .\n'.charAt(Math.floor(r() * 6)), t);
      else if (x < 0.75) rec.key(f, p, '\b', t);
      else if (x < 0.85) { const n = Math.min(len - p, Math.floor(r() * 5)); rec.edit(f, t, p, n, 'PASTE'.slice(0, Math.floor(r() * 5)), 'paste'); }
      else if (x < 0.9) { const n = Math.min(len - p, Math.floor(r() * 5)); rec.edit(f, t, p, n, 'mv', 'move', 'pt'); }
      else if (x < 0.95) rec.event({ k: 'a', t }), rec.event({ k: 'b', t: t + 6000, ms: 6000 });
      else if (f === 'fi') rec.event({ k: 'c', t, f: 'fi', from: 'dr' });
      // structure: notes, kinds, sources, links, the outline
      const y = r();
      if (y < 0.08) { nN++; rec.event({ k: 'na', t, id: 'n' + nN, at: Math.floor(r() * (doc.notes.length + 1)), cat: ['reason', 'stat', 'quote', null][nN % 4] }); fields.push('n' + nN); }
      else if (y < 0.1 && doc.notes.length) rec.event({ k: 'nm', t, id: doc.notes[Math.floor(r() * doc.notes.length)].id, to: Math.floor(r() * doc.notes.length) });
      else if (y < 0.11 && doc.notes.length) rec.event({ k: 'ns', t, id: doc.notes[0].id, src: r() < 0.5 ? 't0' : null });
      else if (y < 0.12 && doc.notes.length > 2) { const gone = doc.notes[Math.floor(r() * doc.notes.length)].id; rec.event({ k: 'nd', t, id: gone }); fields.splice(fields.indexOf(gone), 1); }
      else if (y < 0.14) { const items = []; for (const n of doc.notes) if (!doc.used[n.id]) { nO++; items.push(['o' + nO, n.id]); fields.push('o' + nO); } rec.event({ k: 'ob', t, items, nw: true }); }
      else if (y < 0.16 && doc.outline.length) rec.event({ k: 'ol', t, id: doc.outline[Math.floor(r() * doc.outline.length)].id, lv: 1 + Math.floor(r() * 3) });
      else if (y < 0.17 && doc.outline.length) rec.event({ k: 'om', t, id: doc.outline[Math.floor(r() * doc.outline.length)].id, to: Math.floor(r() * doc.outline.length) });
      else if (y < 0.18 && doc.outline.length > 1) { const sg = C.suggestOutline(doc, C.resolveConfig({}, {}), nO); for (const o of sg.ord) if (o[2]) fields.push(o[0]); nO = sg.next; rec.event({ k: 'og', t, ord: sg.ord, del: sg.del, th: sg.th }); for (const d of sg.del) if (!C.has(doc.fields, d)) fields.splice(fields.indexOf(d), 1); }
      else if (y < 0.19) rec.event({ k: 'kr', t, id: 'reason', name: 'Health <b>' + step });
      // keep typing in a run sometimes
      for (let j = 0; j < 5 && r() < 0.8 && C.has(doc.fields, f); j++) { t += 120; const q = doc.fields[f].length; rec.key(f, q, 'x', t); }
    }
    const back = C.replayAll(JSON.parse(JSON.stringify(log)));
    let same = true;
    if (JSON.stringify(C.cloneDoc(back)) !== JSON.stringify(C.cloneDoc(doc))) same = false;
    ok(same, 'replay of a random session (typing, pastes, notes, kinds, sources, outline, suggest) rebuilds every box, the board and the outline exactly (round ' + round + ')');
  }
})();
// typed run with backspaces past its start
(function () {
  const log = [], doc = C.emptyDoc(), rec = new C.Recorder(log, doc);
  rec.edit('dr', 0, 0, 0, 'Hello', 'paste');
  rec.key('dr', 5, '\b', 100); rec.key('dr', 4, '\b', 200); rec.key('dr', 3, 'p', 300); rec.key('dr', 4, '!', 400);
  eq(doc.fields.dr, 'Help!', 'backspace past the run start deletes earlier text');
  eq(doc.prov.dr, 'ppptt', 'provenance follows: pasted, then typed');
  eq(log.length, 2, 'the keys are one run');
  eq(C.replayAll(log).fields.dr, 'Help!', 'replay agrees');
  eq(C.runEffect(log[1], 2), { ins: '', tags: '', del: 2 }, 'partial run: first two keys');
})();
// textDiff picks the caret-consistent spot
eq(C.textDiff('aaa', 'aaaa', 2), { p: 1, n: 0, ins: 'a' }, 'diff with repeated letters uses the caret');
eq(C.textDiff('the cat', 'the hat', 5), { p: 4, n: 1, ins: 'h' }, 'diff of a replacement');
eq(C.textDiff('abc', 'abc', 3), { p: 3, n: 0, ins: '' }, 'no change');

// ---- configuration and precedence
(function () {
  let c = C.resolveConfig({}, {});
  eq([c.paste.mode, c.paste.modeFrom, c.paste.showMeter], ['limit', 'default', true], 'defaults: limit, meter on');
  c = C.resolveConfig({ paste: { mode: 'placement' } }, { pasteMode: 'block', showPasteMeter: false });
  eq([c.paste.mode, c.paste.modeFrom, c.paste.showMeter, c.paste.meterFrom], ['block', 'placement', false, 'placement'], 'placement parameters apply when the config says placement');
  c = C.resolveConfig({ paste: { mode: 'allow', showMeter: true } }, { pasteMode: 'block', showPasteMeter: false });
  eq([c.paste.mode, c.paste.modeFrom, c.paste.showMeter], ['allow', 'config', true], 'the config wins where it sets a value');
  c = C.resolveConfig({ stages: { draft: { on: false }, revise: { on: false } }, wordRange: { min: 500, max: 100 } }, {});
  ok(c.stages.draft.on, 'draft cannot be off together with revise');
  eq(c.wordRange.max, 500, 'max below min is raised to min');
  c = C.resolveConfig({ reflectionQuestions: ['', 'Q1', 'Q2', 'Q3', 'Q4'], sources: [{ title: 'A', text: 'x' }, {}, { text: 'y' }] }, {});
  eq(c.reflectionQuestions, ['Q1', 'Q2', 'Q3'], 'at most three non-empty questions');
  eq(c.sources.map(s => s.title), ['A', 'Source B'], 'empty sources are dropped, untitled ones named');
  const def = require('../assessment.json');
  c = C.resolveConfig(def, {});
  ok(c.sources.length === 2 && /start later/.test(c.title), 'the package default config resolves', c.title);
})();

// ---- paste accounting
(function () {
  const cfg = C.resolveConfig({}, {});
  eq(C.pasteVerdict(cfg, 0, 340, 25), '', 'a 25-character paste after 340 typed is within 10%');
  eq(C.pasteVerdict(cfg, 25, 340, 200), 'limit', 'a 200-character paste goes over 10%');
  eq(C.pasteVerdict(cfg, 0, 0, 5), 'limit', 'pasting before writing anything is over the limit');
  eq(C.meterText(cfg, 25, 341), 'Pasted: 25 characters (7% of your writing) · limit 10%', 'meter text');
  const capped = C.resolveConfig({ paste: { mode: 'limit', limitPercent: 100, limitChars: 50 } }, {});
  eq(C.pasteVerdict(capped, 40, 1000, 20), 'cap', 'the character cap');
  eq(C.meterText(capped, 40, 1000), 'Pasted: 40 characters (4% of your writing) · limit 50 characters', 'meter with only a cap');
  eq(C.pasteVerdict(C.resolveConfig({ paste: { mode: 'block' } }, {}), 0, 999, 1), 'block', 'block refuses everything');
  eq(C.pasteVerdict(C.resolveConfig({ paste: { mode: 'allow' } }, {}), 0, 0, 9999), '', 'allow accepts everything');
  // typing over a paste does not reduce it
  const log = [], doc = C.emptyDoc(), rec = new C.Recorder(log, doc);
  'I typed this.'.split('').forEach((ch, i) => rec.key('dr', i, ch, i * 100));
  rec.edit('dr', 2000, 13, 0, ' PASTED TEXT', 'paste');
  rec.edit('dr', 3000, 13, 12, '', 'del');
  ' mine'.split('').forEach((ch, i) => rec.key('dr', 13 + i, ch, 4000 + i * 100));
  const st = C.stats(log, cfg);
  eq([st.pastedChars, st.pastesOut, st.typedChars], [12, 1, 18], 'deleting and retyping pasted text keeps the pasted total');
  eq(C.replayAll(log).prov.dr, 'tttttttttttttttttt', 'the text is now all typed');
})();

// ---- diff, checklist, oral questions on the verify essay
const L = require('../verify/paths/lib.js');
(function () {
  const d = C.diffWords('one two three four', 'one two 3 four five');
  eq([d.added, d.removed, d.same], [2, 1, 3], 'word diff counts');
  eq(d.ops.filter(o => o[0] !== '-').map(o => o[o[0] === '=' ? 2 : 1]).join(''), 'one two 3 four five', 'diff ops rebuild the new text');
  eq(d.ops.filter(o => o[0] !== '+').map(o => o[1]).join(''), 'one two three four', 'diff ops rebuild the old text');
  const big = sim.essay(sim.rng(3), 5000), big2 = big.replace(/school/g, 'campus') + ' The end.';
  const t0 = Date.now(), d2 = C.diffWords(big, big2), ms = Date.now() - t0;
  ok(ms < 3000, '5,000-word diff is fast enough', ms + ' ms');
  eq(d2.ops.filter(o => o[0] !== '-').map(o => o[o[0] === '=' ? 2 : 1]).join(''), big2, '5,000-word diff rebuilds the new text');

  const cfg = C.resolveConfig(require('../assessment.json'), {});
  const draft = L.draftText();
  let fi = draft.replace(L.TEXT.reviseAfter, L.TEXT.reviseAfter + L.TEXT.reviseInsert) + L.TEXT.reviseEnd;
  const doc = C.emptyDoc(), rec = new C.Recorder([], doc);
  rec.event({ k: 'ki', t: 0, cats: C.presetKinds('argument') });
  L.TEXT.notes.forEach((nt, i) => { rec.event({ k: 'na', t: 0, id: 'n' + (i + 1), at: i, cat: nt[1] }); rec.edit('n' + (i + 1), 0, 0, 0, nt[0], 'ins'); if (nt[2]) rec.event({ k: 'ns', t: 0, id: 'n' + (i + 1), src: nt[2] }); });
  rec.event({ k: 'ob', t: 0, items: doc.notes.map((n, i) => ['o' + (i + 1), n.id]) });
  L.TEXT.levels.forEach((lv, i) => rec.event({ k: 'ol', t: 0, id: 'o' + (i + 1), lv }));
  Object.assign(doc.fields, { th: L.TEXT.thesis, dr: draft, fi: fi, r1: L.TEXT.reflect[0], r2: L.TEXT.reflect[1] });
  const fields = doc.fields;
  ok(C.words(draft) >= 150, 'the verify draft meets the default minimum', C.words(draft));
  ok(C.words(fi) >= 200, 'the verify final meets the default range', C.words(fi));
  const checks = C.checklist(doc, cfg, true);
  eq(checks.filter(c => !c.pass).map(c => c.id), [], 'the verify essay completes every default check');
  eq(checks.map(c => c.id), ['brainstorm', 'outline', 'draft', 'revise', 'reflect', 'words'], 'check ids');
  const dq = C.cloneDoc(doc); dq.fields.r2 = '';
  eq(C.checklist(dq, cfg, true).filter(c => !c.pass).map(c => c.id), ['reflect'], 'one missing answer fails only reflect');
  eq(C.checklist(doc, cfg, false).filter(c => !c.pass).map(c => c.id), ['revise'], 'revise not started fails revise');
  ok(C.mainPoints(doc) >= 2, 'the verify outline has 2+ main points with something under them', C.mainPoints(doc));
  const q = C.oral(doc, cfg);
  ok(q.length >= 4 && q.length <= 6, '4-6 oral questions', q.length);
  ok(q.some(x => x.kind === 'thesis' && /8:30/.test(x.q)), 'a thesis question from the outline');
  ok(q.some(x => x.kind === 'revision' && /Source B|wake up first/.test(x.q)), 'a revision question names what changed', JSON.stringify(q.map(x => x.kind)));
  ok(q.some(x => /Source A|Source B/.test(x.q)), 'a question about a cited source', JSON.stringify(q.map(x => x.q)));
  ok(q.some(x => x.kind === 'word'), 'a distinctive word question', JSON.stringify(q.map(x => x.q)));
  const noDraft = C.resolveConfig({ stages: { draft: { on: false } } }, {});
  eq(C.checklist(Object.assign(C.emptyDoc(), { fields: Object.assign(C.emptyDoc().fields, { fi }) }), noDraft, true).find(c => c.id === 'revise').label, 'Final essay written', 'revise without draft: the essay is written in revise');
})();

// ---- flags on constructed logs
(function () {
  const cfg = C.resolveConfig({ stages: { revise: { on: false } } }, {});
  // big insert: paste 200 characters
  let w = new sim.Writer('average', 1); w.session(); w.field('dr'); w.type('This is my own start of the essay.', { noAway: true }); w.paste(' ' + 'x'.repeat(199));
  let a = C.analyze(w.log, cfg);
  ok(a.kinds.indexOf('big-insert') >= 0, 'a 200-character paste is a big-insert flag', a.kinds);
  // dictation insert with an accommodation on file
  const log = [], doc = C.emptyDoc(), rec = new C.Recorder(log, doc);
  rec.edit('dr', 1000, 0, 0, 'y'.repeat(300), 'dict');
  const acc = C.resolveConfig({ stages: { revise: { on: false } }, accommodation: { on: true, note: 'uses dictation' } }, {});
  ok(C.analyze(log, cfg).kinds.indexOf('big-insert') >= 0, 'a large dictation-style insert is flagged without an accommodation');
  ok(C.analyze(log, acc).kinds.indexOf('big-insert') < 0, 'with an accommodation on file it is not');
  // stage jump: draft of 150 pasted words
  w = new sim.Writer('average', 2); w.session(); w.field('dr'); w.type('Short start here.', { noAway: true }); w.wait(5000); w.paste(' ' + sim.essay(sim.rng(4), 150));
  a = C.analyze(w.log, cfg);
  ok(a.kinds.indexOf('stage-jump') >= 0 && a.kinds.indexOf('early-final') >= 0, 'a draft that arrived by paste: stage-jump and early-final', a.kinds);
  const sj = a.flags.find(f => f.kind === 'stage-jump');
  ok(/only about \d+ words/.test(sj.caption) && sj.disclaimer === 'Worth a conversation, not proof.', 'flag caption and disclaimer', sj.caption);
  ok(a.flags.every(f => f.note === ''), 'no accommodation note without one');
  ok(C.analyze(w.log, C.resolveConfig({ stages: { revise: { on: false } }, accommodation: { on: true, note: 'IEP' } }, {})).flags.every(f => f.note === 'Accommodation on file: IEP.'), 'every flag carries the accommodation note');
})();

// ---- kinds, palette, structure check, suggest
(function () {
  function lum(h) { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  for (const k of C.PALETTE_KEYS) {
    ok(ratio(C.INK, C.PALETTE[k][0]) >= 4.5, 'note text on ' + k + ' has contrast >= 4.5:1', ratio(C.INK, C.PALETTE[k][0]).toFixed(1));
    ok(ratio('#ffffff', C.PALETTE[k][1]) >= 3, 'the ' + k + ' edge colour stands out from white (3:1)', ratio('#ffffff', C.PALETTE[k][1]).toFixed(1));
  }
  for (const p of Object.keys(C.PRESETS)) for (const k of C.PRESETS[p].kinds) ok(C.PALETTE[k.color] && k.name, p + ' kind ' + k.id + ' has a colour and a label');
  const cfg = C.resolveConfig({}, {});
  function board(list, extra) {   // [text, kind, src, linkIndex]
    const doc = C.emptyDoc(), rec = new C.Recorder([], doc);
    rec.event({ k: 'ki', t: 0, cats: C.presetKinds('argument') });
    list.forEach((x, i) => { rec.event({ k: 'na', t: 0, id: 'n' + (i + 1), at: i, cat: x[1] }); rec.edit('n' + (i + 1), 0, 0, 0, x[0], 'ins'); if (x[2]) rec.event({ k: 'ns', t: 0, id: 'n' + (i + 1), src: x[2] }); if (x[3]) rec.event({ k: 'nl', t: 0, id: 'n' + (i + 1), to: 'n' + x[3] }); });
    return doc;
  }
  const full = [['We should start later', 'claim'], ['Sleep', 'reason'], ['8 to 10 hours', 'stat', 't0'], ['So mornings are hard', 'insight', null, 3], ['Attendance', 'reason'], ['Seattle 30 minutes', 'stat', 't1'], ['Buses cost money', 'other'], ['Routes can change', 'answer'], ['Try it for a year', 'wrap']];
  eq(C.structureCheck(board(full), cfg).map(m => m.id), [], 'a complete argument board: no structure messages');
  const noSrc = full.map(x => x.slice()); noSrc[5][2] = null;
  eq(C.structureCheck(board(noSrc), cfg).map(m => m.msg), ['1 statistic has no source yet.'], 'one statistic without a source: only that message');
  const noEv = full.filter((x, i) => i !== 5);
  eq(C.structureCheck(board(noEv), cfg).map(m => m.msg), ['Reason 2 has no evidence yet.'], 'one reason without evidence: only that message');
  const linked = full.map(x => x.slice()); linked.push(['More sleep data', 'fact', 't0', 2]);
  const doc = board(linked), rec = new C.Recorder([], doc);
  rec.event({ k: 'ob', t: 0, items: doc.notes.map((n, i) => ['o' + (i + 1), n.id]) });
  const sg = C.suggestOutline(doc, cfg, doc.notes.length);
  rec.event({ k: 'og', t: 0, ord: sg.ord, del: sg.del, th: sg.th });
  const lv = C.levels(doc.outline), shape = doc.outline.map((it, i) => lv[i] + ':' + (it.hd || doc.fields[it.id]));
  eq(shape, ['1:Introduction', '2:We should start later', '1:Sleep', '2:8 to 10 hours', '3:So mornings are hard', '2:More sleep data', '1:Attendance', '2:Seattle 30 minutes', '1:Buses cost money', '2:Routes can change', '1:Conclusion', '2:Try it for a year'], 'Suggest an order: intro, reason > evidence > insight, linked evidence moves under its reason, other side > answer, conclusion');
  eq(doc.fields.th, 'We should start later', 'the claim note fills the empty thesis');
  eq(C.outlineParts(doc, cfg).map(p => p.ok), [true, true, true, true], 'the suggested outline has every structure part');
  eq(doc.sug, 1, 'the suggestion is recorded once');
  eq(C.outlineLabels(doc.outline).slice(0, 5), ['1.', 'a.', '2.', 'a.', 'i.'], 'outline numbering by level');
  const st = C.stats(rec.log, cfg); eq([st.pastedChars, st.typedChars], [0, 0], 'moving notes into the outline is neither typing nor pasting');
})();

// ---- tuning on simulated writers (see NOTES.md)
(function () {
  const cfg = C.resolveConfig({ stages: { revise: { on: false } } }, {});
  const N = 40;
  for (const p of ['average', 'fast', 'slow', 'composer']) {
    let flagged = 0;
    for (let s = 1; s <= N; s++) if (C.analyze(sim.writeEssay(p, s, 400).w.log, cfg).flags.length) flagged++;
    ok(flagged === 0, `genuine ${p} writers: no flags in ${N} essays`, flagged + ' flagged');
  }
  const rate = (make, kind) => { let n = 0; for (let s = 1; s <= N; s++) if (C.analyze(make(s).log, cfg).kinds.indexOf(kind) >= 0) n++; return n / N; };
  let r = rate((s) => sim.transcribe(s, 120), 'steady'); ok(r >= 0.9, 'steady transcription is flagged', r);
  r = rate((s) => sim.transcribe(s, 120, { profile: 'fast-transcriber' }), 'steady'); ok(r >= 0.9, 'fast transcription is flagged', r);
  r = rate((s) => sim.transcribe(s, 120, { awayFirst: true }), 'away-burst'); ok(r >= 0.9, 'away then transcription is flagged as away-burst', r);
  r = rate((s) => sim.awayBurst(s), 'away-burst'); ok(r >= 0.8, 'a short copied burst after being away, inside genuine writing', r);
  r = rate((s) => sim.awayBurst(s, { genuine: 'fast' }), 'away-burst'); ok(r >= 0.8, '... with a fast genuine writer', r);
})();

// ---- size of a long essay
(function () {
  const t0 = Date.now();
  const st = sim.longState(5000, 4);
  const bytes = JSON.stringify(st).length;
  ok(C.words(st.fields.dr) >= 5000, 'the long essay has 5,000+ words', C.words(st.fields.dr));
  ok(bytes < 400000, 'a 5,000-word, four-session state is under 400 KB', bytes);
  const cfg = C.resolveConfig(require('../assessment.json'), {});
  const t1 = Date.now();
  const art = C.makeArtifacts({ cfg, doc: C.replayAll(st.log), log: st.log, seeded: true, outlinePoints: 3, ack: 1000, version: 'test' });
  const ms = Date.now() - t1, abytes = JSON.stringify(art).length;
  ok(abytes < 600000, 'its submission is under 600 KB', abytes);
  ok(ms < 4000, 'analysis of the long essay is quick', ms + ' ms');
  eq(C.replayAll(st.log).fields.fi, st.fields.fi, 'the long log replays exactly');
  ok(art.stats.sessions === 4, 'four sessions counted', art.stats.sessions);
  console.log(`  long essay: state ${(bytes / 1024).toFixed(0)} KB, submission ${(abytes / 1024).toFixed(0)} KB, analysis ${ms} ms, built in ${Date.now() - t0} ms`);
})();

console.log(`${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;

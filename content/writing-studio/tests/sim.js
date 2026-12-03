// Simulated writers for tuning the flags and for test data (Node, not packaged).
// Each profile types real text through WSCore.Recorder, exactly as the student
// page records keys, with timing drawn from distributions:
//   key gaps: log-normal around a median (typing speed), with spread sigma
//   between words: sometimes a short hesitation
//   thinking pauses: sometimes 2 s or more in the middle of a sentence
//   after a sentence: a planning pause
//   typos: a wrong key, noticed a few keys later, fixed with Backspace
//   rewrites: delete the last few words of a sentence and type others
//   away: leave the page (tab switch), come back, re-read before typing
// Genuine profiles are meant to cover real students (average, fast, slow/ELL,
// a fluent fast composer). Cheating profiles copy from another screen.
'use strict';
const C = require('../src/core.js');

function rng(seed) {
  let a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const PROFILES = {
  average: { key: 230, sigma: 0.5, word: [0.35, 200, 1200], think: [0.12, 2000, 9000], sent: [2500, 15000], typo: 0.08, rewrite: 0.08, away: 0.06, awayMs: [8000, 180000], back: [3000, 20000] },
  fast: { key: 130, sigma: 0.42, word: [0.25, 150, 800], think: [0.08, 2000, 6000], sent: [2000, 9000], typo: 0.06, rewrite: 0.05, away: 0.06, awayMs: [6000, 120000], back: [2000, 10000] },
  slow: { key: 380, sigma: 0.6, word: [0.5, 300, 2500], think: [0.25, 2000, 20000], sent: [4000, 30000], typo: 0.12, rewrite: 0.1, away: 0.05, awayMs: [10000, 240000], back: [4000, 25000] },
  composer: { key: 115, sigma: 0.38, word: [0.22, 120, 700], think: [0.06, 2000, 4500], sent: [1500, 6000], typo: 0.05, rewrite: 0.04, away: 0.06, awayMs: [6000, 90000], back: [1500, 8000] },
  // copying from another screen: even keys, short glances, almost no fixes
  transcriber: { key: 160, sigma: 0.2, word: [0.08, 60, 250], think: [0.05, 500, 1700], sent: [300, 1600], typo: 0.012, rewrite: 0, away: 0, awayMs: [0, 0], back: [0, 0] },
  'fast-transcriber': { key: 95, sigma: 0.22, word: [0.08, 40, 200], think: [0.04, 400, 1500], sent: [250, 1400], typo: 0.015, rewrite: 0, away: 0, awayMs: [0, 0], back: [0, 0] },
};

const VOCAB = ('students school morning sleep teachers parents time class hours early late night study first period bus practice body clock brain health learning grades attendance community schedule district change problem reason evidence example research people life days weeks homework energy focus attention breakfast drive safety teen friends family job sports team coach town library city country history science math reading writing art music idea plan choice decision rule law money cost budget future goal reason').split(' ');
const VERBS = 'need want help make give show start keep feel learn think know say find take get see try understand explain support change improve affect matter depend'.split(' ');
const GLUE = 'the a our their more most many some every this that these those because when if but and so while although'.split(' ');
function sentence(r, n) {
  const w = [];
  for (let i = 0; i < n; i++) {
    const x = r();
    w.push(x < 0.45 ? VOCAB[Math.floor(r() * VOCAB.length)] : x < 0.7 ? VERBS[Math.floor(r() * VERBS.length)] : GLUE[Math.floor(r() * GLUE.length)]);
    if (i > 3 && i < n - 2 && r() < 0.08) w[w.length - 1] += ',';
  }
  const s = w.join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1) + '.';
}
function essay(r, words) {
  const out = []; let n = 0, para = [];
  while (n < words) {
    const len = 8 + Math.floor(r() * 15);
    para.push(sentence(r, len)); n += len;
    if (para.length >= 4 + Math.floor(r() * 3)) { out.push(para.join(' ')); para = []; }
  }
  if (para.length) out.push(para.join(' '));
  return out.join('\n\n');
}
const NEAR = 'qwertyuiopasdfghjklzxcvbnm';

class Writer {
  constructor(profile, seed, o) {
    o = o || {};
    this.P = typeof profile === 'string' ? PROFILES[profile] : profile;
    this.r = rng(seed);
    this.t = o.t || 0;
    this.log = o.log || [];
    this.doc = o.doc || C.emptyDoc();
    this.rec = new C.Recorder(this.log, this.doc);
    this.f = 'dr';
    this.caret = {};
  }
  rand(a, b) { return a + this.r() * (b - a); }
  gauss() { let u = 0, v = 0; while (u === 0) u = this.r(); while (v === 0) v = this.r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  gap() { return Math.max(25, this.P.key * Math.exp(this.P.sigma * this.gauss())); }
  wait(ms) { this.t += ms; }
  at() { const c = this.caret[this.f]; return c === undefined ? this.doc.fields[this.f].length : c; }
  key(ch) {
    const p = this.at();
    this.rec.key(this.f, p, ch, this.t);
    this.caret[this.f] = ch === '\b' ? Math.max(0, p - 1) : p + ch.length;
  }
  field(f) { this.f = f; this.caret[f] = this.doc.fields[f].length; }
  stage(to) { this.wait(this.rand(800, 3000)); this.rec.event({ k: 'g', t: this.t, to }); }
  session() { this.wait(1000); this.rec.event({ k: 's', t: this.t, at: new Date(Date.UTC(2026, 10, 2) + this.t * 50).toISOString() }); }
  away(ms) {
    this.rec.event({ k: 'a', t: this.t });
    this.wait(ms);
    this.rec.event({ k: 'b', t: this.t, ms: Math.round(ms) });
  }
  typeWord(w, steady) {
    const P = this.P;
    for (let i = 0; i < w.length; i++) {
      if (!steady && /[a-z]/.test(w[i]) && i > 0 && this.r() < P.typo / Math.max(3, w.length) * 1.5) {
        // a typo noticed 0-2 keys later
        const extra = Math.min(w.length - i - 1, Math.floor(this.r() * 3));
        this.key(NEAR[Math.floor(this.r() * NEAR.length)]); this.wait(this.gap());
        for (let j = 1; j <= extra; j++) { this.key(w[i + j]); this.wait(this.gap()); }
        this.wait(this.rand(200, 700));
        for (let j = 0; j <= extra; j++) { this.key('\b'); this.wait(this.rand(60, 160)); }
      } else if (steady && /[a-z]/.test(w[i]) && this.r() < P.typo / 6) {
        this.key(NEAR[Math.floor(this.r() * NEAR.length)]); this.wait(this.gap()); this.wait(this.rand(150, 400)); this.key('\b'); this.wait(this.rand(60, 140));
      }
      this.key(w[i]);
      this.wait(this.gap());
    }
  }
  // Type text (sentences and paragraphs) with the profile's rhythm.
  type(text, o) {
    o = o || {};
    const P = this.P, steady = !!o.steady;
    if (/^ /.test(text)) { this.key(' '); this.wait(this.gap()); }
    const paras = String(text).replace(/^ +/, '').split(/\n\n/);
    let auto = false;
    for (let pi = 0; pi < paras.length; pi++) {
      if (pi) { if (auto) { this.key('\b'); auto = false; } this.key('\n'); this.wait(this.gap()); this.key('\n'); this.wait(this.rand(P.sent[0], P.sent[1])); }
      const sents = paras[pi].match(/\S[\s\S]*?(?:[.!?](?=\s|$)|$)/g) || [];
      for (const s of sents) {
        if (!steady && P.away && this.r() < P.away && !o.noAway) { this.away(this.rand(P.awayMs[0], P.awayMs[1])); this.wait(this.rand(P.back[0], P.back[1])); }
        const ws = s.trim().split(/\s+/);
        for (let wi = 0; wi < ws.length; wi++) {
          this.typeWord(ws[wi], steady);
          if (!steady && wi === ws.length - 2 && this.r() < P.rewrite) {
            // rewrite the last couple of words
            const del = ws[wi].length + 1 + (wi > 0 ? ws[wi - 1].length : 0);
            this.wait(this.rand(800, 3000));
            for (let j = 0; j < del && this.at() > 0; j++) { this.key('\b'); this.wait(this.rand(50, 130)); }
            this.wait(this.rand(500, 2500));
            if (wi > 0) { this.typeWord(ws[wi - 1]); this.key(' '); this.wait(this.gap()); }
            this.typeWord(ws[wi]);
          }
          if (wi < ws.length - 1) {
            this.key(' ');
            let d = this.gap();
            if (this.r() < P.word[0]) d += this.rand(P.word[1], P.word[2]);
            if (this.r() < P.think[0]) d += this.rand(P.think[1], P.think[2]);
            this.wait(d);
          }
        }
        this.key(' '); auto = true;
        this.wait(this.rand(P.sent[0], P.sent[1]));
      }
    }
    // drop the space typed after the last sentence
    if (auto) { this.key('\b'); this.wait(this.gap()); }
  }
  // Brainstorm notes and the outline, recorded as the student page records them.
  note(text, cat, o) {
    o = o || {};
    this.seqN = (this.seqN || 0) + 1;
    const id = 'n' + this.seqN;
    this.wait(this.rand(600, 2500));
    this.rec.event({ k: 'na', t: this.t, id, at: this.doc.notes.length, cat: cat || null });
    if (o.src) { this.wait(this.rand(800, 2000)); this.rec.event({ k: 'ns', t: this.t, id, src: o.src }); }
    if (o.link) this.rec.event({ k: 'nl', t: this.t, id, to: o.link });
    this.field(id);
    this.type(text, { noAway: true });
    return id;
  }
  kinds(preset) { this.rec.event({ k: 'ki', t: this.t, cats: C.presetKinds(preset || 'argument') }); }
  buildOutline() {
    const items = [];
    this.seqO = this.seqO || 0;
    for (const n of this.doc.notes) if (!this.doc.used[n.id]) { this.seqO++; items.push(['o' + this.seqO, n.id]); }
    if (items.length) this.rec.event({ k: 'ob', t: this.t, items, nw: false });
  }
  level(id, lv) { this.wait(this.rand(500, 1500)); this.rec.event({ k: 'ol', t: this.t, id, lv }); }
  paste(text) {
    const p = this.at();
    this.rec.edit(this.f, this.t, p, 0, text, 'paste');
    this.caret[this.f] = p + text.length;
    this.wait(this.rand(500, 2000));
  }
  seed() { this.rec.event({ k: 'c', t: this.t, f: 'fi', from: 'dr' }); this.caret.fi = this.doc.fields.fi.length; }
  state(extra) {
    const prov = {};
    for (const k of Object.keys(this.doc.fields)) prov[k] = C.rle(this.doc.prov[k]);
    return Object.assign({ v: 1, fields: Object.assign({}, this.doc.fields), prov, notes: this.doc.notes, outline: this.doc.outline, used: this.doc.used, cats: this.doc.cats, srcs: this.doc.srcs, view: this.doc.view, sug: this.doc.sug, seq: { n: this.seqN || 0, o: this.seqO || 0, m: 0, k: 0 }, stage: 'revise', log: this.log, clock: this.t, clip: null, seeded: true, ack: 1000, selfReport: false, submitted: false }, extra || {});
  }
}

// One essay written start to finish by a profile (genuine use).
function writeEssay(profile, seed, words, o) {
  o = o || {};
  const w = new Writer(profile, seed);
  const text = essay(rng(seed * 7 + 1), words || 220);
  w.session();
  w.stage('draft'); w.field('dr');
  w.type(text, o);
  return { w, text };
}
// A transcriber: a normal start, then copies the rest from another screen.
function transcribe(seed, words, o) {
  o = o || {};
  const w = new Writer(o.genuine || 'average', seed);
  const r = rng(seed * 13 + 5);
  w.session(); w.stage('draft'); w.field('dr');
  w.type(essay(r, 25), { noAway: true });
  w.P = PROFILES[o.profile || 'transcriber'];
  if (o.awayFirst) { w.away(w.rand(20000, 150000)); w.wait(w.rand(500, 4000)); }
  w.key(' ');
  w.type(essay(r, words || 120), { steady: true });
  return w;
}
// Away, then a burst of copied sentences, inside otherwise genuine writing.
function awayBurst(seed, o) {
  o = o || {};
  const w = new Writer(o.genuine || 'average', seed);
  const r = rng(seed * 17 + 3);
  w.session(); w.stage('draft'); w.field('dr');
  w.type(essay(r, 80), { noAway: true });
  w.away(w.rand(20000, 150000));
  w.wait(w.rand(500, 6000));
  const keep = w.P;
  w.P = PROFILES[o.profile || 'transcriber'];
  w.key(' ');
  w.type(essay(r, 20 + Math.floor(w.r() * 30)), { steady: true });
  w.P = keep;
  w.wait(w.rand(3000, 9000));
  w.key(' ');
  w.type(essay(r, 60), { noAway: true });
  return w;
}

// A long essay over several sessions (size test): 5,000 words by default.
function longState(words, sessions) {
  words = words || 5000; sessions = sessions || 4;
  const w = new Writer('fast', 4242);
  const r = rng(99);
  w.session(); w.kinds('argument'); w.stage('brainstorm');
  const cats = ['claim', 'reason', 'quote', 'stat', 'insight', 'reason', 'fact', 'example', 'other', 'answer', 'wrap', 'question'];
  for (let i = 0; i < 24; i++) w.note(sentence(r, 6 + (i % 8)), cats[i % cats.length], { src: i % 3 === 0 ? 't0' : null });
  w.stage('outline'); w.buildOutline(); w.field('th'); w.type(essay(r, 20), { noAway: true });
  w.doc.outline.forEach((it, i) => { if (i % 3) w.level(it.id, 1 + (i % 3)); });
  w.stage('draft'); w.field('dr');
  const text = essay(r, words), parts = text.split('\n\n'), per = Math.ceil(parts.length / sessions);
  for (let s = 0; s < sessions; s++) {
    if (s) { w.wait(3600000); w.session(); w.stage('draft'); w.field('dr'); w.key('\n'); w.key('\n'); }
    w.type(parts.slice(s * per, (s + 1) * per).join('\n\n'));
  }
  w.stage('revise'); w.seed(); w.field('fi');
  w.type(' ' + essay(r, 120), { noAway: true });
  w.stage('reflect'); w.field('r1'); w.type(essay(r, 25), { noAway: true }); w.field('r2'); w.type(essay(r, 25), { noAway: true });
  w.stage('revise');
  return w.state();
}

module.exports = { rng, PROFILES, Writer, essay, sentence, writeEssay, transcribe, awayBurst, longState };

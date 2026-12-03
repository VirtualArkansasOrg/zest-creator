// Writing Studio core, shared by index.html (student), review.html (teacher)
// and the Node tests. ES5. No network, no AI: everything here is counting,
// timing and text matching on the student's own work.
var WSCore = (function () {
  'use strict';

  // ---------------------------------------------------------------- thresholds
  // Every flag threshold lives here (DESIGN.md "Signals", NOTES.md tuning).
  // Tuned on simulated writers in tests/sim.js: genuine profiles (average,
  // fast, slow/ELL, fast composer) give no flags; transcribers are flagged.
  var T = {
    PAUSE_MS: 2000,            // a gap this long is a "pause" (writing research uses 2 s)
    STRETCH_BREAK_MS: 8000,    // a gap longer than this ends a typing stretch
    AWAY_MIN_MS: 5000,         // away periods shorter than this are ignored for flags
    AWAY_WINDOW_MS: 60000,     // a burst must start this soon after coming back
    AB_PAUSE_MS: 3000,         // a burst ends at the first gap this long
    AB_MIN_WORDS: 15,          // ... and must have at least this many words
    AB_MIN_WPM: 35,            // ... typed at least this fast
    AB_WORDS_PER_CORR: 15,     // ... with at most about one correction per this many words (at least 1 allowed)
    AB_FLOW_MS: 1500,          // ... crossing at least one sentence end without a planning pause this long
    ST_MIN_WORDS: 60,          // steady transcription: a window of this many words
    ST_MAX_PAUSES_100W: 4,     // ... with at most this many 2 s pauses per 100 words
    ST_MAX_CORR: 0.025,        // ... at most this share of keys are Backspace
    ST_MIN_SENT: 2,            // ... containing at least this many finished sentences
    ST_MIN_WPM: 20,            // ... at least this fast overall
    ST_MIN_FLOW: 2,            // ... crossing at least this many sentence ends without a planning pause (AB_FLOW_MS)
    BIG_INSERT_CHARS: 150,     // one paste or non-typed insert this long is flagged
    JUMP_MIN_WORDS: 100,       // a stage gaining this many words ...
    JUMP_TYPED_SHARE: 0.5,     // ... with typing covering less than this share of them
    CHARS_PER_WORD: 6,         // typed characters per word (with the space)
    EARLY_COVER: 0.6,          // final text "in place" = this share of its 4-word sequences
    EARLY_TYPED_SHARE: 0.5,    // ... while less than this share of its length was typed
    EARLY_MIN_WORDS: 50,       // ignore very short essays
    INSERT_TYPED_MAX: 3,       // an insertion longer than this that is not a keystroke is "inserted"
    FIX_MAX: 30,               // insertReplacementText up to this long is a spelling fix
    COMPOSE_MAX: 24,           // touch-keyboard composition of a word up to this long counts as typing
    RUN_SPLIT_MS: 10000,       // a typing run is split after a gap this long (storage only)
    IDLE_CAP_MS: 2000          // replay: gaps longer than this play as this long
  };

  var STAGES = ['brainstorm', 'outline', 'draft', 'revise', 'reflect'];
  var STAGE_NAMES = { brainstorm: 'Brainstorm', outline: 'Outline', draft: 'Draft', revise: 'Revise', reflect: 'Reflect' };
  var FIELD_IDS = ['th', 'dr', 'fi', 'r1', 'r2', 'r3'];   // fixed boxes; notes (n1...), outline items (o1...) and my sources (m1a, m1b...) are added as they are made
  var FIELD_STAGE = { th: 'outline', dr: 'draft', fi: 'revise', r1: 'reflect', r2: 'reflect', r3: 'reflect' };
  var FIELD_LABEL = { th: 'Thesis', dr: 'Draft', fi: 'Final (revise)', r1: 'Reflection 1', r2: 'Reflection 2', r3: 'Reflection 3' };

  // ---------------------------------------------------------------- small helpers
  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
  function str(s) { return s === undefined || s === null ? '' : String(s); }
  function num(n, d) { n = +n; return isFinite(n) ? n : (d === undefined ? 0 : d); }
  function esc(s) { return str(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function wordList(t) { var m = str(t).match(/[A-Za-z0-9À-ɏ]+(?:['’\-][A-Za-z0-9À-ɏ]+)*/g); return m || []; }
  function words(t) { return wordList(t).length; }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function repeat(c, n) { var s = ''; while (n > 0) { if (n & 1) s += c; c += c; n >>= 1; } return s; }
  function mmss(ms) { var s = Math.max(0, Math.round(num(ms) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + s % 60).slice(-2); }
  function dur(ms) { var s = Math.round(num(ms) / 1000); if (s < 100) return s + ' s'; var m = Math.round(s / 60); if (m < 60) return m + ' min'; return Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function fmt(n) { return String(Math.round(num(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  // ---------------------------------------------------------------- compact encodings
  // Key gaps in 10 ms units, one base-62 character each; longer gaps as ~base36~.
  var B62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  function encGap(ms) { var u = Math.max(0, Math.round(num(ms) / 10)); return u < 62 ? B62.charAt(u) : '~' + u.toString(36) + '~'; }
  function decGaps(g) {
    var out = [], i = 0, c, j; g = str(g);
    while (i < g.length) {
      c = g.charAt(i);
      if (c === '~') { j = g.indexOf('~', i + 1); if (j < 0) break; out.push(parseInt(g.slice(i + 1, j), 36) * 10 || 0); i = j + 1; }
      else { out.push(Math.max(0, B62.indexOf(c)) * 10); i++; }
    }
    return out;
  }
  // Provenance per character, run-length encoded: "t120p25t3".
  function rle(s) {
    s = str(s); var out = '', i = 0, j;
    while (i < s.length) { j = i; while (j < s.length && s.charAt(j) === s.charAt(i)) j++; out += s.charAt(i) + (j - i); i = j; }
    return out;
  }
  function unrle(r) {
    var out = '', re = /([a-z])(\d+)/g, m; r = str(r);
    while ((m = re.exec(r))) out += repeat(m[1], Math.min(+m[2], 2000000));
    return out;
  }
  // Tag letters: t typed, b typed in a flagged burst (review only), p pasted
  // from outside, i inserted (not typed), d dictation-style, q quoted from a
  // provided source, m moved own text (origin unknown).
  var CLASS_TAG = { paste: 'p', ins: 'i', ext: 'i', dict: 'd', quote: 'q', move: 'm', fix: 't', undo: 't', redo: 't' };

  // ---------------------------------------------------------------- configuration
  var DEFAULT_QUESTIONS = ['What was hardest to write and why?', 'What did you change in revision, and why?'];
  function defaultConfig() {
    return {
      version: 1, title: 'Your essay', instructions: '', timeGuidance: '', sources: [],
      stages: { brainstorm: { on: true, minNotes: 5, minWords: 15, minSourced: 0, minKinds: 0 }, outline: { on: true, minWords: 20, minMainPoints: 2, requireStructure: false, requireCounter: false }, draft: { on: true, minWords: 150 }, revise: { on: true, minChangedWords: 15 }, reflect: { on: true, minWords: 8 } },
      wordRange: { min: 200, max: 800 },
      paste: { mode: 'placement', limitPercent: 10, limitChars: 0, showMeter: 'placement', citedCount: true },
      categories: { preset: 'argument', studentEdit: true },
      reflectionQuestions: DEFAULT_QUESTIONS.slice(), accommodation: { on: false, note: '' }
    };
  }
  function int(v, d, lo, hi) { v = Math.round(num(v, d)); return Math.max(lo, Math.min(hi, v)); }
  function bool(v, d) { return v === true || v === 'true' ? true : v === false || v === 'false' ? false : d; }
  // The config a student actually works with: the editor's config (or the
  // package default) with every key checked, plus the placement parameters
  // where the config says "placement". Config wins where it sets a value.
  function resolveConfig(cfg, params) {
    var d = defaultConfig(), c = cfg && typeof cfg === 'object' ? cfg : {}, out = copy(d), s, k, i, q;
    params = params || {};
    out.title = str(c.title).slice(0, 200) || d.title;
    out.instructions = str(c.instructions).slice(0, 20000);
    out.timeGuidance = str(c.timeGuidance).slice(0, 1000);
    out.sources = [];
    if (isArr(c.sources)) for (i = 0; i < c.sources.length && out.sources.length < 6; i++) {
      s = c.sources[i] || {};
      if (str(s.text).trim() || str(s.title).trim()) out.sources.push({ title: str(s.title).slice(0, 200) || 'Source ' + String.fromCharCode(65 + out.sources.length), text: str(s.text).slice(0, 30000) });
    }
    var cs = c.stages && typeof c.stages === 'object' ? c.stages : {};
    for (i = 0; i < STAGES.length; i++) {
      k = STAGES[i]; s = cs[k] && typeof cs[k] === 'object' ? cs[k] : {};
      out.stages[k].on = bool(s.on, d.stages[k].on);
      if (k === 'revise') out.stages[k].minChangedWords = int(s.minChangedWords, d.stages[k].minChangedWords, 0, 5000);
      else out.stages[k].minWords = int(s.minWords, d.stages[k].minWords, 0, 10000);
      if (k === 'brainstorm') { out.stages[k].minNotes = int(s.minNotes, 5, 0, 200); out.stages[k].minSourced = int(s.minSourced, 0, 0, 200); out.stages[k].minKinds = int(s.minKinds, 0, 0, 16); }
      if (k === 'outline') { out.stages[k].minMainPoints = int(s.minMainPoints, 2, 0, 20); out.stages[k].requireStructure = bool(s.requireStructure, false); out.stages[k].requireCounter = bool(s.requireCounter, false); }
    }
    if (!out.stages.draft.on && !out.stages.revise.on) out.stages.draft.on = true;
    var wr = c.wordRange || {};
    out.wordRange.min = int(wr.min, d.wordRange.min, 0, 20000);
    out.wordRange.max = int(wr.max, d.wordRange.max, 0, 20000);
    if (out.wordRange.max && out.wordRange.max < out.wordRange.min) out.wordRange.max = out.wordRange.min;
    var p = c.paste || {};
    var mode = str(p.mode), pm = str(params.pasteMode);
    if (mode === 'block' || mode === 'limit' || mode === 'allow') { out.paste.mode = mode; out.paste.modeFrom = 'config'; }
    else if (pm === 'block' || pm === 'limit' || pm === 'allow') { out.paste.mode = pm; out.paste.modeFrom = 'placement'; }
    else { out.paste.mode = 'limit'; out.paste.modeFrom = 'default'; }
    out.paste.limitPercent = int(p.limitPercent, d.paste.limitPercent, 0, 100);
    out.paste.limitChars = int(p.limitChars, 0, 0, 1000000);
    out.paste.citedCount = bool(p.citedCount, true);
    var cc = c.categories || {};
    out.categories = { preset: PRESETS[str(cc.preset)] ? str(cc.preset) : 'argument', studentEdit: bool(cc.studentEdit, true) };
    var sm = p.showMeter;
    if (sm === true || sm === false || sm === 'true' || sm === 'false') { out.paste.showMeter = bool(sm, true); out.paste.meterFrom = 'config'; }
    else if (params.showPasteMeter !== undefined && params.showPasteMeter !== null) { out.paste.showMeter = bool(params.showPasteMeter, true); out.paste.meterFrom = 'placement'; }
    else { out.paste.showMeter = true; out.paste.meterFrom = 'default'; }
    out.reflectionQuestions = [];
    if (isArr(c.reflectionQuestions)) for (i = 0; i < c.reflectionQuestions.length && out.reflectionQuestions.length < 3; i++) { q = str(c.reflectionQuestions[i]).trim(); if (q) out.reflectionQuestions.push(q.slice(0, 400)); }
    if (!out.reflectionQuestions.length) out.reflectionQuestions = DEFAULT_QUESTIONS.slice();
    var ac = c.accommodation || {};
    out.accommodation = { on: bool(ac.on, false), note: str(ac.note).slice(0, 500) };
    return out;
  }
  function enabledStages(cfg) { var out = [], i; for (i = 0; i < STAGES.length; i++) if (cfg.stages[STAGES[i]].on) out.push(STAGES[i]); return out; }
  // The final essay is the Revise text; while Revise is empty (not started),
  // the draft is the essay the student would hand in.
  function finalField(cfg, fields) { return cfg.stages.revise.on && (!cfg.stages.draft.on || !fields || str(fields.fi).replace(/\s/g, '')) ? 'fi' : 'dr'; }

  // ---------------------------------------------------------------- paste accounting
  // pasted = every character ever pasted or dropped from outside (never goes
  // down). typed = every character ever inserted by a keystroke. The share is
  // pasted / (pasted + typed).
  function share(pasted, typed) { return pasted + typed > 0 ? pasted / (pasted + typed) : 0; }
  // Would an outside paste of n characters be allowed? Returns '' or why not.
  function pasteVerdict(cfg, pasted, typed, n) {
    var p = cfg.paste;
    if (p.mode === 'block') return 'block';
    if (p.mode === 'allow') return '';
    if (p.limitChars > 0 && pasted + n > p.limitChars) return 'cap';
    if (share(pasted + n, typed) * 100 > p.limitPercent + 1e-9) return 'limit';
    return '';
  }
  function meterText(cfg, pasted, typed) {
    var p = cfg.paste, pct = Math.round(share(pasted, typed) * 100), t = 'Pasted: ' + fmt(pasted) + ' ' + (pasted === 1 ? 'character' : 'characters') + ' (' + pct + '% of your writing)';
    if (p.mode === 'limit') {
      var lim = [];
      if (p.limitPercent < 100) lim.push(p.limitPercent + '%');
      if (p.limitChars > 0) lim.push(fmt(p.limitChars) + ' characters');
      if (lim.length) t += ' · limit ' + lim.join(' or ');
    }
    return t;
  }

  // ---------------------------------------------------------------- applying the log
  // A "doc" is { fields: {id: text}, prov: {id: tags} }. Every log entry that
  // changes text is applied by the same code here, in the student page (to
  // keep provenance) and in the replay, so the replay is exact.
  function emptyDoc() { var d = { fields: {}, prov: {}, notes: [], outline: [], used: {}, cats: [], srcs: [], view: 'board', sug: 0 }, i; for (i = 0; i < FIELD_IDS.length; i++) { d.fields[FIELD_IDS[i]] = ''; d.prov[FIELD_IDS[i]] = ''; } return d; }
  function cloneDoc(d) {
    var o = { fields: {}, prov: {}, notes: [], outline: [], used: {}, cats: [], srcs: [], view: d.view || 'board', sug: num(d.sug) }, k, i;
    for (k in d.fields) if (has(d.fields, k)) { o.fields[k] = d.fields[k]; o.prov[k] = d.prov[k]; }
    for (i = 0; i < (d.notes || []).length; i++) o.notes.push({ id: d.notes[i].id, cat: d.notes[i].cat, src: d.notes[i].src, link: d.notes[i].link, qm: d.notes[i].qm });
    for (i = 0; i < (d.outline || []).length; i++) { var it = d.outline[i], c = { id: it.id, lv: it.lv, from: it.from, nw: it.nw }; if (it.hd) c.hd = it.hd; if (it.cat) c.cat = it.cat; if (it.src) c.src = it.src; o.outline.push(c); }
    for (k in d.used || {}) if (has(d.used, k)) o.used[k] = 1;
    for (i = 0; i < (d.cats || []).length; i++) o.cats.push(cleanKind(d.cats[i]));
    for (i = 0; i < (d.srcs || []).length; i++) o.srcs.push({ id: d.srcs[i].id });
    return o;
  }
  function splice(s, p, n, ins) { return s.slice(0, p) + ins + s.slice(p + n); }
  // Net effect of the first k keys of a run: what is inserted at p, how many
  // characters before p were removed, the tags of the inserted text.
  function runEffect(e, k, tagAt) {
    var s = str(e.s), n = k === undefined ? s.length : Math.min(k, s.length), buf = '', tags = '', del = 0, i, c;
    for (i = 0; i < n; i++) {
      c = s.charAt(i);
      if (c === '\b') { if (buf.length) { buf = buf.slice(0, -1); tags = tags.slice(0, -1); } else del++; }
      else { buf += c; tags += tagAt ? tagAt(i) : 't'; }
    }
    return { ins: buf, tags: tags, del: del };
  }
  function applyEntry(doc, e, k, tagAt) {
    if (!e || typeof e !== 'object') return;
    var f = e.f, t, pv, p, n, x;
    if ((e.k === 'r' || e.k === 'e') && isItem(f)) { x = findBy(doc.outline, f); if (x) x.nw = false; }
    if (e.k === 'r' && has(doc.fields, f)) {
      x = runEffect(e, k, tagAt);
      t = doc.fields[f]; pv = doc.prov[f];
      p = Math.max(0, Math.min(num(e.p), t.length));
      n = Math.min(x.del, p);
      doc.fields[f] = splice(t, p - n, n, x.ins);
      doc.prov[f] = splice(pv, p - n, n, x.tags);
    } else if (e.k === 'e' && has(doc.fields, f)) {
      t = doc.fields[f]; pv = doc.prov[f];
      p = Math.max(0, Math.min(num(e.p), t.length));
      n = Math.max(0, Math.min(num(e.n), t.length - p));
      var ins = str(e.i), tags = e.pv ? unrle(e.pv) : '';
      if (tags.length !== ins.length) tags = repeat(CLASS_TAG[e.c] || 't', ins.length);
      doc.fields[f] = splice(t, p, n, ins);
      doc.prov[f] = splice(pv, p, n, tags);
    } else if (e.k === 'c' && has(doc.fields, e.f) && has(doc.fields, e.from)) {
      doc.fields[e.f] = doc.fields[e.from]; doc.prov[e.f] = doc.prov[e.from];
    } else if (e.k === 'z' && e.fields && typeof e.fields === 'object') {   // a snapshot (old work kept by a migration)
      for (x in e.fields) if (has(e.fields, x) && has(doc.fields, x)) { doc.fields[x] = str(e.fields[x]); doc.prov[x] = repeat('i', doc.fields[x].length); }
    }
    else applyStruct(doc, e);
  }
  function runKeys(e) { var s = str(e.s); return s.length; }
  function replayAll(log, tagAtFor) {
    var doc = emptyDoc(), i;
    for (i = 0; i < log.length; i++) applyEntry(doc, log[i], undefined, tagAtFor ? tagAtFor(i, log[i]) : null);
    return doc;
  }


  // ---------------------------------------------------------------- notes, kinds, sources and the outline
  // Brainstorm is a board of sticky notes (ids n1, n2...), each with a kind
  // (a friendly category the student sees), an optional source and an
  // optional "goes with" link to another note. Every kind maps to a hidden
  // structure role; the structure check and "Suggest an order" work on roles.
  // The outline is an ordered list of items (o1, o2...) with levels 1-3; an
  // item made from a note keeps the note's id (from) and shows its kind and
  // source. Note and item texts are ordinary recorded fields.
  // Palette: light backgrounds under dark text (#1f2a25, contrast >= 4.5:1,
  // checked in tests) and a darker edge colour per family.
  var PALETTE = {
    green: ['#dff3e3', '#2e7d32'], blue: ['#dceafc', '#1565c0'], blue2: ['#d3ecf8', '#0277bd'], blue3: ['#e4e7fb', '#3949ab'], blue4: ['#e6f1fb', '#1976d2'],
    teal: ['#d6f2ef', '#00796b'], orange: ['#ffe6cc', '#e65100'], brown: ['#efe3d9', '#6d4c41'], purple: ['#ece1fa', '#6a1b9a'], red: ['#fde2df', '#c62828'],
    pink: ['#fbe0ea', '#ad1457'], yellow: ['#fff3b8', '#8d6e00'], grey: ['#eceff1', '#546e7a']
  };
  var PALETTE_KEYS = ['green', 'blue', 'blue2', 'blue3', 'blue4', 'teal', 'orange', 'brown', 'purple', 'red', 'pink', 'yellow', 'grey'];
  var INK = '#1f2a25';
  // Roles: hook, thesis, section, support, detail, counter, rebuttal, conclusion, research;
  // narrative: opening, character, setting, conflict, event, climax, resolution, reflection, ndetail.
  var ROLE_NAMES = {
    argument: { hook: 'Hook', thesis: 'Claim/Thesis', section: 'Reason', support: 'Evidence', detail: 'Explanation', counter: 'Counterargument', rebuttal: 'Rebuttal', conclusion: 'Conclusion', research: 'Still to research' },
    informative: { hook: 'Hook', thesis: 'Main idea', section: 'Subtopic', support: 'Fact/Example', detail: 'Explanation', conclusion: 'Conclusion', research: 'Still to research' },
    literary: { hook: 'Hook', thesis: 'Claim/Thesis', section: 'Point', support: 'Quote/Textual evidence', detail: 'Analysis', conclusion: 'Conclusion', research: 'Still to research' },
    narrative: { opening: 'Opening', character: 'Character', setting: 'Setting', conflict: 'Conflict', event: 'Event', climax: 'Climax', resolution: 'Resolution', reflection: 'Reflection', ndetail: 'Detail' },
    plain: {}
  };
  function K(id, name, role, color, hint, icon, ask) { var k = { id: id, name: name, role: role, color: color, hint: hint, icon: icon || '' }; if (ask) k.ask = ask; return k; }
  var Q_HINT = 'Exact words from a source; note who said it.', S_HINT = 'A number from a source: percent, amount, rate.', I_HINT = 'Your own thinking: why this matters or how the evidence proves the reason.';
  var PRESETS = {
    argument: { name: 'Argument', kinds: [
      K('hook', 'Hook idea', 'hook', 'pink', 'A surprising fact, question or moment to open with.'),
      K('claim', 'My claim', 'thesis', 'red', 'Your main position, in one sentence.'),
      K('reason', 'Reason', 'section', 'green', 'A reason that supports your claim.'),
      K('quote', 'Interesting quote', 'support', 'blue', Q_HINT, '“', 'source'),
      K('stat', 'Useful statistic', 'support', 'blue2', S_HINT, '#', 'source'),
      K('example', 'Example or story', 'support', 'blue3', 'A real example or short story that shows a reason.', '▸'),
      K('fact', 'Fact', 'support', 'blue4', 'A fact that backs up a reason.', '✓'),
      K('insight', 'Good insight', 'detail', 'teal', I_HINT, '★'),
      K('other', 'Other side', 'counter', 'orange', 'What someone who disagrees would say.'),
      K('answer', 'My answer to the other side', 'rebuttal', 'brown', 'Why the other side is wrong or missing something.'),
      K('wrap', 'Wrap-up idea', 'conclusion', 'purple', 'How you will end, and what readers should take away.'),
      K('question', 'Question to look up', 'research', 'yellow', 'Something you still need to find out.', '?')] },
    informative: { name: 'Informative/Explanatory', kinds: [
      K('hook', 'Hook idea', 'hook', 'pink', 'A surprising fact, question or moment to open with.'),
      K('main', 'Main idea', 'thesis', 'red', 'What your whole piece explains, in one sentence.'),
      K('subtopic', 'Subtopic', 'section', 'green', 'One part of the topic that gets its own paragraph.'),
      K('quote', 'Interesting quote', 'support', 'blue', Q_HINT, '“', 'source'),
      K('stat', 'Useful statistic', 'support', 'blue2', S_HINT, '#', 'source'),
      K('fact', 'Fact', 'support', 'blue4', 'A fact that explains a subtopic.', '✓'),
      K('example', 'Example', 'support', 'blue3', 'An example that makes a subtopic clear.', '▸'),
      K('insight', 'Good insight', 'detail', 'teal', 'Your own thinking: why this fact matters or what it shows.', '★'),
      K('wrap', 'Wrap-up', 'conclusion', 'purple', 'How you will end, and what readers should remember.'),
      K('question', 'Question to look up', 'research', 'yellow', 'Something you still need to find out.', '?')] },
    literary: { name: 'Literary analysis', kinds: [
      K('hook', 'Hook idea', 'hook', 'pink', 'An interesting way into the text: a question, a moment, a big idea.'),
      K('claim', 'My claim', 'thesis', 'red', 'What you will prove about the text, in one sentence.'),
      K('point', 'Point', 'section', 'green', 'One point that supports your claim.'),
      K('tquote', 'Quote from the text', 'support', 'blue', 'Exact words from the text. Add the page or line, e.g. (p. 12).', '“', 'page'),
      K('insight', 'Good insight', 'detail', 'teal', 'Your analysis: what the quote shows and why it matters.', '★'),
      K('connection', 'Connection', 'detail', 'blue3', 'A link to another part of the text, another text or real life.', '↔'),
      K('wrap', 'Wrap-up', 'conclusion', 'purple', 'How you will end, and why your claim matters.')] },
    narrative: { name: 'Narrative', kinds: [
      K('opening', 'Opening', 'opening', 'pink', 'How the story starts: a moment that pulls readers in.'),
      K('character', 'Character', 'character', 'red', 'Who is in the story and what they want.'),
      K('setting', 'Setting', 'setting', 'green', 'Where and when it happens.'),
      K('conflict', 'Conflict', 'conflict', 'orange', 'The problem or struggle.'),
      K('event', 'Event', 'event', 'blue', 'Something that happens next.'),
      K('climax', 'Climax', 'climax', 'red', 'The most intense moment.'),
      K('resolution', 'Resolution', 'resolution', 'purple', 'How it ends up.'),
      K('reflection', 'Reflection', 'reflection', 'teal', 'What it meant or what was learned.'),
      K('sensory', 'Sensory detail', 'ndetail', 'blue2', 'What you saw, heard, smelled, tasted or felt.', '✦'),
      K('dialogue', 'Dialogue idea', 'ndetail', 'blue3', 'Something a character could say.', '“')] },
    plain: { name: 'Plain colours', kinds: [
      K('green', 'Green', null, 'green', ''), K('blue', 'Blue', null, 'blue', ''), K('orange', 'Orange', null, 'orange', ''),
      K('purple', 'Purple', null, 'purple', ''), K('yellow', 'Yellow', null, 'yellow', ''), K('grey', 'Grey', null, 'grey', '')] }
  };
  var MAX_KINDS = 16;
  function presetKinds(p) { return copy((PRESETS[p] || PRESETS.argument).kinds); }
  function roleNames(cfg) { return ROLE_NAMES[cfg.categories.preset] || {}; }
  function isNote(f) { return /^n\d+$/.test(f); }
  function isItem(f) { return /^o\d+$/.test(f); }
  function isSrcField(f) { return /^m\d+[ab]$/.test(f); }
  function findIdx(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return i; return -1; }
  function findBy(list, id) { var i = findIdx(list, id); return i < 0 ? null : list[i]; }
  function moveIn(list, id, to) { var i = findIdx(list, id); if (i < 0) return; var x = list.splice(i, 1)[0]; to = Math.max(0, Math.min(list.length, Math.round(num(to)))); list.splice(to, 0, x); }
  function addField(doc, id, text, prov) { doc.fields[id] = str(text); doc.prov[id] = prov !== undefined && str(prov).length === str(text).length ? str(prov) : repeat('t', str(text).length); }
  function dropField(doc, id) { delete doc.fields[id]; delete doc.prov[id]; }
  function cleanKind(k) { k = k || {}; var c = PALETTE[k.color] ? k.color : 'grey'; return { id: str(k.id).slice(0, 20), name: str(k.name).slice(0, 40) || 'Kind', role: k.role ? str(k.role).slice(0, 20) : null, color: c, hint: str(k.hint).slice(0, 160), icon: str(k.icon).slice(0, 2), ask: k.ask ? str(k.ask).slice(0, 8) : undefined }; }
  // Structure events; all are moves or settings, never typing or pasting.
  function applyStruct(doc, e) {
    var i, it, n, x;
    switch (e.k) {
      case 'na': if (!isNote(e.id) || has(doc.fields, e.id)) return; addField(doc, e.id, ''); doc.notes.splice(Math.max(0, Math.min(doc.notes.length, Math.round(num(e.at, doc.notes.length)))), 0, { id: e.id, cat: str(e.cat) || null, src: null, link: null, qm: null }); return;
      case 'nd':
        i = findIdx(doc.notes, e.id); if (i < 0) return;
        n = doc.notes[i];
        for (x = 0; x < doc.outline.length; x++) if (doc.outline[x].from === n.id) { doc.outline[x].cat = n.cat; doc.outline[x].src = n.src; doc.outline[x].from = null; }
        for (x = 0; x < doc.notes.length; x++) if (doc.notes[x].link === n.id) doc.notes[x].link = null;
        doc.notes.splice(i, 1); dropField(doc, e.id); return;
      case 'nm': moveIn(doc.notes, e.id, e.to); return;
      case 'ng':   // group by kind: a new order of the same notes
        if (!isArr(e.ord)) return;
        x = [];
        for (i = 0; i < e.ord.length; i++) { n = findBy(doc.notes, e.ord[i]); if (n && x.indexOf(n) < 0) x.push(n); }
        for (i = 0; i < doc.notes.length; i++) if (x.indexOf(doc.notes[i]) < 0) x.push(doc.notes[i]);
        doc.notes = x; doc.view = 'grouped'; return;
      case 'nv': doc.view = e.mode === 'grouped' ? 'grouped' : 'board'; return;
      case 'nk': n = findBy(doc.notes, e.id); if (n) n.cat = e.cat ? str(e.cat) : null; return;
      case 'nl': n = findBy(doc.notes, e.id); if (n) n.link = e.to && e.to !== e.id && findBy(doc.notes, e.to) ? str(e.to) : null; return;
      case 'ns': n = findBy(doc.notes, e.id); if (n) n.src = e.src ? str(e.src) : null; return;
      case 'nq': n = findBy(doc.notes, e.id); if (n) n.qm = e.q === 'q' || e.q === 'p' ? e.q : null; return;
      case 'ki': if (isArr(e.cats)) { doc.cats = []; for (i = 0; i < e.cats.length && i < MAX_KINDS; i++) doc.cats.push(cleanKind(e.cats[i])); } return;
      case 'kr': n = findBy(doc.cats, e.id); if (n) n.name = str(e.name).slice(0, 40) || n.name; return;
      case 'kc': n = findBy(doc.cats, e.id); if (n && PALETTE[e.color]) n.color = e.color; return;
      case 'ka': if (doc.cats.length < MAX_KINDS && !findBy(doc.cats, e.id)) doc.cats.push(cleanKind({ id: e.id, name: e.name, role: e.role, color: e.color, hint: '' })); return;
      case 'sa': if (!/^m\d+$/.test(str(e.id)) || findBy(doc.srcs, e.id)) return; doc.srcs.push({ id: e.id }); addField(doc, e.id + 'a', ''); addField(doc, e.id + 'b', ''); return;
      case 'ob':   // outline items from notes (first visit, then new notes appended)
        if (!isArr(e.items)) return;
        for (i = 0; i < e.items.length; i++) {
          x = e.items[i] || []; if (!isItem(x[0]) || has(doc.fields, x[0])) continue;
          n = has(doc.fields, x[1]) ? x[1] : null;
          addField(doc, x[0], n ? doc.fields[n] : '', n ? doc.prov[n] : '');
          doc.outline.push({ id: x[0], lv: 1, from: n, nw: !!e.nw });
          if (n) doc.used[n] = 1;
        }
        return;
      case 'oi': if (!isItem(e.id) || has(doc.fields, e.id)) return; addField(doc, e.id, ''); doc.outline.splice(Math.max(0, Math.min(doc.outline.length, Math.round(num(e.at, doc.outline.length)))), 0, { id: e.id, lv: Math.max(1, Math.min(3, Math.round(num(e.lv, 1)))), from: null, nw: false }); return;
      case 'od': i = findIdx(doc.outline, e.id); if (i < 0) return; doc.outline.splice(i, 1); dropField(doc, e.id); return;
      case 'om': it = findBy(doc.outline, e.id); if (!it) return; moveIn(doc.outline, e.id, e.to); it.nw = false; return;
      case 'ol': it = findBy(doc.outline, e.id); if (!it) return; it.lv = Math.max(1, Math.min(3, Math.round(num(e.lv, 1)))); it.nw = false; return;
      case 'og':   // "Suggest an order" accepted: one recorded arrangement
        if (!isArr(e.ord)) return;
        if (isArr(e.del)) for (i = 0; i < e.del.length; i++) { x = findIdx(doc.outline, e.del[i]); if (x >= 0 && !str(doc.fields[e.del[i]]).replace(/\s/g, '')) { doc.outline.splice(x, 1); dropField(doc, e.del[i]); } }
        var out = [];
        for (i = 0; i < e.ord.length; i++) {
          x = e.ord[i] || []; it = findBy(doc.outline, x[0]);
          if (!it && isItem(x[0]) && x[2] && !has(doc.fields, x[0])) { addField(doc, x[0], ''); it = { id: x[0], lv: 1, from: null, nw: false, hd: str(x[2]).slice(0, 60) }; }
          if (!it || out.indexOf(it) >= 0) continue;
          it.lv = Math.max(1, Math.min(3, Math.round(num(x[1], 1)))); it.nw = false;
          out.push(it);
        }
        for (i = 0; i < doc.outline.length; i++) if (out.indexOf(doc.outline[i]) < 0) out.push(doc.outline[i]);
        doc.outline = out;
        if (e.th && has(doc.fields, e.th) && !str(doc.fields.th).replace(/\s/g, '')) { doc.fields.th = doc.fields[e.th]; doc.prov.th = doc.prov[e.th]; }
        doc.sug = num(doc.sug) + 1;
        return;
    }
  }
  // Effective levels: an item can be at most one level deeper than the one before it.
  function levels(outline) { var out = [], prev = 0, i, lv; for (i = 0; i < outline.length; i++) { lv = Math.max(1, Math.min(3, num(outline[i].lv, 1), prev + 1)); out.push(lv); prev = lv; } return out; }
  // Numbers like 1. / a. / i. per level.
  function outlineLabels(outline) {
    var lv = levels(outline), c = [0, 0, 0], out = [], i, ROM = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
    for (i = 0; i < lv.length; i++) {
      c[lv[i] - 1]++; if (lv[i] < 3) c[2] = 0; if (lv[i] < 2) c[1] = 0;
      out.push(lv[i] === 1 ? c[0] + '.' : lv[i] === 2 ? String.fromCharCode(96 + Math.min(26, c[1])) + '.' : (ROM[c[2] - 1] || c[2]) + '.');
    }
    return out;
  }
  function kindOf(doc, id) { return id ? findBy(doc.cats, id) : null; }
  function noteKind(doc, n) { return n ? kindOf(doc, n.cat) : null; }
  function itemInfo(doc, it) {   // the kind and source an outline item shows (live from its note)
    var n = it && it.from ? findBy(doc.notes, it.from) : null;
    return { kind: kindOf(doc, n ? n.cat : it && it.cat), src: n ? n.src : it && it.src, note: n };
  }
  function roleOf(doc, n) { var k = noteKind(doc, n); return k ? k.role : null; }
  function srcLabel(doc, cfg, ref) {
    ref = str(ref); var m;
    if ((m = /^t(\d+)$/.exec(ref)) && cfg.sources[+m[1]]) return cfg.sources[+m[1]].title.split(':')[0].replace(/^\s+|\s+$/g, '').slice(0, 30) || 'Source';
    if (/^m\d+$/.test(ref)) { var i = findIdx(doc.srcs, ref), t = str(doc.fields[ref + 'a']).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''); return t ? (t.length > 28 ? t.slice(0, 27) + '…' : t) : 'My source ' + (i + 1); }
    return '';
  }
  function noteLabel(doc, id) { var i = findIdx(doc.notes, id); return i < 0 ? 'a deleted note' : 'Note ' + (i + 1); }
  function noteText(doc, id) { return str(doc.fields[id]); }
  function initDocKinds(cfg) { return presetKinds(cfg.categories.preset); }

  // Which notes (board order) does each section/counter note get? Linked, or
  // the nearest section before it on the board.
  function assign(doc, isParent, isChild) {
    var map = {}, last = null, i, n, p;
    for (i = 0; i < doc.notes.length; i++) map[doc.notes[i].id] = [];
    for (i = 0; i < doc.notes.length; i++) {
      n = doc.notes[i];
      if (isParent(n)) { last = n.id; continue; }
      if (!isChild(n)) continue;
      p = n.link && findBy(doc.notes, n.link) && isParent(findBy(doc.notes, n.link)) ? n.link : last;
      if (p) map[p].push(n.id); else (map[''] = map[''] || []).push(n.id);
    }
    return map;
  }
  // The board's structure check: gentle messages, never blocking.
  function structureCheck(doc, cfg) {
    var p = cfg.categories.preset, R = roleNames(cfg), out = [], i, n, has1 = {}, byRole = {};
    if (p === 'plain' || !doc.notes.length) return out;
    for (i = 0; i < doc.notes.length; i++) { var r = roleOf(doc, doc.notes[i]); if (r) { has1[r] = 1; (byRole[r] = byRole[r] || []).push(doc.notes[i]); } }
    function nm(id) { var k = kindOf(doc, id); return k ? k.name : ''; }
    function firstKind(role) { for (var j = 0; j < doc.cats.length; j++) if (doc.cats[j].role === role) return doc.cats[j].name; return R[role] || role; }
    if (p === 'narrative') {
      ['opening', 'conflict', 'climax', 'resolution'].forEach(function (r) { if (!has1[r]) out.push({ id: 'no-' + r, msg: 'No ' + firstKind(r) + ' yet.' }); });
      return out;
    }
    if (!has1.thesis && !str(doc.fields.th).replace(/\s/g, '')) out.push({ id: 'no-thesis', msg: 'No “' + firstKind('thesis') + '” note yet: your main ' + (p === 'informative' ? 'idea' : 'position') + ' in one sentence.' });
    var secs = byRole.section || [];
    if (secs.length < 2) out.push({ id: 'few-sections', msg: (secs.length ? 'Only one ' : 'No ') + R.section.toLowerCase() + (secs.length ? '' : ' yet') + '. Strong essays usually have at least two.' });
    var sup = assign(doc, function (x) { return roleOf(doc, x) === 'section'; }, function (x) { return roleOf(doc, x) === 'support'; });
    for (i = 0; i < secs.length; i++) if (!sup[secs[i].id].length) out.push({ id: 'no-support-' + (i + 1), msg: firstKind('section') + ' ' + (i + 1) + ' has no ' + R.support.toLowerCase() + ' yet.' });
    if (p === 'argument') {
      if (!has1.counter) out.push({ id: 'no-counter', msg: 'No “' + firstKind('counter') + '” note yet. Strong argument essays answer the other side.' });
      else { var rb = assign(doc, function (x) { return roleOf(doc, x) === 'counter'; }, function (x) { return roleOf(doc, x) === 'rebuttal'; }); for (i = 0; i < byRole.counter.length; i++) if (!rb[byRole.counter[i].id].length) { out.push({ id: 'no-rebuttal', msg: 'The other side has no answer yet. Add a “' + firstKind('rebuttal') + '” note.' }); break; } }
    }
    if (!has1.conclusion) out.push({ id: 'no-conclusion', msg: 'No “' + firstKind('conclusion') + '” note yet.' });
    // evidence kinds that ask for a source
    var missing = {};
    for (i = 0; i < doc.notes.length; i++) { n = doc.notes[i]; var k = noteKind(doc, n); if (k && k.ask === 'source' && !n.src && words(doc.fields[n.id])) missing[k.id] = (missing[k.id] || 0) + 1; }
    for (i = 0; i < doc.cats.length; i++) if (missing[doc.cats[i].id]) { var c = missing[doc.cats[i].id], word = doc.cats[i].id === 'stat' ? (c === 1 ? 'statistic' : 'statistics') : doc.cats[i].id === 'quote' ? (c === 1 ? 'quote' : 'quotes') : doc.cats[i].name.toLowerCase() + ' note' + (c === 1 ? '' : 's'); out.push({ id: 'nosrc-' + doc.cats[i].id, msg: c + ' ' + word + ' ' + (c === 1 ? 'has' : 'have') + ' no source yet.' }); }
    if (byRole.research && byRole.research.length) out.push({ id: 'research', msg: 'Still to research: ' + plural(byRole.research.length, 'question') + '.' });
    return out;
  }
  // "Suggest an order": the preset's skeleton built from the outline items.
  var HD = { intro: 'Introduction', conclusion: 'Conclusion', unplaced: 'Unplaced: drag these where they fit' };
  function suggestOutline(doc, cfg, nextNum) {
    var p = cfg.categories.preset, R = roleNames(cfg), ord = [], seen = {}, del = [], next = num(nextNum, 0), i, j, it, th = null;
    function newId() { next++; var id = 'o' + next; while (has(doc.fields, id)) { next++; id = 'o' + next; } return id; }
    var items = doc.outline.slice(), byNote = {}, noteOrder = {};
    for (i = 0; i < doc.notes.length; i++) noteOrder[doc.notes[i].id] = i;
    for (i = 0; i < items.length; i++) if (items[i].from) byNote[items[i].from] = items[i];
    for (i = 0; i < items.length; i++) if (items[i].hd && !str(doc.fields[items[i].id]).replace(/\s/g, '')) del.push(items[i].id);
    function role(x) { var inf = itemInfo(doc, x); return inf.kind ? inf.kind.role : null; }
    function put(x, lv) { if (!x || seen[x.id]) return; seen[x.id] = 1; ord.push([x.id, lv]); }
    function head(label, lv) { var id = newId(); ord.push([id, lv, label]); return id; }
    // items in board order (items without a note keep their outline order, after the notes)
    var sorted = items.filter(function (x) { return !(x.hd && del.indexOf(x.id) >= 0); });
    sorted.sort(function (a, b) { var x = a.from && has(noteOrder, a.from) ? noteOrder[a.from] : 1e6 + items.indexOf(a), y = b.from && has(noteOrder, b.from) ? noteOrder[b.from] : 1e6 + items.indexOf(b); return x - y; });
    function linkOf(x) { var n = x.from ? findBy(doc.notes, x.from) : null; return n && n.link ? byNote[n.link] || null : null; }
    function children(parents, isChild, parentOk) {   // linked or nearest preceding parent (in board order)
      var map = {}, last = null, rest = [], k;
      for (k = 0; k < sorted.length; k++) {
        var x = sorted[k];
        if (parentOk(x)) { last = x; map[x.id] = map[x.id] || []; continue; }
        if (!isChild(x)) continue;
        var l = linkOf(x), par = l && parentOk(l) ? l : last;
        if (par) (map[par.id] = map[par.id] || []).push(x); else rest.push(x);
      }
      return { map: map, rest: rest };
    }
    if (p === 'plain') return null;
    if (p === 'narrative') {
      var orderRoles = ['opening', ['setting', 'character'], 'conflict', 'event', 'climax', 'resolution', 'reflection'];
      var nd = children(null, function (x) { return role(x) === 'ndetail'; }, function (x) { var r = role(x); return r === 'event' || r === 'setting'; });
      for (i = 0; i < orderRoles.length; i++) {
        var rs = [].concat(orderRoles[i]);
        for (j = 0; j < sorted.length; j++) if (rs.indexOf(role(sorted[j])) >= 0) { put(sorted[j], 1); (nd.map[sorted[j].id] || []).forEach(function (c) { put(c, 2); }); }
      }
      var left = sorted.filter(function (x) { return !seen[x.id]; });
      if (left.length) { head(HD.unplaced, 1); for (j = 0; j < left.length; j++) put(left[j], 2); }
      return { ord: ord, del: del, th: null, next: next };
    }
    // argument, informative, literary
    var claim = null;
    for (j = 0; j < sorted.length; j++) if (role(sorted[j]) === 'thesis') { claim = sorted[j]; break; }
    if (claim && claim.from && !str(doc.fields.th).replace(/\s/g, '')) th = claim.from;
    head(HD.intro, 1);
    for (j = 0; j < sorted.length; j++) if (role(sorted[j]) === 'hook') put(sorted[j], 2);
    for (j = 0; j < sorted.length; j++) if (role(sorted[j]) === 'thesis') put(sorted[j], 2);
    var sup = children(null, function (x) { return role(x) === 'support'; }, function (x) { return role(x) === 'section'; });
    var det = children(null, function (x) { return role(x) === 'detail'; }, function (x) { var r = role(x); return r === 'section' || r === 'support'; });
    var secs = sorted.filter(function (x) { return role(x) === 'section'; });
    if (!secs.length) head('Add a ' + (R.section || 'reason').toLowerCase(), 1);
    for (i = 0; i < secs.length; i++) {
      put(secs[i], 1);
      (sup.map[secs[i].id] || []).forEach(function (s) { put(s, 2); (det.map[s.id] || []).forEach(function (d) { put(d, 3); }); });
      (det.map[secs[i].id] || []).forEach(function (d) { put(d, 2); });
    }
    if (p === 'argument') {
      var rb = children(null, function (x) { return role(x) === 'rebuttal'; }, function (x) { return role(x) === 'counter'; });
      for (j = 0; j < sorted.length; j++) if (role(sorted[j]) === 'counter') { put(sorted[j], 1); (rb.map[sorted[j].id] || []).forEach(function (c) { put(c, 2); }); }
    }
    head(HD.conclusion, 1);
    for (j = 0; j < sorted.length; j++) if (role(sorted[j]) === 'conclusion') put(sorted[j], 2);
    var rest = sorted.filter(function (x) { return !seen[x.id]; });
    if (rest.length) { head(HD.unplaced, 1); for (j = 0; j < rest.length; j++) put(rest[j], 2); }
    return { ord: ord, del: del, th: th, next: next };
  }
  // Which structure parts the outline has (review, and the optional completion check).
  function outlineParts(doc, cfg) {
    var p = cfg.categories.preset, R = roleNames(cfg), lv = levels(doc.outline), out = [], i, j;
    if (p === 'plain') return out;
    function role(x) { var inf = itemInfo(doc, x); return inf.kind ? inf.kind.role : null; }
    function filled(x) { return !!words(doc.fields[x.id]); }
    if (p === 'narrative') {
      ['opening', 'conflict', 'climax', 'resolution'].forEach(function (r) { var ok = false; for (i = 0; i < doc.outline.length; i++) if (role(doc.outline[i]) === r && filled(doc.outline[i])) ok = true; out.push({ id: r, label: R[r], ok: ok }); });
      return out;
    }
    out.push({ id: 'thesis', label: R.thesis + ' (thesis box)', ok: words(doc.fields.th) >= 3 });
    var secs = 0, withSup = 0;
    for (i = 0; i < doc.outline.length; i++) {
      if (role(doc.outline[i]) !== 'section' || !filled(doc.outline[i])) continue;
      secs++;
      for (j = i + 1; j < doc.outline.length && lv[j] > lv[i]; j++) if (role(doc.outline[j]) === 'support' && filled(doc.outline[j])) { withSup++; break; }
    }
    out.push({ id: 'sections', label: '2+ ' + R.section.toLowerCase() + 's with ' + R.support.toLowerCase() + ' under them', ok: withSup >= 2, have: withSup + ' of ' + secs });
    if (p === 'argument') {
      var c = false; for (i = 0; i < doc.outline.length; i++) if (role(doc.outline[i]) === 'counter' && filled(doc.outline[i])) c = true;
      out.push({ id: 'counter', label: R.counter, ok: c });
    }
    var concl = false;
    for (i = 0; i < doc.outline.length; i++) { var it = doc.outline[i]; if ((role(it) === 'conclusion' && filled(it)) || (it.hd === HD.conclusion && i + 1 < doc.outline.length && lv[i + 1] > lv[i] && filled(doc.outline[i + 1]))) concl = true; }
    out.push({ id: 'conclusion', label: R.conclusion, ok: concl });
    return out;
  }
  // Main points with something under them (level 1 items followed by a deeper item with words).
  function mainPoints(doc) {
    var lv = levels(doc.outline), n = 0, i, j;
    for (i = 0; i < doc.outline.length; i++) if (lv[i] === 1) { for (j = i + 1; j < doc.outline.length && lv[j] > 1; j++) if (words(doc.fields[doc.outline[j].id])) { n++; break; } }
    return n;
  }
  function outlineWords(doc) { var n = words(doc.fields.th), i; for (i = 0; i < doc.outline.length; i++) n += words(doc.fields[doc.outline[i].id]); return n; }
  function breakdown(doc, cfg) {
    var R = roleNames(cfg), byKind = {}, byRole = {}, i, k, n = 0;
    for (i = 0; i < doc.notes.length; i++) {
      if (!words(doc.fields[doc.notes[i].id])) continue;
      n++; k = noteKind(doc, doc.notes[i]);
      var kn = k ? k.name : 'No kind', rn = k && k.role ? (R[k.role] || k.role) : 'No role';
      byKind[kn] = (byKind[kn] || 0) + 1;
      (byRole[rn] = byRole[rn] || {})[kn] = (byRole[rn][kn] || 0) + 1;
    }
    return { notes: n, byKind: byKind, byRole: byRole };
  }

  // ---------------------------------------------------------------- recording
  // The student page and the simulator record through this, so the log and
  // the doc (text + provenance) always agree with a replay of the log.
  function Recorder(log, doc) { this.log = log; this.doc = doc; this.cur = null; }
  Recorder.prototype.key = function (f, p, ch, t) {
    var d = this.doc, c = this.cur, i, e, last = this.log[this.log.length - 1];
    if (!has(d.fields, f)) return;
    if (isItem(f)) { var oi = findBy(d.outline, f); if (oi) oi.nw = false; }
    for (i = 0; i < ch.length; i++) {
      var one = ch === '\b' ? '\b' : ch.charAt(i);
      if (one === '\b' && p <= 0) return;
      if (c && last === c.e && c.e.f === f && c.caret === p && t >= c.lastT && t - c.lastT <= T.RUN_SPLIT_MS) {
        c.e.s += one; c.e.g += encGap(i ? 0 : t - c.lastT);
      } else {
        e = { k: 'r', f: f, t: Math.round(t), p: p, s: one, g: encGap(0) };
        this.log.push(e); last = e;
        this.cur = c = { e: e, caret: p, lastT: t };
      }
      c.lastT = t;
      if (one === '\b') { d.fields[f] = splice(d.fields[f], p - 1, 1, ''); d.prov[f] = splice(d.prov[f], p - 1, 1, ''); p--; }
      else { d.fields[f] = splice(d.fields[f], p, 0, one); d.prov[f] = splice(d.prov[f], p, 0, 't'); p++; }
      c.caret = p;
      if (ch === '\b') break;
    }
  };
  Recorder.prototype.edit = function (f, t, p, n, ins, cls, pv) {
    if (!has(this.doc.fields, f)) return null;
    var e = { k: 'e', f: f, t: Math.round(t), p: p, n: n, i: str(ins), c: cls };
    if (pv && pv.length === e.i.length && pv !== repeat(CLASS_TAG[cls] || 't', pv.length)) e.pv = rle(pv);
    this.log.push(e); this.cur = null;
    applyEntry(this.doc, e);
    return e;
  };
  Recorder.prototype.event = function (e) { e.t = Math.round(num(e.t)); this.log.push(e); this.cur = null; applyEntry(this.doc, e); return e; };
  // The change from text a to text b as one splice: position, deleted count,
  // inserted text. caret (where the caret ends up in b) picks the right spot
  // when the same character repeats.
  function textDiff(a, b, caret) {
    var la = a.length, lb = b.length, p = 0, s = 0;
    var max = Math.min(la, lb);
    if (caret !== undefined && caret !== null) {
      // the inserted text ends at the caret: suffix = b after the caret
      var sfx = lb - caret;
      if (sfx >= 0 && sfx <= la && a.slice(la - sfx) === b.slice(caret)) {
        while (p < caret && p < la - sfx && a.charAt(p) === b.charAt(p)) p++;
        return { p: p, n: la - sfx - p, ins: b.slice(p, caret) };
      }
    }
    while (p < max && a.charAt(p) === b.charAt(p)) p++;
    while (s < max - p && a.charAt(la - 1 - s) === b.charAt(lb - 1 - s)) s++;
    return { p: p, n: la - s - p, ins: b.slice(p, lb - s) };
  }

  // ---------------------------------------------------------------- statistics
  function stats(log, cfg) {
    var st = { citedChars: 0, typedChars: 0, backspaces: 0, pastedChars: 0, pastesOut: 0, pasteAttempts: 0, refusedChars: 0, movedChars: 0, moves: 0, quotedChars: 0, quotes: 0,
      insertedChars: 0, inserts: 0, dictChars: 0, fixes: 0, deletes: 0, undos: 0, sessions: 0, awayCount: 0, awayMs: 0, activeMs: 0, lastT: 0, keys: 0,
      typedBy: {}, pastes: [], attempts: [], inserts_: [] }, i, e, j, s, prevT = null, stage = '';
    function tick(t) { t = num(t); if (prevT !== null && t >= prevT) st.activeMs += Math.min(t - prevT, 60000); prevT = t; if (t > st.lastT) st.lastT = t; }
    for (i = 0; i < log.length; i++) {
      e = log[i]; if (!e || typeof e !== 'object') continue;
      if (e.k === 'g') stage = str(e.to);
      if (e.k === 'r') {
        s = str(e.s); var gaps = decGaps(e.g), t = num(e.t);
        for (j = 0; j < s.length; j++) {
          t += j === 0 ? 0 : num(gaps[j]);
          tick(t); st.keys++;
          if (s.charAt(j) === '\b') st.backspaces++; else { st.typedChars++; st.typedBy[e.f] = (st.typedBy[e.f] || 0) + 1; }
        }
        continue;
      }
      tick(e.t);
      if (e.k === 's') st.sessions++;
      else if (e.k === 'a') st.awayCount++;
      else if (e.k === 'b') st.awayMs += num(e.ms);
      else if (e.k === 'x') { st.pasteAttempts++; st.refusedChars += num(e.n); if (st.attempts.length < 40) st.attempts.push({ t: num(e.t), f: str(e.f), n: num(e.n), why: str(e.why), x: str(e.x).slice(0, 160), stage: stageOf(e.f) || stage }); }
      else if (e.k === 'e') {
        var n = str(e.i).length, item = { t: num(e.t), f: str(e.f), n: n, c: str(e.c), x: str(e.i).slice(0, 160), stage: stageOf(e.f) || stage };
        if (e.c === 'paste') { st.pastesOut++; st.pastedChars += n; if (e.cs) { st.citedChars += n; item.cs = 1; } if (st.pastes.length < 40) st.pastes.push(item); }
        else if (e.c === 'move') { st.moves++; st.movedChars += n; if (st.inserts_.length < 60) st.inserts_.push(item); }
        else if (e.c === 'quote') { st.quotes++; st.quotedChars += n; if (st.inserts_.length < 60) st.inserts_.push(item); }
        else if (e.c === 'ins' || e.c === 'ext' || e.c === 'dict') { st.inserts++; st.insertedChars += n; if (e.c === 'dict') st.dictChars += n; if (st.inserts_.length < 60) st.inserts_.push(item); }
        else if (e.c === 'fix') st.fixes++;
        else if (e.c === 'del') st.deletes++;
        else if (e.c === 'undo' || e.c === 'redo') st.undos++;
      }
    }
    st.pasteShare = share(st.pastedChars, st.typedChars);
    st.others = st.inserts_; delete st.inserts_;
    if (!st.sessions) st.sessions = 1;
    return st;
  }

  // ---------------------------------------------------------------- text helpers
  var SENT_END = /[.!?]+["'”’)]*(?=\s|$)/g;
  function sentences(text) {
    var out = [], re = /[^.!?\n]+(?:[.!?]+["'”’)]*|$)/g, m, s;
    text = str(text);
    while ((m = re.exec(text))) { s = m[0].replace(/^\s+|\s+$/g, ''); if (s) out.push(s); if (m[0] === '') re.lastIndex++; }
    return out;
  }
  function completeSentences(text) {   // sentences of 4+ words that end with . ! or ?
    var n = 0, ss = sentences(text), i;
    for (i = 0; i < ss.length; i++) if (/[.!?]["'”’)]*$/.test(ss[i]) && words(ss[i]) >= 4) n++;
    return n;
  }
  function paragraphs(text) { return str(text).split(/\n\s*\n|\n/).map(function (p) { return p.replace(/^\s+|\s+$/g, ''); }).filter(function (p) { return p; }); }
  function shingles(text, k) {
    var w = wordList(str(text).toLowerCase()), out = {}, n = 0, i;
    for (i = 0; i + k <= w.length; i++) { var key = w.slice(i, i + k).join(' '); if (!out[key]) { out[key] = 1; n++; } }
    return { set: out, n: n };
  }

  // ---------------------------------------------------------------- word diff
  // Tokens are words with the whitespace that follows them; an LCS on the
  // trimmed words. Big inputs fall back to sentences first.
  function tokens(t) { var m = str(t).match(/\s+|[^\s]+\s*/g) || []; return m; }
  function lcsOps(A, B, key) {
    var n = A.length, m = B.length, a = 0, ops = [], i, j;
    while (a < n && a < m && key(A[a]) === key(B[a])) a++;
    var zn = n, zm = m;
    while (zn > a && zm > a && key(A[zn - 1]) === key(B[zm - 1])) { zn--; zm--; }
    for (i = 0; i < a; i++) ops.push(['=', A[i], B[i]]);
    var N = zn - a, M = zm - a, mid = [];
    if (N && M && (N + 1) * (M + 1) <= 6000000) {
      var W = M + 1, L = (N + 1) * W < 65536 * 64 ? new Uint16Array((N + 1) * W) : new Uint32Array((N + 1) * W);
      for (i = N - 1; i >= 0; i--) for (j = M - 1; j >= 0; j--) L[i * W + j] = key(A[a + i]) === key(B[a + j]) ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
      i = 0; j = 0;
      while (i < N && j < M) {
        if (key(A[a + i]) === key(B[a + j])) { mid.push(['=', A[a + i], B[a + j]]); i++; j++; }
        else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) { mid.push(['-', A[a + i]]); i++; }
        else { mid.push(['+', B[a + j]]); j++; }
      }
      for (; i < N; i++) mid.push(['-', A[a + i]]);
      for (; j < M; j++) mid.push(['+', B[a + j]]);
    } else if (N || M) {
      mid = null;
    }
    return { pre: ops, mid: mid, a: a, zn: zn, zm: zm };
  }
  function diffTokens(A, B, depth) {
    var key = function (t) { return t.replace(/\s+$/, ''); };
    var r = lcsOps(A, B, key), ops = r.pre, i;
    if (r.mid) ops = ops.concat(r.mid);
    else {
      // Too big for one table: diff sentences, then words inside changed ones.
      var As = groupSent(A.slice(r.a, r.zn)), Bs = groupSent(B.slice(r.a, r.zm));
      var sk = function (g) { return g.join('').replace(/\s+/g, ' ').replace(/\s$/, ''); };
      var s = lcsOps(As, Bs, sk), all = s.pre.concat(s.mid || []), pendA = [], pendB = [];
      if (!s.mid) { all = []; for (i = 0; i < As.length; i++) all.push(['-', As[i]]); for (i = 0; i < Bs.length; i++) all.push(['+', Bs[i]]); }
      var flush = function () {
        if (pendA.length || pendB.length) {
          var a2 = [].concat.apply([], pendA), b2 = [].concat.apply([], pendB);
          if (depth < 1 && a2.length * b2.length <= 6000000) ops = ops.concat(diffTokens(a2, b2, depth + 1));
          else { for (var x = 0; x < a2.length; x++) ops.push(['-', a2[x]]); for (x = 0; x < b2.length; x++) ops.push(['+', b2[x]]); }
        }
        pendA = []; pendB = [];
      };
      for (i = 0; i < all.length; i++) {
        if (all[i][0] === '=') { flush(); for (var q = 0; q < all[i][1].length; q++) ops.push(['=', all[i][1][q], all[i][2][q]]); }
        else if (all[i][0] === '-') pendA.push(all[i][1]); else pendB.push(all[i][1]);
      }
      flush();
    }
    for (i = r.zn, r.zm; i < A.length; i++) ops.push(['=', A[i], B[r.zm + (i - r.zn)]]);
    return ops;
  }
  function groupSent(toks) {
    var out = [], cur = [], i;
    for (i = 0; i < toks.length; i++) { cur.push(toks[i]); if (/[.!?]["'”’)]*\s*$/.test(toks[i]) || /\n/.test(toks[i])) { out.push(cur); cur = []; } }
    if (cur.length) out.push(cur);
    return out;
  }
  function diffWords(a, b) {
    var ops = diffTokens(tokens(a), tokens(b), 0), added = 0, removed = 0, same = 0, i;
    for (i = 0; i < ops.length; i++) { var w = words(ops[i][1]); if (ops[i][0] === '+') added += w; else if (ops[i][0] === '-') removed += w; else same += w; }
    var tot = words(a) + words(b);
    return { ops: ops, added: added, removed: removed, same: same, changed: added + removed, pct: tot ? Math.round((added + removed) / tot * 100) : 0 };
  }

  // ---------------------------------------------------------------- checklist (completion only)
  function finalText(fields, cfg) { return str(fields[finalField(cfg, fields)]); }
  function checklist(doc, cfg, seeded) {
    var out = [], st = cfg.stages, fields = doc.fields, n, i, ok, w;
    if (st.brainstorm.on) {
      var notes = 0, sourced = 0, kinds = {}, nk = 0;
      w = 0;
      for (i = 0; i < doc.notes.length; i++) { var nw = words(fields[doc.notes[i].id]); if (!nw) continue; notes++; w += nw; if (doc.notes[i].src) sourced++; if (doc.notes[i].cat && !kinds[doc.notes[i].cat]) { kinds[doc.notes[i].cat] = 1; nk++; } }
      var bm = st.brainstorm, parts = [];
      if (bm.minNotes) parts.push(plural(bm.minNotes, 'note')); if (bm.minWords) parts.push(plural(bm.minWords, 'word'));
      out.push({ id: 'brainstorm', label: 'Brainstorm: at least ' + (parts.join(' and ') || '1 note'), std: 'W.5', pass: notes >= Math.max(1, bm.minNotes) && w >= bm.minWords, have: plural(notes, 'note') + ', ' + plural(w, 'word'), hint: 'Add sticky notes with your ideas: reasons, evidence, questions.' });
      if (bm.minSourced) out.push({ id: 'sources', label: 'At least ' + plural(bm.minSourced, 'note') + ' with a source', std: 'W.8', pass: sourced >= bm.minSourced, have: sourced + ' with a source', hint: 'Use Source on a note to say where the idea came from.' });
      if (bm.minKinds) out.push({ id: 'kinds', label: 'Notes of at least ' + plural(bm.minKinds, 'different kind'), std: 'W.5', pass: nk >= bm.minKinds, have: plural(nk, 'kind'), hint: 'Give your notes kinds (Reason, Fact, Other side...).' });
    }
    if (st.outline.on) {
      n = outlineWords(doc); var mp = mainPoints(doc), om = st.outline;
      ok = words(fields.th) >= 3 && n >= Math.max(1, om.minWords) && mp >= om.minMainPoints;
      out.push({ id: 'outline', label: 'Outline: a thesis, ' + plural(om.minWords, 'word') + (om.minMainPoints ? ', ' + om.minMainPoints + '+ main points with something under them' : ''), std: 'W.5', pass: ok, have: (words(fields.th) >= 3 ? 'thesis, ' : 'no thesis yet, ') + n + ' words, ' + plural(mp, 'main point'), hint: 'Write your thesis, then indent details under your main points (Tab).' });
      if (cfg.categories.preset !== 'plain' && (om.requireStructure || om.requireCounter)) {
        var parts2 = outlineParts(doc, cfg), need = [], miss = [];
        for (i = 0; i < parts2.length; i++) { var isC = parts2[i].id === 'counter'; if ((isC && om.requireCounter) || (!isC && om.requireStructure)) { need.push(parts2[i].label); if (!parts2[i].ok) miss.push(parts2[i].label); } }
        if (need.length) out.push({ id: 'structure', label: 'Outline has: ' + need.join(', '), std: 'W.5', pass: !miss.length, have: miss.length ? 'missing ' + miss.join(', ') : 'all there', hint: 'Try “Suggest an order”, then fill the empty parts.' });
      }
    }
    if (st.draft.on) { n = words(fields.dr); out.push({ id: 'draft', label: 'Draft: at least ' + plural(st.draft.minWords, 'word'), std: 'W.5, W.10', pass: n >= Math.max(1, st.draft.minWords), have: n + ' words', hint: 'Keep drafting: at least ' + plural(st.draft.minWords, 'word') + '.' }); }
    if (st.revise.on) {
      var ch = st.draft.on ? diffWords(fields.dr, fields.fi).changed : words(fields.fi);
      out.push({ id: 'revise', label: st.draft.on ? 'Revision: change at least ' + plural(st.revise.minChangedWords, 'word') : 'Final essay written', std: 'W.5', pass: !!seeded && ch >= Math.max(1, st.revise.minChangedWords) && words(fields.fi) > 0, have: seeded ? ch + ' words changed' : 'not started', hint: st.draft.on ? 'Revise: change, add or cut at least ' + plural(st.revise.minChangedWords, 'word') + ' of your draft.' : 'Write your essay in Revise.' });
    }
    if (st.reflect.on) {
      ok = true; var qs = cfg.reflectionQuestions, done = 0;
      for (i = 0; i < qs.length; i++) { if (words(fields['r' + (i + 1)]) >= Math.max(1, st.reflect.minWords)) done++; else ok = false; }
      out.push({ id: 'reflect', label: 'Reflection: answer every question (' + plural(st.reflect.minWords, 'word') + ' or more)', std: 'W.5', pass: ok, have: done + ' of ' + qs.length + ' answered', hint: 'Answer each question in a sentence or two.' });
    }
    n = words(finalText(fields, cfg));
    var wr = cfg.wordRange;
    out.push({ id: 'words', label: 'Final essay: ' + (wr.max ? fmt(wr.min) + '–' + fmt(wr.max) : 'at least ' + fmt(wr.min)) + ' words', std: 'W.10', pass: n >= wr.min && (!wr.max || n <= wr.max) && n > 0, have: fmt(n) + ' words', hint: n < wr.min ? 'Your final essay needs at least ' + fmt(wr.min) + ' words.' : 'Your final essay should be at most ' + fmt(wr.max) + ' words.' });
    return out;
  }


  // ---------------------------------------------------------------- keystroke timeline
  // Every key of every run, in order: time, field, character ('\b' for
  // Backspace), the log entry and its key index. Other entries that change a
  // field or leave the page break typing stretches.
  function timeline(log) {
    var keys = [], breaks = [], away = [], i, j, e, s, gaps, t, lastAway = null;
    for (i = 0; i < log.length; i++) {
      e = log[i]; if (!e || typeof e !== 'object') continue;
      if (e.k === 'r') {
        s = str(e.s); gaps = decGaps(e.g); t = num(e.t);
        for (j = 0; j < s.length; j++) { if (j) t += num(gaps[j]); keys.push({ t: t, f: e.f, c: s.charAt(j), li: i, ki: j }); }
      } else {
        if (e.k === 'e' || e.k === 'a' || e.k === 'c' || e.k === 'x' || e.k === 's') breaks.push({ t: num(e.t), at: keys.length, f: e.f });
        if (e.k === 'a') lastAway = num(e.t);
        if (e.k === 'b') { away.push({ t0: lastAway === null ? num(e.t) - num(e.ms) : lastAway, t1: num(e.t), ms: num(e.ms), at: keys.length, li: i }); lastAway = null; }
      }
    }
    return { keys: keys, breaks: breaks, away: away };
  }
  // Metrics of keys[a..b) (all in one field).
  function measure(keys, a, b, pauseMs) {
    var buf = '', bs = 0, corr = 0, pauses = 0, i, c, prevBs = false, g, sn = 0, s1 = 0, s2 = 0, punctT = null, flow = 0;
    for (i = a; i < b; i++) {
      c = keys[i].c;
      if (/[.!?]/.test(c)) punctT = keys[i].t;
      else if (/[A-Za-z0-9]/.test(c)) { if (punctT !== null && keys[i].t - punctT < T.AB_FLOW_MS) flow++; punctT = null; }
      else if (!/[\s"'\u201d\u2019)]/.test(c)) punctT = null;
      if (c === '\b') { bs++; if (!prevBs) corr++; prevBs = true; if (buf.length) buf = buf.slice(0, -1); }
      else { buf += c; prevBs = false; }
      if (i > a) { g = keys[i].t - keys[i - 1].t; if (g >= pauseMs) pauses++; else { sn++; s1 += g; s2 += g * g; } }
    }
    var w = words(buf), ms = b - a > 1 ? keys[b - 1].t - keys[a].t : 0;
    return { words: w, keys: b - a, backspaces: bs, corrections: corr, pauses: pauses, ms: ms, wpm: ms > 0 ? w / (ms / 60000) : 0, cv: cvOf(sn, s1, s2), flow: flow, sentences: completeSentences(buf), text: buf };
  }
  function cvOf(n, s1, s2) { if (n < 2 || s1 <= 0) return 0; var m = s1 / n, v = Math.max(0, s2 / n - m * m); return Math.sqrt(v) / m; }
  // Split the keys into stretches: one field, no gap over STRETCH_BREAK_MS, no
  // break entry in between.
  function stretches(tl, breakMs) {
    var keys = tl.keys, out = [], start = 0, bi = 0, i;
    var bAt = tl.breaks.map(function (b) { return b.at; }).concat(tl.away.map(function (a) { return a.at; })).sort(function (x, y) { return x - y; });
    for (i = 1; i <= keys.length; i++) {
      while (bi < bAt.length && bAt[bi] < i) bi++;
      var cut = i === keys.length || keys[i].f !== keys[i - 1].f || keys[i].t - keys[i - 1].t > breakMs || (bi < bAt.length && bAt[bi] === i);
      if (cut) { if (i > start) out.push([start, i]); start = i; }
    }
    return out;
  }

  // ---------------------------------------------------------------- analysis (flags)
  function stageOf(f) { f = str(f); return has(FIELD_STAGE, f) ? FIELD_STAGE[f] : isNote(f) || isSrcField(f) ? 'brainstorm' : isItem(f) ? 'outline' : ''; }
  function stageName(f) { return STAGE_NAMES[stageOf(f)] || 'the essay'; }
  function analyze(log, cfg, opts) {
    opts = opts || {};
    log = isArr(log) ? log : [];
    var accom = !!(cfg.accommodation && cfg.accommodation.on);
    var tl = timeline(log), keys = tl.keys, flags = [], spans = [], i, j, k;
    var note = accom ? 'Accommodation on file' + (cfg.accommodation.note ? ': ' + cfg.accommodation.note : '') + '.' : '';
    function add(f) { f.note = note; f.disclaimer = 'Worth a conversation, not proof.'; flags.push(f); }

    // 1. Away, then a fluent burst of finished sentences.
    var used = {};
    for (i = 0; i < tl.away.length; i++) {
      var aw = tl.away[i];
      if (aw.ms < T.AWAY_MIN_MS) continue;
      var nextAway = i + 1 < tl.away.length ? tl.away[i + 1].t0 : Infinity;
      for (j = aw.at; j < keys.length && keys[j].t <= aw.t1 + T.AWAY_WINDOW_MS && keys[j].t < nextAway;) {
        k = j + 1;
        while (k < keys.length && keys[k].f === keys[j].f && keys[k].t - keys[k - 1].t < T.AB_PAUSE_MS && keys[k].t < nextAway) k++;
        var m = measure(keys, j, k, T.PAUSE_MS);
        if (m.words >= T.AB_MIN_WORDS && m.sentences >= 1 && m.wpm >= T.AB_MIN_WPM && m.corrections <= Math.max(1, Math.round(m.words / T.AB_WORDS_PER_CORR)) && m.flow >= 1) {
          var f0 = keys[j].f;
          add({ kind: 'away-burst', f: f0, stage: stageOf(f0), t0: keys[j].t, t1: keys[k - 1].t, li0: keys[j].li, li1: keys[k - 1].li, words: m.words, ms: m.ms, corrections: m.corrections,
            title: 'Fast, clean typing right after coming back',
            caption: 'Back after ' + dur(aw.ms) + ' away → typed ' + m.words + ' words in ' + dur(m.ms) + ' with ' + plural(m.corrections, 'correction'),
            detail: 'Leaving the page is normal. This is worth a look because, ' + Math.round((keys[j].t - aw.t1) / 1000) + ' s after coming back, ' + plural(m.sentences, 'finished sentence') + ' arrived at ' + Math.round(m.wpm) + ' words a minute with almost no corrections or pauses. That is what typing from another screen looks like; it is also what a student who planned the sentence while away looks like.' });
          spans.push({ f: f0, t0: keys[j].t, t1: keys[k - 1].t });
          for (var u = j; u < k; u++) used[u] = 1;
          break;
        }
        j = k;
      }
    }

    // 2. Steady transcription: windows of ST_MIN_WORDS words in a stretch.
    var st = stretches(tl, T.STRETCH_BREAK_MS);
    for (i = 0; i < st.length; i++) {
      var a = st[i][0], b = st[i][1];
      var whole = measure(keys, a, b, T.PAUSE_MS);
      if (whole.words < T.ST_MIN_WORDS) continue;
      // word index per key (approximate: a space after a letter ends a word)
      var wi = [0], bsC = [0], paC = [0], seC = [0], flC = [0], prevC = '', punctT = null;
      for (k = a; k < b; k++) {
        var c = keys[k].c, idx = k - a, gap = k > a ? keys[k].t - keys[k - 1].t : -1;
        wi.push(wi[idx] + (/\s/.test(c) && prevC && !/\s/.test(prevC) && prevC !== '\b' ? 1 : 0));
        bsC.push(bsC[idx] + (c === '\b' ? 1 : 0));
        paC.push(paC[idx] + (gap >= T.PAUSE_MS ? 1 : 0));
        seC.push(seC[idx] + (/[.!?]/.test(c) ? 1 : 0));
        var fl = 0;
        if (/[.!?]/.test(c)) punctT = keys[k].t;
        else if (/[A-Za-z0-9]/.test(c)) { if (punctT !== null && keys[k].t - punctT < T.AB_FLOW_MS) fl = 1; punctT = null; }
        else if (!/[\s"'\u201d\u2019)]/.test(c)) punctT = null;
        flC.push(flC[idx] + fl);
        prevC = c;
      }
      var hit = null, ws = 0;
      for (var x = 0; x <= b - a; x++) {
        // the window [ws, x) of keys spans at least ST_MIN_WORDS words
        while (ws < x && wi[x] - wi[ws + 1] >= T.ST_MIN_WORDS) ws++;
        if (wi[x] - wi[ws] < T.ST_MIN_WORDS) continue;
        var wn = wi[x] - wi[ws], kn = x - ws, ms2 = keys[a + x - 1].t - keys[a + ws].t;
        var w1 = ws + 1 > x ? x : ws + 1;
        var ok = (paC[x] - paC[w1]) / wn * 100 <= T.ST_MAX_PAUSES_100W && (bsC[x] - bsC[ws]) / kn <= T.ST_MAX_CORR &&
          seC[x] - seC[ws] >= T.ST_MIN_SENT && ms2 > 0 && wn / (ms2 / 60000) >= T.ST_MIN_WPM && flC[x] - flC[w1] >= T.ST_MIN_FLOW;
        if (ok) {
          var overl = false; for (k = a + ws; k < a + x; k++) if (used[k]) { overl = true; break; }
          if (overl) continue;
          if (hit && ws <= hit[1]) hit[1] = x; else if (!hit) hit = [ws, x]; else break;
        }
      }
      if (hit) {
        var m2 = measure(keys, a + hit[0], a + hit[1], T.PAUSE_MS), f1 = keys[a].f;
        add({ kind: 'steady', f: f1, stage: stageOf(f1), t0: keys[a + hit[0]].t, t1: keys[a + hit[1] - 1].t, li0: keys[a + hit[0]].li, li1: keys[a + hit[1] - 1].li, words: m2.words, ms: m2.ms, corrections: m2.corrections,
          title: 'Long stretch of steady typing',
          caption: 'Typed ' + m2.words + ' words in ' + dur(m2.ms) + ' at an even rhythm: ' + plural(m2.pauses, 'pause') + ' of 2 s or more, ' + plural(m2.corrections, 'correction'),
          detail: 'Most people pause to think every sentence or two and fix things as they go. Finished sentences typed this evenly, with hardly any pauses or corrections, is what copying from another screen looks like. Fast, confident writers and practiced typists can look like this too.' });
        spans.push({ f: f1, t0: keys[a + hit[0]].t, t1: keys[a + hit[1] - 1].t });
      }
    }

    // 3. Large text arriving without keystrokes.
    for (i = 0; i < log.length; i++) {
      var e = log[i];
      if (!e || e.k !== 'e') continue;
      var n = str(e.i).length;
      if (n < T.BIG_INSERT_CHARS) continue;
      if (e.c !== 'paste' && e.c !== 'ins' && e.c !== 'ext' && e.c !== 'dict') continue;
      if (e.c === 'dict' && accom) continue;
      add({ kind: 'big-insert', f: e.f, stage: stageOf(e.f), t0: num(e.t), t1: num(e.t), li0: i, li1: i, chars: n,
        title: e.c === 'paste' ? 'Large paste from outside' : 'Large text arrived without typing',
        caption: (e.c === 'paste' ? 'Pasted ' : e.c === 'dict' ? 'Dictation-style insert of ' : 'Inserted ') + fmt(n) + ' characters' + (e.c === 'paste' ? ' from outside' : e.c === 'dict' ? '' : ' (not typed)') + ' into ' + stageName(e.f),
        detail: e.c === 'paste' ? 'This text came from outside the activity in one piece: “' + str(e.i).slice(0, 160) + (n > 160 ? '…' : '') + '”' :
          'This text appeared in one piece without keystrokes. That can be dictation, an autocomplete or a browser extension: “' + str(e.i).slice(0, 160) + (n > 160 ? '…' : '') + '”' });
    }

    // Replay once: typed characters per field, and when the final text was in place.
    var endDoc = opts.fields ? { fields: opts.fields } : replayAll(log), fin = finalField(cfg, endDoc.fields), doc = emptyDoc(), typedIn = {};
    var finalT = str(endDoc.fields[fin]);
    var pasteCtx = [], sh = shingles(finalT, 4), early = null, typedSoFar = 0, sinceCheck = 0;
    for (i = 0; i < log.length; i++) {
      e = log[i]; if (!e || typeof e !== 'object') continue;
      if (e.k === 'e' && e.c === 'paste' && isNote(e.f)) { var pn = findBy(doc.notes, e.f), pk = noteKind(doc, pn); pasteCtx.push({ t: num(e.t), note: noteLabel(doc, e.f), kind: pk ? pk.name : '', src: pn && pn.src ? srcLabel(doc, cfg, pn.src) : '' }); }
      applyEntry(doc, e);
      if (e.k === 'r') { var tk = 0, ss = str(e.s); for (k = 0; k < ss.length; k++) if (ss.charAt(k) !== '\b') tk++; typedIn[e.f] = (typedIn[e.f] || 0) + tk; if (e.f === 'dr' || e.f === 'fi') { typedSoFar += tk; sinceCheck += tk; } }
      if (e.k === 'e' && e.c === 'dict' && accom) { typedIn[e.f] = (typedIn[e.f] || 0) + str(e.i).length; if (e.f === 'dr' || e.f === 'fi') typedSoFar += str(e.i).length; }
      if (early || sh.n < 1 || words(finalT) < T.EARLY_MIN_WORDS) continue;
      if (e.f !== 'dr' && e.f !== 'fi') continue;
      if (e.k === 'r' && sinceCheck < 150 && i < log.length - 1) continue;
      sinceCheck = 0;
      var cur = shingles(doc.fields.dr + '\n' + doc.fields.fi, 4), have = 0, key2;
      for (key2 in sh.set) if (sh.set.hasOwnProperty(key2) && cur.set[key2]) have++;
      if (have / sh.n >= T.EARLY_COVER) {
        early = { t: num(e.t), li: i, cover: have / sh.n, typed: typedSoFar };
        if (typedSoFar < T.EARLY_TYPED_SHARE * finalT.length)
          add({ kind: 'early-final', f: fin, stage: stageOf(fin), t0: num(e.t), t1: num(e.t), li0: i, li1: i,
            title: 'Final text in place early',
            caption: Math.round(have / sh.n * 100) + '% of the final essay was in place after typing only ' + Math.round(typedSoFar / Math.max(1, finalT.length) * 100) + '% of its length',
            detail: 'Most of the final wording was already there before enough typing had happened to produce it. Check the paste log and the replay at this point.' });
      }
    }

    // 4. Big jump in a writing stage with little visible work.
    var jumpers = [];
    if (cfg.stages.draft.on) jumpers.push({ f: 'dr', gained: words(doc.fields.dr), what: 'The draft has ' + fmt(words(doc.fields.dr)) + ' words' });
    if (cfg.stages.revise.on && cfg.stages.draft.on) { var dd = diffWords(doc.fields.dr, doc.fields.fi); jumpers.push({ f: 'fi', gained: dd.added, what: 'Revision added ' + fmt(dd.added) + ' words to the draft' }); }
    else if (cfg.stages.revise.on) jumpers.push({ f: 'fi', gained: words(doc.fields.fi), what: 'The essay has ' + fmt(words(doc.fields.fi)) + ' words' });
    for (i = 0; i < jumpers.length; i++) {
      var J = jumpers[i], typedW = (typedIn[J.f] || 0) / T.CHARS_PER_WORD;
      if (J.gained >= T.JUMP_MIN_WORDS && typedW < T.JUMP_TYPED_SHARE * J.gained) {
        var lastI = 0; for (k = 0; k < log.length; k++) if (log[k] && log[k].f === J.f) lastI = k;
        var firstI = lastI; for (k = 0; k < log.length; k++) if (log[k] && log[k].f === J.f) { firstI = k; break; }
        add({ kind: 'stage-jump', f: J.f, stage: stageOf(J.f), t0: num(log[firstI] && log[firstI].t), t1: num(log[lastI] && log[lastI].t), li0: firstI, li1: lastI,
          title: 'Big jump with little visible work',
          caption: J.what + ', but only about ' + fmt(typedW) + ' words’ worth of typing happened in ' + stageName(J.f),
          detail: 'The words in this stage did not come from typing here. See the paste log and inserts for where they came from.' });
      }
    }

    flags.sort(function (x, y) { return x.t0 - y.t0; });
    var kinds = [];
    for (i = 0; i < flags.length; i++) if (kinds.indexOf(flags[i].kind) < 0) kinds.push(flags[i].kind);
    kinds.sort();
    var awayList = tl.away.map(function (a) { return { t0: a.t0, t1: a.t1, ms: a.ms }; });
    return { flags: flags, kinds: kinds, spans: spans, away: awayList, early: early, typedIn: typedIn, pasteCtx: pasteCtx, end: doc };
  }

  // ---------------------------------------------------------------- oral check-in questions
  var COMMON = ('about after again against also although always among another because been before being between both cannot could different does doing during each either enough especially every everyone everything example first following found from further going great have having however important instead into itself just know large later least less like little long made make many might more most much must never next nothing number often only other others over people person place point problem problems really right same school schools should since small some something sometimes start still students student such sure take than that their them then there therefore these they thing things think this those though through time times today together too under until very want week well were what when where whether which while will with without world would year years your because especially particularly additionally').split(' ');
  function quoteOf(s, n) { s = str(s).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''); var w = s.split(' '); return w.length > n ? w.slice(0, n).join(' ') + '\u2026' : s.replace(/[.!?;:,]+$/, ''); }
  function oral(doc, cfg, opts) {
    opts = opts || {};
    var fields = doc.fields;
    var fin = finalText(fields, cfg), paras = paragraphs(fin), qs = [], usedQ = {}, i, s;
    function add(kind, q, quote) { if (quote && usedQ[quote]) return; if (quote) usedQ[quote] = 1; qs.push({ kind: kind, q: q, quote: quote || '' }); }
    if (!words(fin)) return qs;
    var thesis = str(fields.th).trim();
    if (words(thesis) < 4 && paras.length) { var ps = sentences(paras[0]); thesis = ps.length ? ps[ps.length - 1] : ''; }
    if (words(thesis) >= 4) add('thesis', 'Your thesis says “' + quoteOf(thesis, 30) + '”. In one or two sentences, how would you explain that to someone who hasn’t read your essay?', quoteOf(thesis, 30));
    var bodies = paras.slice(1, Math.max(2, paras.length - 1));
    if (bodies.length) {
      var top = sentences(bodies[Math.min(1, bodies.length - 1)])[0] || sentences(bodies[0])[0];
      if (top && words(top) >= 4) add('topic', 'Your paragraph that starts “' + quoteOf(top, 14) + '”: what is its main point, and how does it support your thesis?', quoteOf(top, 14));
    }
    // a distinctive word or phrase: long, uncommon, not from the prompt or the sources
    var given = (str(cfg.title) + ' ' + str(cfg.instructions)).toLowerCase(), wl = wordList(fin), best = '', cnt = {};
    for (i = 0; i < wl.length; i++) { var lw = wl[i].toLowerCase(); cnt[lw] = (cnt[lw] || 0) + 1; }
    for (i = 0; i < wl.length; i++) {
      var w0 = wl[i].toLowerCase();
      if (w0.length < 8 || COMMON.indexOf(w0) >= 0 || given.indexOf(w0) >= 0 || /\d/.test(w0)) continue;
      if (w0.length > best.length || (w0.length === best.length && cnt[w0] < cnt[best])) best = w0;
    }
    if (best) { var ctx = ''; var allS = sentences(fin); for (i = 0; i < allS.length; i++) if (allS[i].toLowerCase().indexOf(best) >= 0) { ctx = allS[i]; break; } add('word', 'Explain what you mean by “' + best + '” in your own words' + (ctx ? ' (“' + quoteOf(ctx, 16) + '”).' : '.'), best); }
    // a claim with evidence
    var evid = null, allS2 = sentences(fin);
    for (i = 0; i < allS2.length; i++) { s = allS2[i]; if (/\b(for example|for instance|according to|research|studies|study|survey|percent|data|shows?|found)\b|%|\d{2,}|["“]/i.test(s) && words(s) >= 6 && !usedQ[quoteOf(s, 20)]) { evid = s; break; } }
    if (evid) add('evidence', 'You wrote “' + quoteOf(evid, 20) + '”. What made you choose that example, and where did it come from?', quoteOf(evid, 20));
    // a source they cited
    var src = null;
    for (i = 0; i < cfg.sources.length && !src; i++) {
      var title = cfg.sources[i].title, short = title.split(/[:(–\-]/)[0].replace(/^\s+|\s+$/g, '');
      if (short && fin.toLowerCase().indexOf(short.toLowerCase()) >= 0) src = short;
    }
    if (!src) { var m = /according to ([A-Z][\w.]*(?: [A-Z][\w.]*){0,3})/.exec(fin) || /\(([A-Z][a-z]+(?: et al\.)?,? \d{4})\)/.exec(fin); if (m) src = m[1]; }
    if (src) add('source', 'You cited ' + src + '. What was the most important thing you took from it, and why did you trust it?', src);
    // what changed in revision
    if (cfg.stages.revise.on && cfg.stages.draft.on && words(fields.dr) && words(fields.fi)) {
      var d = diffWords(fields.dr, fields.fi), bestPair = null, cur = { a: '', b: '' };
      var flush = function () { if (words(cur.a) + words(cur.b) > 0) { var sc = Math.min(words(cur.a), 30) + Math.min(words(cur.b), 30) + (words(cur.a) && words(cur.b) ? 20 : 0); if (!bestPair || sc > bestPair.sc) bestPair = { a: cur.a, b: cur.b, sc: sc }; } cur = { a: '', b: '' }; };
      for (i = 0; i < d.ops.length; i++) { if (d.ops[i][0] === '=') { if (words(cur.a) + words(cur.b)) flush(); } else if (d.ops[i][0] === '-') cur.a += d.ops[i][1]; else cur.b += d.ops[i][1]; }
      flush();
      if (bestPair) {
        if (words(bestPair.a) && words(bestPair.b)) add('revision', 'Your draft said “' + quoteOf(bestPair.a, 16) + '”; your final says “' + quoteOf(bestPair.b, 16) + '”. Why did you change it?', quoteOf(bestPair.b, 16));
        else if (words(bestPair.b)) add('revision', 'In revision you added “' + quoteOf(bestPair.b, 18) + '”. Why did you add it, and where did the idea come from?', quoteOf(bestPair.b, 18));
        else add('revision', 'In revision you cut “' + quoteOf(bestPair.a, 18) + '”. Why did you take it out?', quoteOf(bestPair.a, 18));
      }
    }
    // from the board: a statistic or quote with its source, the other side, a reason's evidence
    var ns = doc.notes || [], k, n2, kd, done2 = {};
    for (i = 0; i < ns.length; i++) {
      n2 = ns[i]; kd = noteKind(doc, n2); var tx = quoteOf(fields[n2.id], 14);
      if (!kd || !words(fields[n2.id]) || done2[kd.role]) continue;
      if (kd.id === 'stat') { add('statistic', 'Your statistic “' + tx + '”' + (n2.src ? ' (from ' + srcLabel(doc, cfg, n2.src) + ')' : '') + ': where did it come from, and what does it show?', tx); done2.support = 1; }
      else if (kd.role === 'support' && n2.src) { add('note-source', 'Your note “' + tx + '” cites ' + srcLabel(doc, cfg, n2.src) + '. What did ' + srcLabel(doc, cfg, n2.src) + ' actually say?', tx); done2.support = 1; }
      else if (kd.role === 'counter') { add('counter', 'You planned to answer the other side: “' + tx + '”. How did you answer it in your essay?', tx); done2.counter = 1; }
    }
    for (i = 0; i < ns.length && qs.length < 6; i++) { kd = noteKind(doc, ns[i]); if (kd && kd.role === 'section' && words(fields[ns[i].id])) { add('reason', 'Your ' + (roleNames(cfg).section || 'reason').toLowerCase() + ' “' + quoteOf(fields[ns[i].id], 12) + '”: what is your strongest evidence for it?', quoteOf(fields[ns[i].id], 12)); break; } }
    // fill up to 4 with the conclusion and a body sentence
    if (qs.length < 4 && paras.length > 1) { s = sentences(paras[paras.length - 1])[0]; if (s && words(s) >= 4) add('conclusion', 'Your conclusion says “' + quoteOf(s, 16) + '”. What do you want a reader to do or think after reading your essay?', quoteOf(s, 16)); }
    if (qs.length < 4) { for (i = 1; i < allS2.length && qs.length < 4; i++) if (words(allS2[i]) >= 8 && !usedQ[quoteOf(allS2[i], 16)]) add('sentence', 'Tell me more about this sentence: “' + quoteOf(allS2[i], 16) + '”. What were you trying to say?', quoteOf(allS2[i], 16)); }
    // drop the generic source question when a board question already asks about that source
    qs = qs.filter(function (q) { if (q.kind !== 'source') return true; for (var z = 0; z < qs.length; z++) if (qs[z] !== q && qs[z].q.indexOf(q.quote) >= 0) return false; return true; });
    var PRI = { thesis: 0, revision: 1, statistic: 2, 'note-source': 2, counter: 3, word: 4, source: 5, evidence: 6, reason: 6, topic: 7, conclusion: 8, sentence: 9 };
    qs.sort(function (a, b) { return (PRI[a.kind] === undefined ? 9 : PRI[a.kind]) - (PRI[b.kind] === undefined ? 9 : PRI[b.kind]); });
    return qs.slice(0, 6);
  }

  // ---------------------------------------------------------------- what the student is told
  function disclosure(cfg) {
    var mode = cfg.paste.mode, pasteLine = mode === 'block' ? 'Pasting from outside is turned off for this essay. If you try, it is refused and the try is saved.' :
      mode === 'limit' ? 'You can paste a little from outside (up to ' + (cfg.paste.limitPercent < 100 ? cfg.paste.limitPercent + '% of your writing' : '') + (cfg.paste.limitChars ? (cfg.paste.limitPercent < 100 ? ' or ' : '') + fmt(cfg.paste.limitChars) + ' characters' : '') + '). Every paste is saved, and a meter shows how much you have pasted.' :
      'You can paste from outside, but every paste is saved and your teacher sees it.';
    return [
      { h: 'What is saved', p: ['The timing of your keystrokes (when you type, pause and delete), so your teacher can replay how your essay was written.', 'Every paste and its size, and every time text arrives without typing (for example dictation or autocomplete). ' + pasteLine, 'When you leave this page and come back. Leaving is fine: look things up, take a break. It is only shown as part of the timeline.', 'All of your stages: brainstorm, outline, draft, revision and reflection.'] },
      { h: 'Why', p: ['So your teacher can see your writing process, not just the final essay. Your teacher may ask you a few questions about your essay, like in a short conference.'] },
      { h: 'What it is not', p: ['It is not an AI detector and it does not give you an “AI score”. It can’t tell what you were thinking or prove anything; it shows your teacher how the writing happened.', 'Nothing is sent anywhere except to your teacher through Canvas. Moving your own text between stages (copy and paste inside this activity) is fine and is not counted as pasting.'] }
    ];
  }


  // ---------------------------------------------------------------- the submission
  // Built the same way by the student page and the sample generator.
  function makeArtifacts(o) {
    var cfg = o.cfg, doc = cloneDoc(o.doc), i;
    var checks = checklist(doc, cfg, o.seeded), done = 0;
    for (i = 0; i < checks.length; i++) if (checks[i].pass) done++;
    var an = analyze(o.log, cfg, { fields: doc.fields }), fin = finalText(doc.fields, cfg), st = stats(o.log, cfg);
    for (i = 0; i < st.pastes.length && an.pasteCtx.length; i++) for (var j = 0; j < an.pasteCtx.length; j++) if (an.pasteCtx[j].t === st.pastes[i].t) { st.pastes[i].note = an.pasteCtx[j].note; st.pastes[i].kind = an.pasteCtx[j].kind; st.pastes[i].src = an.pasteCtx[j].src; }
    var srcList = [];
    for (i = 0; i < cfg.sources.length; i++) srcList.push({ ref: 't' + i, label: srcLabel(doc, cfg, 't' + i), title: cfg.sources[i].title, teacher: true });
    for (i = 0; i < doc.srcs.length; i++) srcList.push({ ref: doc.srcs[i].id, label: srcLabel(doc, cfg, doc.srcs[i].id), title: str(doc.fields[doc.srcs[i].id + 'a']), where: str(doc.fields[doc.srcs[i].id + 'b']), teacher: false });
    var a = {
      format: 'writing-studio', formatVersion: 1, appVersion: str(o.version),
      title: cfg.title, config: cfg,
      settings: { pasteMode: cfg.paste.mode, pasteModeFrom: cfg.paste.modeFrom, showPasteMeter: cfg.paste.showMeter, limitPercent: cfg.paste.limitPercent, limitChars: cfg.paste.limitChars, citedCount: cfg.paste.citedCount, accommodation: cfg.accommodation.on, preset: cfg.categories.preset },
      fields: doc.fields, notes: doc.notes, outline: doc.outline, kinds: doc.cats, mySources: doc.srcs, sources: srcList, boardView: doc.view, suggestUsed: doc.sug,
      seeded: !!o.seeded, finalField: finalField(cfg, doc.fields), finalText: fin, finalWords: words(fin),
      checks: checks, done: done, total: checks.length,
      structure: structureCheck(doc, cfg), parts: outlineParts(doc, cfg), breakdown: breakdown(doc, cfg),
      stats: st, flags: an.flags, flagKinds: an.kinds, away: an.away, oral: oral(doc, cfg),
      disclosure: disclosure(cfg), ack: o.ack === undefined ? null : o.ack, selfReport: !!o.selfReport,
      log: o.log, submittedAt: o.submittedAt || new Date().toISOString()
    };
    if (o.preserved) a.preservedOldState = o.preserved;
    return a;
  }


  return {
    makeArtifacts: makeArtifacts, PALETTE: PALETTE, PALETTE_KEYS: PALETTE_KEYS, INK: INK, PRESETS: PRESETS, ROLE_NAMES: ROLE_NAMES, MAX_KINDS: MAX_KINDS, HD: HD,
    presetKinds: presetKinds, roleNames: roleNames, isNote: isNote, isItem: isItem, isSrcField: isSrcField, findBy: findBy, findIdx: findIdx, levels: levels, outlineLabels: outlineLabels,
    kindOf: kindOf, noteKind: noteKind, itemInfo: itemInfo, srcLabel: srcLabel, noteLabel: noteLabel, structureCheck: structureCheck, suggestOutline: suggestOutline,
    outlineParts: outlineParts, mainPoints: mainPoints, outlineWords: outlineWords, breakdown: breakdown, has: has,
    T: T, STAGES: STAGES, STAGE_NAMES: STAGE_NAMES, FIELD_IDS: FIELD_IDS, FIELD_STAGE: FIELD_STAGE, FIELD_LABEL: FIELD_LABEL, CLASS_TAG: CLASS_TAG,
    isArr: isArr, str: str, num: num, esc: esc, words: words, wordList: wordList, copy: copy, repeat: repeat, mmss: mmss, dur: dur, plural: plural, fmt: fmt,
    encGap: encGap, decGaps: decGaps, rle: rle, unrle: unrle,
    defaultConfig: defaultConfig, resolveConfig: resolveConfig, enabledStages: enabledStages, finalField: finalField, finalText: finalText,
    share: share, pasteVerdict: pasteVerdict, meterText: meterText,
    Recorder: Recorder, textDiff: textDiff, splice: splice, cvOf: cvOf,
    emptyDoc: emptyDoc, cloneDoc: cloneDoc, applyEntry: applyEntry, runEffect: runEffect, runKeys: runKeys, replayAll: replayAll,
    stats: stats, sentences: sentences, completeSentences: completeSentences, paragraphs: paragraphs, diffWords: diffWords,
    checklist: checklist, timeline: timeline, measure: measure, stretches: stretches, analyze: analyze, oral: oral, disclosure: disclosure, stageOf: stageOf
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = WSCore;

      // ================================================================ Writing Studio: student page
      var C = WSCore, T = C.T;
      var VERSION = '1.0.0';
      var PREVIEW_KEY = 'writing-studio-preview';   // sessionStorage: the preview submission for review.html
      var STATE_VERSION = 1;
      function $(id) { return document.getElementById(id); }
      function el(f) { return $('f-' + f); }
      function isField(t) { return !!(t && t.getAttribute && t.getAttribute('data-f') && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')); }
      function now() { return Math.round(S.clockBase + (Date.now() - S.clockStart)); }

      var S = {
        mode: null, cfg: C.resolveConfig(DEFAULT_CONFIG, {}), doc: C.emptyDoc(), log: [], rec: null, clockBase: 0, clockStart: Date.now(),
        stage: null, seeded: false, ack: null, selfReport: false, clip: null, submitted: false, submits: 0,
        typed: 0, pasted: 0, cited: 0, seq: { n: 0, o: 0, m: 0, k: 0 }, filter: null, awayAt: null, undo: {}, redo: {}, lastField: null, dirty: false, preserved: null,
        armed: false, armTimer: null, submitting: false, retry: false, clipSeq: 0, composing: false
      };
      S.rec = new C.Recorder(S.log, S.doc);

      // ---------------------------------------------------------------- rendering the activity from the config
      function inlineFmt(s) { return C.esc(s).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>'); }
      function formatText(t) {   // blank lines: paragraphs; "- " lines: bullets; **bold**. Escaped first.
        var blocks = C.str(t).replace(/\r\n?/g, '\n').split(/\n\s*\n/), h = '', i, j, lines, list;
        for (i = 0; i < blocks.length; i++) {
          lines = blocks[i].split('\n'); list = '';
          var para = [];
          for (j = 0; j < lines.length; j++) {
            if (/^\s*[-*]\s+/.test(lines[j])) { if (para.length) { h += '<p>' + para.join('<br>') + '</p>'; para = []; } list += '<li>' + inlineFmt(lines[j].replace(/^\s*[-*]\s+/, '')) + '</li>'; }
            else { if (list) { h += '<ul>' + list + '</ul>'; list = ''; } if (lines[j].replace(/\s/g, '')) para.push(inlineFmt(lines[j])); }
          }
          if (list) h += '<ul>' + list + '</ul>';
          if (para.length) h += '<p>' + para.join('<br>') + '</p>';
        }
        return h;
      }
      function renderShell() {
        var cfg = S.cfg, st = C.enabledStages(cfg), h = '', i;
        $('title').textContent = cfg.title;
        document.title = cfg.title + ' – Writing Studio';
        $('prompt-title').textContent = cfg.title;
        var body = formatText(cfg.instructions || '');
        if (cfg.timeGuidance) body += '<p class="guide"><b>Time:</b> ' + C.esc(cfg.timeGuidance) + '</p>';
        if (cfg.sources.length) {
          body += '<p style="margin-bottom:4px"><b>Sources</b> <span class="src-note">(quoting from these is fine and is not counted as pasting)</span></p>';
          for (i = 0; i < cfg.sources.length; i++) body += '<details class="src"><summary>' + C.esc(cfg.sources[i].title) + '</summary><div class="src-text" data-src="' + i + '">' + formatText(cfg.sources[i].text) + '</div></details>';
        }
        $('prompt-body').innerHTML = body || '<p>Your teacher has not added instructions.</p>';
        for (i = 0; i < st.length; i++) h += '<button class="step" type="button" id="step-' + st[i] + '" data-stage="' + st[i] + '"><span class="n">' + (i + 1) + '</span><span><span class="nm">' + C.STAGE_NAMES[st[i]] + '</span><span class="sub" id="sub-' + st[i] + '"></span></span></button>';
        $('stepper').innerHTML = h;
        for (i = 0; i < C.STAGES.length; i++) if (!cfg.stages[C.STAGES[i]].on) $('stage-' + C.STAGES[i]).className = 'card stage grow';
        var qh = '';
        for (i = 0; i < 3; i++) {
          var q = cfg.reflectionQuestions[i];
          qh += '<div' + (q ? '' : ' hidden') + '><label class="lab" for="f-r' + (i + 1) + '">' + (i + 1) + '. <span class="q">' + C.esc(q || '') + '</span></label><textarea class="fld" id="f-r' + (i + 1) + '" data-f="r' + (i + 1) + '" rows="3" spellcheck="true"></textarea></div>';
        }
        $('questions').innerHTML = qh;
        $('recorded-body').innerHTML = disclosureHtml();
      }
      function disclosureHtml() {
        var d = C.disclosure(S.cfg), h = '', i, j;
        for (i = 0; i < d.length; i++) { h += '<h3>' + C.esc(d[i].h) + '</h3><ul>'; for (j = 0; j < d[i].p.length; j++) h += '<li>' + C.esc(d[i].p[j]) + '</li>'; h += '</ul>'; }
        return h;
      }
      function fillFields() {
        var all = document.querySelectorAll('[data-f]'), i, f;
        for (i = 0; i < all.length; i++) { f = all[i].getAttribute('data-f'); if (C.has(S.doc.fields, f)) all[i].value = S.doc.fields[f]; }
      }
      function renderAll() { renderBoard(); renderOutline(); fillFields(); }

      // ---------------------------------------------------------------- stages
      function stages() { return C.enabledStages(S.cfg); }
      function setStage(id, quiet) {
        var list = stages(), i;
        if (list.indexOf(id) < 0) id = list[0];
        var changed = S.stage !== id;
        S.stage = id;
        for (i = 0; i < C.STAGES.length; i++) $('stage-' + C.STAGES[i]).className = 'card stage grow' + (C.STAGES[i] === id ? ' show' : '');
        for (i = 0; i < list.length; i++) { var b = $('step-' + list[i]); if (list[i] === id) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }
        if (id === 'revise') seedRevise();
        if (id === 'outline' && S.mode) ensureOutline();
        if (id === 'brainstorm' || id === 'outline' || id === 'draft') { renderBoard(); renderOutline(); }
        // Writing stages need the room: fold the prompt away the first time (one click brings it back).
        if (changed && !quiet && !S.promptFolded) { S.promptFolded = true; setPrompt(false); }
        if (changed && !quiet && S.mode) { S.rec.event({ k: 'g', t: now(), to: id }); persist(); }
        var pos = list.indexOf(id);
        $('btn-prev').disabled = pos <= 0;
        $('btn-next').disabled = pos >= list.length - 1;
        $('btn-next').textContent = pos < list.length - 1 ? 'Next: ' + C.STAGE_NAMES[list[pos + 1]] + ' →' : 'Next →';
        $('stage-name').textContent = C.STAGE_NAMES[id];
        S.lastField = mainField(id);
        refresh();
      }
      function mainField(id) { if (id === 'brainstorm') return S.doc.notes.length ? S.doc.notes[S.doc.notes.length - 1].id : null; return { outline: 'th', draft: 'dr', revise: 'fi', reflect: 'r1' }[id]; }
      function seedRevise() {
        var t = el('fi');
        if (S.seeded) { t.disabled = false; return; }
        if (!S.cfg.stages.draft.on) { S.seeded = true; t.disabled = false; return; }
        if (!C.words(S.doc.fields.dr)) { t.disabled = true; t.placeholder = 'Write your draft first. Revise starts as a copy of it.'; $('revise-help').textContent = 'Write your draft first. When you open Revise after that, your draft is copied here for you to improve.'; return; }
        if (!S.mode) return;
        S.rec.event({ k: 'c', t: now(), f: 'fi', from: 'dr' });
        S.seeded = true;
        t.disabled = false; t.placeholder = 'Your final essay.';
        $('revise-help').textContent = 'This is your final essay. It started as a copy of your draft: make your argument clearer, add evidence, cut what doesn’t help, fix mistakes.';
        t.value = S.doc.fields.fi;
        S.undo.fi = []; S.redo.fi = [];
        persist();
      }
      // ---------------------------------------------------------------- live status: words, meter, checklist
      function refresh() {
        var cfg = S.cfg, f = S.doc.fields, st = cfg.stages, w = '', n;
        if (S.stage === 'brainstorm') { var nn = 0, nw = 0; for (n = 0; n < S.doc.notes.length; n++) { var ww = C.words(f[S.doc.notes[n].id]); if (ww) { nn++; nw += ww; } } w = C.plural(nn, 'note') + ', ' + C.plural(nw, 'word') + ' · at least ' + C.plural(st.brainstorm.minNotes, 'note'); renderStructure(); renderLegend(); }
        else if (S.stage === 'outline') w = C.plural(C.outlineWords(S.doc), 'word') + ' · at least ' + st.outline.minWords;
        else if (S.stage === 'draft') w = C.plural(C.words(f.dr), 'word') + ' · goal: at least ' + C.fmt(st.draft.minWords) + (st.revise.on ? '' : ', final ' + range());
        else if (S.stage === 'revise') { n = C.words(f.fi); w = C.fmt(n) + ' words · goal ' + range() + (st.draft.on && S.seeded ? ' · ' + C.diffWords(f.dr, f.fi).changed + ' words changed' : ''); }
        else if (S.stage === 'reflect') { var a = 0, qs = cfg.reflectionQuestions; for (n = 0; n < qs.length; n++) if (C.words(f['r' + (n + 1)]) >= Math.max(1, st.reflect.minWords)) a++; w = a + ' of ' + qs.length + ' answered'; }
        $('words').textContent = w ? ' · ' + w : '';
        var m = $('meter'), showM = (cfg.paste.mode === 'limit' || cfg.paste.mode === 'allow') && cfg.paste.showMeter;
        m.className = 'meter' + (showM ? ' show' : '') + (showM && cfg.paste.mode === 'limit' && C.share(counted(), S.typed) * 100 > cfg.paste.limitPercent * 0.8 && counted() > 0 ? ' near' : '');
        m.textContent = C.meterText(cfg, counted(), S.typed);
        renderChecks();
        $('btn-undo').disabled = !(S.undo[S.lastField] && S.undo[S.lastField].length);
        $('btn-redo').disabled = !(S.redo[S.lastField] && S.redo[S.lastField].length);
      }
      function counted() { return S.cfg.paste.citedCount ? S.pasted : S.pasted - S.cited; }   // pasted characters that count toward the limit
      function range() { var r = S.cfg.wordRange; return r.max ? C.fmt(r.min) + '–' + C.fmt(r.max) : 'at least ' + C.fmt(r.min); }
      function checks() { return C.checklist(S.doc, S.cfg, S.seeded); }
      function renderChecks() {
        var cs = checks(), h = '', done = 0, i, c;
        for (i = 0; i < cs.length; i++) {
          c = cs[i]; if (c.pass) done++;
          h += '<li data-id="' + c.id + '"><span class="ck' + (c.pass ? ' ok' : '') + '" aria-hidden="true">' + (c.pass ? '&#10003;' : '') + '</span><span>' + C.esc(c.label) +
            '<span class="have">' + (c.pass ? 'Done' : 'Now') + ': ' + C.esc(c.have) + '</span>' + (c.pass ? '' : '<span class="hint">' + C.esc(c.hint) + '</span>') + '</span></li>';
          var sub = $('sub-' + c.id);
          if (sub) { sub.textContent = c.pass ? 'Done' : c.have; sub.parentNode.parentNode.className = 'step' + (c.pass ? ' done' : ''); }
        }
        $('checks').innerHTML = h;
        $('cl-sum').textContent = done + ' of ' + cs.length + ' done';
        updateSubmit();
      }

      // ---------------------------------------------------------------- undo / redo (per box)
      // Our own, so an undo is recorded exactly (with where the restored text
      // came from) instead of letting the browser change the box silently.
      function group(f, kind, pos) {
        var u = S.undo[f] || (S.undo[f] = []), g = u[u.length - 1], t = Date.now();
        var cont = g && kind === 'type' && g.kind === 'type' && t - g.at < 1500 && pos === g.end;
        if (!cont) { u.push({ kind: kind, text: S.doc.fields[f], prov: S.doc.prov[f], at: t, end: -1 }); if (u.length > 300) u.shift(); }
        u[u.length - 1].at = t;
        S.redo[f] = [];
      }
      function endGroup(f) { var u = S.undo[f]; if (u && u.length) u[u.length - 1].end = el(f).selectionEnd; }
      function restoreTo(f, text, prov, cls) {
        var d = C.textDiff(S.doc.fields[f], text);
        S.rec.edit(f, now(), d.p, d.n, d.ins, cls, prov.slice(d.p, d.p + d.ins.length));
        var t = el(f); t.value = S.doc.fields[f];
        try { t.focus(); t.setSelectionRange(d.p + d.ins.length, d.p + d.ins.length); } catch (e) { /* hidden */ }
        changed(f);
        refresh();
      }
      function undo(f) {
        var u = S.undo[f]; if (!u || !u.length || el(f).disabled) return;
        var g = u.pop();
        (S.redo[f] || (S.redo[f] = [])).push({ text: S.doc.fields[f], prov: S.doc.prov[f] });
        restoreTo(f, g.text, g.prov, 'undo');
      }
      function redo(f) {
        var r = S.redo[f]; if (!r || !r.length || el(f).disabled) return;
        var g = r.pop();
        (S.undo[f] || (S.undo[f] = [])).push({ kind: 'redo', text: S.doc.fields[f], prov: S.doc.prov[f], at: 0, end: -1 });
        restoreTo(f, g.text, g.prov, 'redo');
      }

      // ---------------------------------------------------------------- typing and other changes
      // Word counts, the meter and the checklist update a moment after typing
      // (a draft-to-final diff on every key would be slow on long essays).
      var refreshTimer = null;
      function refreshSoon() { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, 250); }
      function changed(f) {
        S.dirty = true;
        var t = el(f);
        if (t && t.value !== S.doc.fields[f]) resync(f, 'ext');
        refreshSoon();
        persist();
      }
      // A box changed without an event we understood: record it as is.
      function resync(f, cls) {
        var t = el(f), d = C.textDiff(S.doc.fields[f], t.value, t.selectionEnd);
        if (!d.n && !d.ins) return;
        group(f, 'other');
        S.rec.edit(f, now(), d.p, d.n, d.ins, d.ins ? cls : 'del');
      }
      function onInput(e) {
        var t = e.target; if (!isField(t)) return;
        var f = t.getAttribute('data-f');
        if (!S.mode) { t.value = S.doc.fields[f]; return; }
        var it = e.inputType || '', v = t.value, old = S.doc.fields[f];
        if (v === old) return;
        var tm = now(), d = C.textDiff(old, v, t.selectionEnd), ins = d.ins;
        if (it === 'insertFromPaste' || it === 'insertFromPasteAsQuotation' || it === 'insertFromDrop' || it === 'insertFromYank') {
          // The browser inserted on its own: put the box back and apply the paste rules.
          t.value = old;
          try { t.setSelectionRange(d.p, d.p + d.n); } catch (x) { /* ignore */ }
          incoming(f, ins, '', it === 'insertFromDrop' ? 'drop' : 'paste');
          return;
        }
        if (it === 'historyUndo' || it === 'historyRedo') { group(f, 'other'); S.rec.edit(f, tm, d.p, d.n, ins, it === 'historyUndo' ? 'undo' : 'redo'); changed(f); return; }
        var spaces = (ins.match(/ /g) || []).length;
        var keyLike = ((it === 'insertText' || it === '') && ins.length >= 1 && ins.length <= T.INSERT_TYPED_MAX && ins.indexOf('\n') < 0) ||
          ((it === 'insertLineBreak' || it === 'insertParagraph') && /^\n{1,2}$/.test(ins)) ||
          (it === 'insertCompositionText' && ins.length >= 1 && ins.length <= T.COMPOSE_MAX && spaces <= 1 && ins.indexOf('\n') < 0);
        if (keyLike) {
          if (d.n > 0) { group(f, 'other'); S.rec.edit(f, tm, d.p, d.n, '', 'del'); }
          group(f, 'type', d.p);
          S.rec.key(f, d.p, ins, tm);
          S.typed += ins.length;
          endGroup(f);
        } else if (!ins && d.n === 1 && (it === 'deleteContentBackward' || it === '') && t.selectionEnd === d.p) {
          group(f, 'type', d.p + 1);
          S.rec.key(f, d.p + 1, '\b', tm);
          endGroup(f);
        } else if (!ins) {
          group(f, 'other');
          S.rec.edit(f, tm, d.p, d.n, '', 'del');
        } else {
          var cls = 'ins';
          if (it === 'insertReplacementText' && ins.length <= T.FIX_MAX) cls = 'fix';
          else if ((it === 'insertText' || it === 'insertCompositionText') && ins.indexOf('\n') < 0 && C.words(ins) >= 2) cls = 'dict';
          else if (ins.length <= T.INSERT_TYPED_MAX) cls = 'fix';
          group(f, 'other');
          S.rec.edit(f, tm, d.p, d.n, ins, cls);
        }
        changed(f);
        if (C.isNote(f) || C.isItem(f)) autosize(t);
      }
      document.addEventListener('input', onInput, true);
      document.addEventListener('compositionstart', function () { S.composing = true; }, true);
      document.addEventListener('compositionend', function () { S.composing = false; }, true);
      document.addEventListener('beforeinput', function (e) {
        if (!isField(e.target)) return;
        var f = e.target.getAttribute('data-f');
        if (e.inputType === 'historyUndo') { e.preventDefault(); undo(f); }
        else if (e.inputType === 'historyRedo') { e.preventDefault(); redo(f); }
      }, true);
      document.addEventListener('keydown', function (e) {
        var t = e.target, ctrl = e.ctrlKey || e.metaKey;
        if (e.key === 'Escape') {
          if ($('recorded').className.indexOf('show') >= 0 && S.ack !== null) { closeRecorded(); return; }
          if ($('result').className.indexOf('show') >= 0) { $('result').className = 'modal'; return; }
        }
        if (e.key === 'Escape' && !$('pop').hidden) { closePop(true); return; }
        if (e.key === 'Escape' && $('suggest').className.indexOf('show') >= 0) { $('suggest-cancel').click(); return; }
        if (isField(t) && S.mode && !e.ctrlKey && !e.metaKey) {
          var ff = t.getAttribute('data-f');
          if (C.isNote(ff)) {
            if (e.key === 'Enter' && !e.shiftKey && !e.altKey) { e.preventDefault(); addNote(ff); return; }
            if (e.key === 'Backspace' && !t.value && !e.altKey) { e.preventDefault(); deleteNote(ff); return; }
            var dn = e.altKey ? { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key] : 0;
            if (dn) { e.preventDefault(); moveNote(ff, noteIndex(ff) + dn); try { el(ff).focus(); } catch (x) { /* ignore */ } return; }
          } else if (C.isItem(ff)) {
            if (e.key === 'Tab') { e.preventDefault(); setLevel(ff, e.shiftKey ? -1 : 1); try { el(ff).focus(); } catch (x) { /* ignore */ } return; }
            if (e.key === 'Enter' && !e.shiftKey && !e.altKey) { e.preventDefault(); addItem(ff); return; }
            if (e.key === 'Backspace' && !t.value && !e.altKey) { e.preventDefault(); deleteItem(ff); return; }
            var di = e.altKey ? { ArrowUp: -1, ArrowDown: 1 }[e.key] : 0;
            if (di) { e.preventDefault(); moveItem(ff, C.findIdx(S.doc.outline, ff) + di); try { el(ff).focus(); } catch (x) { /* ignore */ } return; }
          }
        }
        if (!isField(t) || !ctrl || e.altKey) return;
        var k = (e.key || '').toLowerCase(), f = t.getAttribute('data-f');
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(f); }
        else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(f); }
      }, true);
      document.addEventListener('focusin', function (e) { if (isField(e.target)) { S.lastField = e.target.getAttribute('data-f'); refresh(); } });
      // Anything that changes a box without an input event (an extension, a script): caught here.
      setInterval(function () {
        if (!S.mode || S.composing) return;
        var keys = Object.keys(S.doc.fields);
        for (var i = 0; i < keys.length; i++) {
          var f = keys[i], t = el(f);
          if (t && t.value !== S.doc.fields[f]) { resync(f, 'ext'); refreshSoon(); persist(); }
        }
      }, 1000);

      // ---------------------------------------------------------------- copy, cut, paste, drop
      function norm(t) { return C.str(t).replace(/\r\n?/g, '\n').replace(/[​‎‏﻿]/g, ''); }
      function flat(t) { return C.str(t).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').toLowerCase(); }
      function clipFrom(e, cut) {
        var t = e.target, text, src, pv = null, f = null, a = 0, b = 0;
        if (isField(t)) {
          f = t.getAttribute('data-f'); a = t.selectionStart; b = t.selectionEnd;
          if (a === b) return;
          text = t.value.slice(a, b); src = 'own'; pv = S.doc.prov[f].slice(a, b);
        } else {
          text = String(window.getSelection ? window.getSelection() : '');
          if (!text) return;
          src = 'source';
        }
        S.clip = { id: 'ws' + (++S.clipSeq) + '-' + now(), text: text.slice(0, 20000), src: src, pv: pv && pv.length <= 20000 ? pv : null };
        if (e.clipboardData) {
          e.preventDefault();
          e.clipboardData.setData('text/plain', text);
          e.clipboardData.setData('text/html', '<span data-ws-clip="' + S.clip.id + '">' + C.esc(text) + '</span>');
        }
        if (cut && f && S.mode && !t.disabled) {
          group(f, 'other');
          S.rec.edit(f, now(), a, b - a, '', 'del');
          t.value = S.doc.fields[f];
          t.setSelectionRange(a, a);
          changed(f);
        } else persist();
      }
      document.addEventListener('copy', function (e) { clipFrom(e, false); }, true);
      document.addEventListener('cut', function (e) { clipFrom(e, true); }, true);
      // Where did pasted text come from? Our own clipboard (marker or same
      // text), the student's own boxes, the provided sources: not counted.
      function classify(text, html) {
        var n = flat(text), i, k, raw;
        if (S.clip && ((html && html.indexOf('data-ws-clip="' + S.clip.id + '"') >= 0) || flat(S.clip.text) === n)) {
          return { c: S.clip.src === 'own' ? 'move' : 'quote', pv: S.clip.src === 'own' && S.clip.pv && S.clip.pv.length === text.length && S.clip.text === text ? S.clip.pv : null };
        }
        if (!n) return { c: 'move' };
        var keys = Object.keys(S.doc.fields);
        for (i = 0; i < keys.length; i++) {
          k = keys[i]; raw = S.doc.fields[k].indexOf(text);
          if (raw >= 0) return { c: 'move', pv: S.doc.prov[k].slice(raw, raw + text.length) };
          if (flat(S.doc.fields[k]).indexOf(n) >= 0) return { c: 'move' };
        }
        var given = [S.cfg.instructions, S.cfg.title];
        for (i = 0; i < S.cfg.sources.length; i++) given.push(S.cfg.sources[i].text, S.cfg.sources[i].title);
        for (i = 0; i < given.length; i++) if (flat(given[i]).indexOf(n) >= 0) return { c: 'quote' };
        return { c: 'paste' };
      }
      function refusal(why, n, how) {
        var p = S.cfg.paste;
        if (why === 'block') return how === 'drop' ? 'Dropping text from outside is turned off for this essay; type your own words.' : 'Pasting from outside is turned off for this essay; type your own words.';
        if (why === 'cap') return 'That ' + (how === 'drop' ? 'drop' : 'paste') + ' (' + C.fmt(n) + ' characters) would take you over your teacher’s limit of ' + C.fmt(p.limitChars) + ' pasted characters. Type it in your own words, or paste a shorter quote.';
        return 'That ' + (how === 'drop' ? 'drop' : 'paste') + ' (' + C.fmt(n) + ' characters) would take you over your teacher’s limit of ' + p.limitPercent + '% pasted. Type it in your own words, or paste a shorter quote.';
      }
      var msgTimer = null;
      function message(text, ok) {
        var m = $('paste-msg');
        m.textContent = text; m.className = 'msg show' + (ok ? ' ok' : '');
        clearTimeout(msgTimer);
        msgTimer = setTimeout(function () { m.className = 'msg'; }, ok ? 4000 : 9000);
      }
      function incoming(f, text, html, how) {
        var t = el(f);
        if (!S.mode || t.disabled) return;
        text = norm(text);
        if (!text) { message('Only text can be pasted here.'); return; }
        var a = t.selectionStart, b = t.selectionEnd, kind = classify(text, html);
        var note = C.isNote(f) ? C.findBy(S.doc.notes, f) : null, cited = kind.c === 'paste' && note && note.src && !S.cfg.paste.citedCount;
        if (kind.c === 'paste') {
          var why = cited ? (S.cfg.paste.mode === 'block' ? 'block' : '') : C.pasteVerdict(S.cfg, counted(), S.typed, text.length);
          if (why) {
            S.rec.event({ k: 'x', f: f, t: now(), n: text.length, why: why, via: how, x: text.slice(0, 160) });
            message(refusal(why, text.length, how));
            S.dirty = true; refresh(); persist();
            return;
          }
        }
        group(f, 'other');
        var pe = S.rec.edit(f, now(), a, b - a, text, kind.c, kind.pv);
        if (kind.c === 'paste') { S.pasted += text.length; if (cited && pe) { pe.cs = 1; S.cited += text.length; } }
        t.value = S.doc.fields[f];
        try { t.setSelectionRange(a + text.length, a + text.length); } catch (e) { /* ignore */ }
        if (kind.c === 'quote') message('Quoted from the sources. That’s fine; remember to say where it came from.', true);
        changed(f);
        refresh();
      }
      document.addEventListener('paste', function (e) {
        if (!isField(e.target)) return;
        e.preventDefault();
        var dt = e.clipboardData;
        incoming(e.target.getAttribute('data-f'), dt ? dt.getData('text/plain') : '', dt ? dt.getData('text/html') : '', 'paste');
      }, true);
      document.addEventListener('dragstart', function (e) {
        if (isField(e.target)) { e.preventDefault(); message('Dragging text inside a box is turned off. Use cut and paste to move your words.', true); }
      }, true);
      document.addEventListener('dragover', function (e) { if (isField(e.target)) e.preventDefault(); }, true);
      document.addEventListener('drop', function (e) {
        if (!isField(e.target)) return;
        e.preventDefault();
        var text = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
        incoming(e.target.getAttribute('data-f'), text, '', 'drop');
      }, true);

      // ---------------------------------------------------------------- leaving the page (recorded quietly)
      function goAway() { if (!S.mode || S.awayAt !== null) return; S.awayAt = now(); S.rec.event({ k: 'a', t: S.awayAt }); persist(); }
      function comeBack() { if (S.awayAt === null) return; var t = now(); S.rec.event({ k: 'b', t: t, ms: t - S.awayAt }); S.awayAt = null; persist(); }
      window.addEventListener('blur', goAway);
      window.addEventListener('focus', comeBack);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') goAway(); else comeBack(); });

      // ---------------------------------------------------------------- buttons
      $('stepper').addEventListener('click', function (e) {
        var b = e.target; while (b && b !== this && !b.getAttribute('data-stage')) b = b.parentNode;
        if (b && b !== this) setStage(b.getAttribute('data-stage'));
      });
      $('btn-prev').addEventListener('click', function () { var l = stages(), i = l.indexOf(S.stage); if (i > 0) setStage(l[i - 1]); });
      $('btn-next').addEventListener('click', function () { var l = stages(), i = l.indexOf(S.stage); if (i < l.length - 1) setStage(l[i + 1]); });
      $('btn-undo').addEventListener('click', function () { if (S.lastField) undo(S.lastField); });
      $('btn-redo').addEventListener('click', function () { if (S.lastField) redo(S.lastField); });
      function setPrompt(open) {
        $('prompt-body').hidden = !open;
        $('prompt-toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
        $('prompt-chev').innerHTML = open ? 'Hide &#9650;' : 'Show &#9660;';
      }
      $('prompt-toggle').addEventListener('click', function () { setPrompt($('prompt-body').hidden); });

      // What's recorded: shown before starting, reopened from the header.
      var recReturn = null;
      // Focus moves only when the student opened it (moving focus on load
      // inside an iframe is blocked by the browser's permissions policy).
      function openRecorded(byUser) {
        recReturn = byUser ? document.activeElement : null;
        $('recorded-ok').textContent = S.ack === null ? 'I understand, start writing' : 'Close';
        $('self-report').checked = !!S.selfReport;
        $('recorded').className = 'modal show';
        if (byUser) setTimeout(function () { try { $('recorded-ok').focus(); } catch (e) { /* ignore */ } }, 30);
      }
      function closeRecorded() {
        $('recorded').className = 'modal';
        if (recReturn && recReturn !== document.body && recReturn.focus) { try { recReturn.focus(); } catch (e) { /* ignore */ } }
        recReturn = null;
      }
      $('btn-recorded').addEventListener('click', function () { openRecorded(true); });
      $('recorded-ok').addEventListener('click', function () {
        if (S.ack === null && S.mode) { S.ack = now(); S.rec.event({ k: 'ack', t: S.ack }); }
        closeRecorded(); persist();
      });
      $('self-report').addEventListener('change', function () {
        S.selfReport = this.checked;
        if (S.mode) S.rec.event({ k: 'sr', t: now(), on: S.selfReport });
        persist();
      });

      // ================================================================ sticky notes, kinds, sources, outline
      // Structure changes are recorded events (moves and settings): they are
      // never typing and never pasting. Text inside notes, outline items and
      // "My sources" is typed into ordinary recorded boxes.
      function ev(e) { e.t = now(); S.rec.event(e); S.dirty = true; persist(); return e; }
      function kindStyle(k, edge) { var c = C.PALETTE[(k && k.color) || 'grey'] || C.PALETTE.grey; return 'background:' + c[0] + ';border-color:' + c[1] + (edge ? ';border-top-color:' + c[1] : ''); }
      function kindName(k) { return k ? (k.icon ? k.icon + ' ' : '') + k.name : 'Choose a kind'; }
      function canEditKinds() { return S.cfg.categories.studentEdit; }
      function keepFocus(fn) {   // re-render without losing the student's place
        var a = document.activeElement, id = a && a.id, s0 = null, s1 = null;
        try { if (a && a.selectionStart !== undefined) { s0 = a.selectionStart; s1 = a.selectionEnd; } } catch (e) { /* ignore */ }
        fn();
        var b = id && $(id);
        if (b && b !== document.activeElement) { try { b.focus(); if (s0 !== null) b.setSelectionRange(s0, s1); } catch (e) { /* ignore */ } }
      }
      function autosize(t) { if (!t || !t.offsetParent) return; t.style.height = 'auto'; t.style.height = Math.max(t.scrollHeight + 2, 30) + 'px'; }
      function noteIndex(id) { return C.findIdx(S.doc.notes, id); }

      // ---- the board
      function renderLegend() {
        var h = '', i, k, cnt = {};
        for (i = 0; i < S.doc.notes.length; i++) if (S.doc.notes[i].cat) cnt[S.doc.notes[i].cat] = (cnt[S.doc.notes[i].cat] || 0) + 1;
        for (i = 0; i < S.doc.cats.length; i++) {
          k = S.doc.cats[i];
          h += '<button type="button" class="lg" data-k="' + C.esc(k.id) + '" style="' + kindStyle(k) + '" aria-pressed="' + (S.filter === k.id) + '" title="' + C.esc(k.hint || k.name) + '">' + C.esc(kindName(k)) + ' <span class="cnt">' + (cnt[k.id] || 0) + '</span></button>';
        }
        $('legend').innerHTML = h;
        $('btn-kinds').hidden = !canEditKinds();
        $('btn-sources').textContent = 'My sources (' + S.doc.srcs.length + ')';
        $('btn-group').textContent = S.doc.view === 'grouped' ? 'Ungroup' : 'Group by kind';
      }
      function renderStructure() {
        var m = C.structureCheck(S.doc, S.cfg), b = $('structure'), i, h = '';
        if (S.cfg.categories.preset === 'plain' || !S.doc.notes.length) { b.innerHTML = ''; return; }
        if (!m.length) { b.className = 'structure ok'; b.textContent = 'Structure check: every part has a note.'; return; }
        for (i = 0; i < m.length; i++) h += '<li data-id="' + C.esc(m[i].id) + '"' + (i >= 2 && !S.allChecks ? ' hidden' : '') + '>' + C.esc(m[i].msg) + '</li>';
        b.className = 'structure';
        b.innerHTML = '<b>Structure check</b> (just ideas, nothing is required)' + (m.length > 2 ? ' <button type="button" class="more" id="sc-more">' + (S.allChecks ? 'show fewer' : 'show all ' + m.length) + '</button>' : '') + ':<ul>' + h + '</ul>';
      }
      function linkOptions(n) {
        var h = '<option value="">Goes with&hellip;</option>', i, o, k;
        for (i = 0; i < S.doc.notes.length; i++) {
          o = S.doc.notes[i]; if (o.id === n.id) continue;
          k = C.kindOf(S.doc, o.cat);
          h += '<option value="' + o.id + '"' + (n.link === o.id ? ' selected' : '') + '>' + C.esc('Note ' + (i + 1) + (k ? ' (' + k.name + ')' : '') + ': ' + C.str(S.doc.fields[o.id]).replace(/\s+/g, ' ').slice(0, 28)) + '</option>';
        }
        return h;
      }
      function noteHtml(n, i) {
        var k = C.kindOf(S.doc, n.cat), src = n.src ? C.srcLabel(S.doc, S.cfg, n.src) : '', qm = n.qm === 'q' ? '“” ' : n.qm === 'p' ? '≈ ' : '';
        var dim = S.filter && n.cat !== S.filter ? ' dim' : '';
        return '<div class="note' + dim + '" id="note-' + n.id + '" data-id="' + n.id + '" style="' + kindStyle(k, true) + '">' +
          '<div class="nrow"><button type="button" class="handle" data-act="drag" aria-label="Move note ' + (i + 1) + ' (arrow keys, or drag)" title="Drag to move (or Alt+arrow keys while typing)">&#10303;</button>' +
          '<button type="button" class="chipb' + (k ? '' : ' empty') + '" data-act="kind" aria-haspopup="menu" title="' + C.esc(k ? k.hint || k.name : 'What kind of note is this?') + '">' + C.esc(kindName(k)) + '</button><span class="sp"></span>' +
          '<button type="button" class="xbtn" data-act="del" aria-label="Delete note ' + (i + 1) + '">&#10005;</button></div>' +
          '<textarea class="fld note-t" id="f-' + n.id + '" data-f="' + n.id + '" spellcheck="true" aria-label="Note ' + (i + 1) + (k ? ' (' + C.esc(k.name) + ')' : '') + '" placeholder="Type an idea"></textarea>' +
          '<div class="nfoot"><button type="button" class="chipb' + (src ? '' : ' empty') + '" data-act="src" aria-haspopup="menu" title="' + C.esc(src || 'Add a source') + '">' + C.esc(src ? qm + src : '+ Source') + '</button>' +
          '<select class="link" data-act="link" aria-label="Note ' + (i + 1) + ' goes with">' + linkOptions(n) + '</select></div></div>';
      }
      function renderBoard() {
        keepFocus(function () {
          var h = '', i, notes = S.doc.notes;
          if (S.doc.view === 'grouped') {
            var cols = [], byK = {}, none = [];
            for (i = 0; i < notes.length; i++) { if (notes[i].cat && C.kindOf(S.doc, notes[i].cat)) (byK[notes[i].cat] = byK[notes[i].cat] || []).push(i); else none.push(i); }
            for (i = 0; i < S.doc.cats.length; i++) if (byK[S.doc.cats[i].id]) cols.push([S.doc.cats[i], byK[S.doc.cats[i].id]]);
            if (none.length) cols.push([null, none]);
            for (i = 0; i < cols.length; i++) {
              h += '<div class="gcol"><h3 style="' + kindStyle(cols[i][0]) + '">' + C.esc(cols[i][0] ? kindName(cols[i][0]) : 'No kind yet') + ' (' + cols[i][1].length + ')</h3>';
              for (var j = 0; j < cols[i][1].length; j++) h += noteHtml(notes[cols[i][1][j]], cols[i][1][j]);
              h += '</div>';
            }
            h += '<div class="gcol"><button type="button" class="addcard" data-act="add">+ Add a note</button></div>';
          } else {
            for (i = 0; i < notes.length; i++) h += noteHtml(notes[i], i);
            h += notes.length ? '<button type="button" class="addcard" data-act="add">+ Add a note</button>' : '<p class="have" style="grid-column:1/-1">No notes yet. Click <b>+ Add a note</b> and type one idea; press Enter for the next.</p>';
          }
          $('board').className = 'board' + (S.doc.view === 'grouped' ? ' grouped' : '');
          $('board').innerHTML = h;
          for (i = 0; i < notes.length; i++) { var t = el(notes[i].id); t.value = S.doc.fields[notes[i].id]; autosize(t); }
        });
        renderLegend(); renderStructure();
        renderSourcesPanel(); if (canEditKinds()) renderKindsPanel();
      }
      $('structure').addEventListener('click', function (e) { if (e.target.id === 'sc-more') { S.allChecks = !S.allChecks; renderStructure(); } });
      function addNote(after) {
        S.seq.n++;
        var id = 'n' + S.seq.n, at = after ? noteIndex(after) + 1 : S.doc.notes.length;
        ev({ k: 'na', id: id, at: at, cat: S.filter || null });
        if (!S.promptFolded) { S.promptFolded = true; setPrompt(false); }
        renderBoard(); refreshSoon();
        try { el(id).focus(); } catch (e) { /* ignore */ }
        return id;
      }
      function moveNote(id, to) {
        var i = noteIndex(id); to = Math.max(0, Math.min(S.doc.notes.length - 1, to));
        if (i < 0 || i === to) return;
        ev({ k: 'nm', id: id, to: to }); renderBoard();
      }
      var delArm = null;
      function armDelete(btn, key, fn) {
        if (delArm && delArm.key === key) { clearTimeout(delArm.timer); delArm = null; fn(); return; }
        if (delArm) { clearTimeout(delArm.timer); try { delArm.btn.className = delArm.cls; delArm.btn.innerHTML = delArm.html; } catch (e) { /* gone */ } }
        delArm = { key: key, btn: btn, cls: btn.className, html: btn.innerHTML };
        btn.className += ' armed'; btn.textContent = 'Delete?';
        delArm.timer = setTimeout(function () { if (delArm && delArm.key === key) { btn.className = delArm.cls; btn.innerHTML = delArm.html; delArm = null; } }, 4000);
      }
      function deleteNote(id) { var i = noteIndex(id); ev({ k: 'nd', id: id }); renderBoard(); refreshSoon(); var n = S.doc.notes[Math.max(0, i - 1)]; if (n) try { el(n.id).focus(); } catch (e) { /* ignore */ } }
      $('board').addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-act]') : null; if (!b || !S.mode) return;
        var card = b.closest('.note'), id = card ? card.getAttribute('data-id') : null, act = b.getAttribute('data-act');
        if (act === 'add') addNote(null);
        else if (act === 'del') { if (!C.words(S.doc.fields[id]) && !C.str(S.doc.fields[id]).replace(/\s/g, '')) deleteNote(id); else armDelete(b, 'n:' + id, function () { deleteNote(id); }); }
        else if (act === 'kind') openKindMenu(b, id);
        else if (act === 'src') openSourceMenu(b, id, '');
      });
      $('board').addEventListener('change', function (e) {
        if (e.target.getAttribute('data-act') !== 'link' || !S.mode) return;
        var id = e.target.closest('.note').getAttribute('data-id');
        ev({ k: 'nl', id: id, to: e.target.value || null }); renderStructure();
      });
      $('board').addEventListener('keydown', function (e) {
        var b = e.target;
        if (b.getAttribute && b.getAttribute('data-act') === 'drag') {
          var id = b.closest('.note').getAttribute('data-id'), d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
          if (d) { e.preventDefault(); moveNote(id, noteIndex(id) + d); var h = document.querySelector('#note-' + id + ' .handle'); if (h) h.focus(); }
        }
      });
      $('btn-addnote').addEventListener('click', function () { if (S.mode) addNote(null); });
      $('legend').addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.lg') : null; if (!b) return;
        var k = b.getAttribute('data-k'); S.filter = S.filter === k ? null : k; renderBoard();
      });
      $('btn-group').addEventListener('click', function () {
        if (!S.mode) return;
        if (S.doc.view === 'grouped') { ev({ k: 'nv', mode: 'board' }); renderBoard(); return; }
        var ord = [], i, j;
        for (i = 0; i < S.doc.cats.length; i++) for (j = 0; j < S.doc.notes.length; j++) if (S.doc.notes[j].cat === S.doc.cats[i].id) ord.push(S.doc.notes[j].id);
        for (j = 0; j < S.doc.notes.length; j++) if (ord.indexOf(S.doc.notes[j].id) < 0) ord.push(S.doc.notes[j].id);
        ev({ k: 'ng', ord: ord }); renderBoard();
      });

      // ---- drag (mouse, touch and pen: pointer events on the handle)
      var drag = null;
      function dropTarget(x, y, sel, horizontal) {
        var hit = document.elementFromPoint(x, y), t = hit && hit.closest ? hit.closest(sel) : null;
        if (!t || (drag && t.getAttribute('data-id') === drag.id)) return null;
        var r = t.getBoundingClientRect(), after = horizontal ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
        return { el: t, id: t.getAttribute('data-id'), after: after };
      }
      function clearDrop() { var x = document.querySelectorAll('.drop-before, .drop-after, .dragging'), i; for (i = 0; i < x.length; i++) x[i].className = x[i].className.replace(/ ?(drop-before|drop-after|dragging)/g, ''); }
      document.addEventListener('pointerdown', function (e) {
        var b = e.target.closest ? e.target.closest('.handle') : null; if (!b || !S.mode) return;
        var row = b.closest('.note, .orow'); if (!row) return;
        e.preventDefault();
        drag = { id: row.getAttribute('data-id'), note: row.className.indexOf('note') >= 0, target: null, pid: e.pointerId, moved: false };
        try { b.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
        row.className += ' dragging';
      });
      document.addEventListener('pointermove', function (e) {
        if (!drag || e.pointerId !== drag.pid) return;
        drag.moved = true;
        var t = dropTarget(e.clientX, e.clientY, drag.note ? '.note' : '.orow', drag.note && S.doc.view !== 'grouped');
        clearDrop(); var me = $(drag.note ? 'note-' + drag.id : 'row-' + drag.id); if (me) me.className += ' dragging';
        drag.target = t;
        if (t) t.el.className += t.after ? ' drop-after' : ' drop-before';
      });
      function endDrag(e) {
        if (!drag || (e && e.pointerId !== drag.pid)) return;
        var d = drag; drag = null; clearDrop();
        if (!d.target) return;
        var list = d.note ? S.doc.notes : S.doc.outline, from = C.findIdx(list, d.id), to = C.findIdx(list, d.target.id) + (d.target.after ? 1 : 0);
        if (to > from) to--;
        if (d.note) moveNote(d.id, to); else moveItem(d.id, to);
      }
      document.addEventListener('pointerup', endDrag);
      document.addEventListener('pointercancel', function () { drag = null; clearDrop(); });

      // ---- menus (kind and source): a small popover with keyboard support
      var popFor = null;
      function openPop(anchor, html, onPick) {
        var p = $('pop'), r = anchor.getBoundingClientRect();
        p.innerHTML = html; p.hidden = false;
        p.style.maxHeight = '';
        var w = p.offsetWidth, hgt = p.offsetHeight, x = Math.min(r.left, window.innerWidth - w - 8), below = window.innerHeight - 56 - r.bottom - 4, above = r.top - 12, y;
        if (hgt <= below || below >= above) { y = r.bottom + 4; p.style.maxHeight = Math.max(160, below) + 'px'; }
        else { p.style.maxHeight = above + 'px'; y = Math.max(8, r.top - Math.min(hgt, above) - 4); }
        p.style.left = Math.max(8, x) + 'px'; p.style.top = y + 'px';
        popFor = { anchor: anchor, pick: onPick };
        var first = p.querySelector('.pi[aria-checked="true"][data-v]:not([data-v=""])') || p.querySelector('.pi');
        if (first) first.focus();
      }
      function closePop(back) { $('pop').hidden = true; var a = popFor && popFor.anchor; popFor = null; if (back && a && document.body.contains(a)) try { a.focus(); } catch (e) { /* ignore */ } }
      $('pop').addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('.pi') : null; if (b && popFor) { var f = popFor.pick; f(b); } });
      $('pop').addEventListener('keydown', function (e) {
        var items = Array.prototype.slice.call($('pop').querySelectorAll('.pi')), i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
        else if (e.key === 'Escape') { e.preventDefault(); closePop(true); }
        else if (e.key === 'Tab') closePop(false);
      });
      document.addEventListener('pointerdown', function (e) { if (popFor && !$('pop').contains(e.target) && e.target !== popFor.anchor) closePop(false); }, true);
      function openKindMenu(anchor, id) {
        var n = C.findBy(S.doc.notes, id), h = '<h4>What kind of note?</h4>', i, k;
        for (i = 0; i < S.doc.cats.length; i++) { k = S.doc.cats[i]; h += '<button type="button" class="pi" role="menuitemradio" aria-checked="' + (n.cat === k.id) + '" data-v="' + C.esc(k.id) + '"><span class="dot2" style="' + kindStyle(k) + '"></span><span>' + C.esc(kindName(k)) + (k.hint ? '<small>' + C.esc(k.hint) + '</small>' : '') + '</span></button>'; }
        h += '<div class="sep"></div><button type="button" class="pi" role="menuitemradio" aria-checked="' + !n.cat + '" data-v="">No kind</button>';
        openPop(anchor, h, function (b) {
          var v = b.getAttribute('data-v') || null; closePop(false);
          if (v !== n.cat) { ev({ k: 'nk', id: id, cat: v }); }
          renderBoard();
          var kk = C.kindOf(S.doc, v), card = $('note-' + id);
          if (kk && kk.ask === 'source' && !n.src && card) openSourceMenu(card.querySelector('[data-act="src"]'), id, 'Which source?');
          else if (kk && kk.ask === 'page') { message('Quote from the text: add the page or line, e.g. (p. 12).', true); try { el(id).focus(); } catch (x) { /* ignore */ } }
          else if (card) { var kb = card.querySelector('[data-act="kind"]'); if (kb) kb.focus(); }
        });
      }
      function openSourceMenu(anchor, id, title) {
        var n = C.findBy(S.doc.notes, id), h = '<h4>' + C.esc(title || 'Where did this come from?') + '</h4>', i, ref;
        h += '<button type="button" class="pi" role="menuitemradio" aria-checked="' + !n.src + '" data-v="">No source</button>';
        for (i = 0; i < S.cfg.sources.length; i++) { ref = 't' + i; h += '<button type="button" class="pi" role="menuitemradio" aria-checked="' + (n.src === ref) + '" data-v="' + ref + '">' + C.esc(S.cfg.sources[i].title) + '</button>'; }
        for (i = 0; i < S.doc.srcs.length; i++) { ref = S.doc.srcs[i].id; h += '<button type="button" class="pi" role="menuitemradio" aria-checked="' + (n.src === ref) + '" data-v="' + ref + '">My source: ' + C.esc(C.srcLabel(S.doc, S.cfg, ref)) + '</button>'; }
        h += '<button type="button" class="pi" data-new="1">+ A new source of my own&hellip;</button><div class="sep"></div><h4>Is the note a quote?</h4>';
        h += '<button type="button" class="pi" role="menuitemradio" aria-checked="' + (n.qm === 'q') + '" data-q="q">“” Exact quote</button><button type="button" class="pi" role="menuitemradio" aria-checked="' + (n.qm === 'p') + '" data-q="p">≈ In my own words</button><button type="button" class="pi" role="menuitemradio" aria-checked="' + !n.qm + '" data-q="">Neither</button>';
        openPop(anchor, h, function (b) {
          closePop(false);
          if (b.getAttribute('data-new')) { var sid = addSource(); ev({ k: 'ns', id: id, src: sid }); renderBoard(); try { el(sid + 'a').focus(); } catch (x) { /* ignore */ } return; }
          if (b.getAttribute('data-q') !== null) { var q = b.getAttribute('data-q') || null; if (q !== n.qm) ev({ k: 'nq', id: id, q: q }); }
          else { var v = b.getAttribute('data-v') || null; if (v !== n.src) ev({ k: 'ns', id: id, src: v }); }
          renderBoard(); refreshSoon();
          var c = $('note-' + id); if (c) { var sb = c.querySelector('[data-act="src"]'); if (sb) sb.focus(); }
        });
      }

      // ---- kinds panel (rename, recolour, add) and my sources
      function renderKindsPanel() {
        var h = '<div class="prow"><b>Kinds</b> <span class="have">Rename a kind or pick its colour. Renamed kinds keep their place in the essay&rsquo;s structure.</span></div>', i, k, j, c;
        var R = C.roleNames(S.cfg);
        for (i = 0; i < S.doc.cats.length; i++) {
          k = S.doc.cats[i];
          h += '<div class="prow"><input type="text" class="kname" data-k="' + C.esc(k.id) + '" value="' + C.esc(k.name) + '" maxlength="40" aria-label="Name of kind ' + (i + 1) + '"><span class="have">' + C.esc(k.role ? 'role: ' + (R[k.role] || k.role) : 'no role') + '</span>';
          for (j = 0; j < C.PALETTE_KEYS.length; j++) { c = C.PALETTE_KEYS[j]; h += '<button type="button" class="sw" data-k="' + C.esc(k.id) + '" data-c="' + c + '" aria-pressed="' + (k.color === c) + '" aria-label="' + c + '" style="background:' + C.PALETTE[c][0] + ';border-color:' + C.PALETTE[c][1] + '"></button>'; }
          h += '</div>';
        }
        if (S.doc.cats.length < C.MAX_KINDS) {
          var ro = '<option value="">no role</option>', r;
          for (r in R) if (C.has(R, r)) ro += '<option value="' + r + '">' + C.esc(R[r]) + '</option>';
          h += '<div class="prow"><input type="text" id="new-kind-name" maxlength="40" placeholder="New kind, e.g. Personal story" aria-label="New kind name"><select id="new-kind-role" aria-label="Its role in the essay">' + ro + '</select><button type="button" class="btn small" id="btn-addkind">Add kind</button></div>';
        }
        $('kinds-panel').innerHTML = h;
      }
      $('btn-kinds').addEventListener('click', function () { var p = $('kinds-panel'); p.hidden = !p.hidden; this.setAttribute('aria-expanded', String(!p.hidden)); if (!p.hidden) renderKindsPanel(); });
      $('kinds-panel').addEventListener('change', function (e) {
        var t = e.target; if (!t.className || t.className.indexOf('kname') < 0 || !S.mode) return;
        var name = t.value.replace(/^\s+|\s+$/g, '').slice(0, 40), k = C.kindOf(S.doc, t.getAttribute('data-k'));
        if (k && name && name !== k.name) { ev({ k: 'kr', id: k.id, name: name }); renderBoard(); renderOutline(); }
      });
      $('kinds-panel').addEventListener('click', function (e) {
        var t = e.target; if (!S.mode) return;
        if (t.className === 'sw') { ev({ k: 'kc', id: t.getAttribute('data-k'), color: t.getAttribute('data-c') }); renderKindsPanel(); renderBoard(); renderOutline(); }
        else if (t.id === 'btn-addkind') {
          var name = $('new-kind-name').value.replace(/^\s+|\s+$/g, '').slice(0, 40); if (!name) { $('new-kind-name').focus(); return; }
          var used = {}, i, color = 'grey'; for (i = 0; i < S.doc.cats.length; i++) used[S.doc.cats[i].color] = 1;
          for (i = 0; i < C.PALETTE_KEYS.length; i++) if (!used[C.PALETTE_KEYS[i]]) { color = C.PALETTE_KEYS[i]; break; }
          S.seq.k++; ev({ k: 'ka', id: 'k' + S.seq.k, name: name, role: $('new-kind-role').value || null, color: color });
          renderKindsPanel(); renderBoard();
        }
      });
      function addSource() { S.seq.m++; var id = 'm' + S.seq.m; ev({ k: 'sa', id: id }); $('sources-panel').hidden = false; $('btn-sources').setAttribute('aria-expanded', 'true'); renderSourcesPanel(); return id; }
      function renderSourcesPanel() {
        keepFocus(function () {
          var h = '<div class="prow"><b>My sources</b> <span class="have">Type where an idea came from. Nothing is opened or checked; it is only text for your teacher.</span></div>', i, s;
          for (i = 0; i < S.doc.srcs.length; i++) {
            s = S.doc.srcs[i];
            h += '<div class="prow"><span class="have">' + (i + 1) + '.</span><input type="text" class="fld wide" id="f-' + s.id + 'a" data-f="' + s.id + 'a" placeholder="Title or author, e.g. Smith 2024" aria-label="My source ' + (i + 1) + ': title or author" spellcheck="true"><input type="text" class="fld wide" id="f-' + s.id + 'b" data-f="' + s.id + 'b" placeholder="Web address, or page/paragraph (optional)" aria-label="My source ' + (i + 1) + ': web address or page" spellcheck="false"></div>';
          }
          h += '<div class="prow"><button type="button" class="btn small" id="btn-addsrc">+ Add a source</button></div>';
          $('sources-panel').innerHTML = h;
          for (i = 0; i < S.doc.srcs.length; i++) { el(S.doc.srcs[i].id + 'a').value = S.doc.fields[S.doc.srcs[i].id + 'a']; el(S.doc.srcs[i].id + 'b').value = S.doc.fields[S.doc.srcs[i].id + 'b']; }
        });
        $('btn-sources').textContent = 'My sources (' + S.doc.srcs.length + ')';
      }
      $('btn-sources').addEventListener('click', function () { var p = $('sources-panel'); p.hidden = !p.hidden; this.setAttribute('aria-expanded', String(!p.hidden)); if (!p.hidden) renderSourcesPanel(); });
      $('sources-panel').addEventListener('click', function (e) { if (e.target.id === 'btn-addsrc' && S.mode) { var id = addSource(); try { el(id + 'a').focus(); } catch (x) { /* ignore */ } } });

      // ---- the outline
      function ensureOutline() {
        if (!S.mode) return;
        var items = [], first = !S.doc.outline.length && !C.words(S.doc.fields.th), i, n;
        for (i = 0; i < S.doc.notes.length; i++) { n = S.doc.notes[i]; if (S.doc.used[n.id]) continue; S.seq.o++; items.push(['o' + S.seq.o, n.id]); }
        if (items.length) ev({ k: 'ob', items: items, nw: !first });
      }
      function chipHtml(it) {
        var inf = C.itemInfo(S.doc, it), h = '';
        if (inf.kind) h += '<span class="kchip" style="' + kindStyle(inf.kind) + '">' + C.esc(kindName(inf.kind)) + '</span>';
        if (inf.src) h += '<span class="kchip" style="background:#fff;border-color:#c8cfc6">' + C.esc((inf.note && inf.note.qm === 'q' ? '“” ' : '') + C.srcLabel(S.doc, S.cfg, inf.src)) + '</span>';
        return h;
      }
      function rowHtml(it, i, lv, label, preview) {
        var inf = C.itemInfo(S.doc, it), edge = inf.kind ? C.PALETTE[inf.kind.color][1] : '#c8cfc6';
        var h = '<li class="orow lv' + lv + '" id="' + (preview ? 'pv-' : 'row-') + it.id + '" data-id="' + it.id + '" data-lv="' + lv + '" style="border-left-color:' + edge + '">';
        if (!preview) h += '<button type="button" class="handle" data-act="drag" aria-label="Move item ' + label + '" title="Drag to move (or Alt+Up/Down)">&#10303;</button>';
        h += '<span class="olabel">' + label + '</span><div class="ocol">';
        var meta = chipHtml(it) + (it.nw && !preview ? '<span class="newb">new note</span>' : '');
        if (meta) h += '<div class="ometa">' + meta + '</div>';
        if (preview) h += it.hd && !C.words(S.doc.fields[it.id]) ? '<div class="hdtxt">' + C.esc(it.hd) + '</div>' : '<div>' + C.esc(S.doc.fields[it.id] || '') + '</div>';
        else h += '<textarea class="fld item-t" id="f-' + it.id + '" data-f="' + it.id + '" rows="1" spellcheck="true" aria-label="Outline item ' + label + ', level ' + lv + '" placeholder="' + C.esc(it.hd || 'Type an outline item') + '"></textarea>';
        h += '</div>';
        if (!preview) h += '<div class="obtns"><button type="button" class="ib" data-act="out" aria-label="Outdent" title="Outdent (Shift+Tab)"' + (lv <= 1 ? ' disabled' : '') + '>&larr;</button><button type="button" class="ib" data-act="in" aria-label="Indent" title="Indent (Tab)"' + (!canIndent(i) ? ' disabled' : '') + '>&rarr;</button><button type="button" class="ib" data-act="up" aria-label="Move up" title="Move up (Alt+Up)"' + (i === 0 ? ' disabled' : '') + '>&uarr;</button><button type="button" class="ib" data-act="down" aria-label="Move down" title="Move down (Alt+Down)"' + (i === S.doc.outline.length - 1 ? ' disabled' : '') + '>&darr;</button><button type="button" class="ib" data-act="del" aria-label="Delete item">&#10005;</button></div>';
        return h + '</li>';
      }
      function canIndent(i) { var lv = C.levels(S.doc.outline); return i > 0 && lv[i] < 3 && lv[i] <= lv[i - 1]; }
      function renderOutline() {
        keepFocus(function () {
          var lv = C.levels(S.doc.outline), lb = C.outlineLabels(S.doc.outline), h = '', i;
          for (i = 0; i < S.doc.outline.length; i++) h += rowHtml(S.doc.outline[i], i, lv[i], lb[i], false);
          $('outline').innerHTML = h || '<li class="have">No items yet. Add notes in Brainstorm, or add an item here.</li>';
          for (i = 0; i < S.doc.outline.length; i++) { var t = el(S.doc.outline[i].id); t.value = S.doc.fields[S.doc.outline[i].id]; autosize(t); }
        });
        $('btn-suggest').hidden = S.cfg.categories.preset === 'plain';
        renderOlPanel();
      }
      function renderOlPanel() {
        var lv = C.levels(S.doc.outline), lb = C.outlineLabels(S.doc.outline), R = C.roleNames(S.cfg), h = '', i, it, inf, txt;
        if (C.words(S.doc.fields.th)) h += '<p class="opl"><b>Thesis:</b> ' + C.esc(S.doc.fields.th) + '</p>';
        for (i = 0; i < S.doc.outline.length; i++) {
          it = S.doc.outline[i]; inf = C.itemInfo(S.doc, it); txt = C.str(S.doc.fields[it.id]).replace(/^\s+|\s+$/g, '');
          if (!txt && !it.hd) continue;
          h += '<div class="opl lv' + lv[i] + '">' + lb[i] + ' ' + (txt ? C.esc(txt) : '<i>' + C.esc(it.hd) + '</i>') + (inf.kind && inf.kind.role && R[inf.kind.role] ? '<span class="rl">' + C.esc(R[inf.kind.role]) + '</span>' : '') + (inf.src ? ' <span class="kchip" style="background:#fff;border-color:#c8cfc6">' + C.esc(C.srcLabel(S.doc, S.cfg, inf.src)) + '</span>' : '') + '</div>';
        }
        $('ol-panel-body').innerHTML = h || '<p class="have">Your outline is empty.</p>';
        $('ol-panel').hidden = !S.cfg.stages.outline.on;
      }
      function moveItem(id, to) {
        var i = C.findIdx(S.doc.outline, id); to = Math.max(0, Math.min(S.doc.outline.length - 1, to));
        if (i < 0 || i === to) return;
        ev({ k: 'om', id: id, to: to }); renderOutline(); refreshSoon();
      }
      function setLevel(id, d) {
        var i = C.findIdx(S.doc.outline, id); if (i < 0) return;
        var lv = C.levels(S.doc.outline)[i];
        if (d > 0 && !canIndent(i)) return;
        if (d < 0 && lv <= 1) return;
        ev({ k: 'ol', id: id, lv: lv + d }); renderOutline(); refreshSoon();
      }
      function addItem(afterId) {
        var i = afterId ? C.findIdx(S.doc.outline, afterId) : S.doc.outline.length - 1, lv = i >= 0 ? C.levels(S.doc.outline)[i] : 1;
        S.seq.o++; var id = 'o' + S.seq.o;
        ev({ k: 'oi', id: id, at: i + 1, lv: lv }); renderOutline();
        try { el(id).focus(); } catch (e) { /* ignore */ }
      }
      function deleteItem(id) { var i = C.findIdx(S.doc.outline, id); ev({ k: 'od', id: id }); renderOutline(); refreshSoon(); var p = S.doc.outline[Math.max(0, i - 1)]; if (p) try { el(p.id).focus(); } catch (e) { /* ignore */ } }
      $('outline').addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-act]') : null; if (!b || !S.mode || b.disabled) return;
        var row = b.closest('.orow'), id = row.getAttribute('data-id'), act = b.getAttribute('data-act'), i = C.findIdx(S.doc.outline, id);
        if (act === 'in') setLevel(id, 1); else if (act === 'out') setLevel(id, -1);
        else if (act === 'up') moveItem(id, i - 1); else if (act === 'down') moveItem(id, i + 1);
        else if (act === 'del') { if (!C.str(S.doc.fields[id]).replace(/\s/g, '')) deleteItem(id); else armDelete(b, 'o:' + id, function () { deleteItem(id); }); return; }
        else return;
        var again = document.querySelector('#row-' + id + ' [data-act="' + act + '"]'); if (again && !again.disabled) again.focus(); else try { el(id).focus(); } catch (x) { /* ignore */ }
      });
      $('outline').addEventListener('keydown', function (e) {
        var b = e.target;
        if (b.getAttribute && b.getAttribute('data-act') === 'drag') {
          var rid = b.closest('.orow').getAttribute('data-id'), d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
          if (d) { e.preventDefault(); moveItem(rid, C.findIdx(S.doc.outline, rid) + d); var hh = document.querySelector('#row-' + rid + ' .handle'); if (hh) hh.focus(); }
        }
      });
      $('btn-additem').addEventListener('click', function () { if (S.mode) addItem(null); });

      // ---- Suggest an order: a preview, then one recorded event if accepted
      var pending = null;
      $('btn-suggest').addEventListener('click', function () {
        if (!S.mode) return;
        ensureOutline();
        var sg = C.suggestOutline(S.doc, S.cfg, S.seq.o);
        if (!sg) return;
        var d = C.cloneDoc(S.doc);
        C.applyEntry(d, { k: 'og', ord: sg.ord, del: sg.del, th: sg.th });
        pending = sg;
        var keep = S.doc; S.doc = d;
        var lv = C.levels(d.outline), lb = C.outlineLabels(d.outline), h = '', i;
        for (i = 0; i < d.outline.length; i++) h += rowHtml(d.outline[i], i, lv[i], lb[i], true);
        S.doc = keep;
        $('suggest-body').innerHTML = h;
        $('sg-lead').textContent = 'A possible ' + C.PRESETS[S.cfg.categories.preset].name.toLowerCase() + ' structure built from your notes and their kinds' + (sg.th ? '; your claim note also goes in the thesis box' : '') + '. Grey headings are hints, not text. Nothing changes unless you use it; you can still move anything afterwards.';
        $('suggest').className = 'modal show';
        $('suggest-ok').focus();
      });
      $('suggest-cancel').addEventListener('click', function () { pending = null; $('suggest').className = 'modal'; $('btn-suggest').focus(); });
      $('suggest-ok').addEventListener('click', function () {
        if (!pending) return;
        S.seq.o = pending.next;
        ev({ k: 'og', ord: pending.ord, del: pending.del, th: pending.th });
        pending = null; $('suggest').className = 'modal';
        el('th').value = S.doc.fields.th;
        renderOutline(); refresh();
      });

      // ---------------------------------------------------------------- saving (versioned state)
      // v1: { v, fields, prov (run-length), notes, outline, used, cats, srcs, view, sug, seq, stage, log, clock,
      // clip, seeded, ack, selfReport, submitted, submits, preservedOldState }.
      var MIGRATIONS = {};
      function migrate(st) {
        var raw;
        try { raw = C.copy(st); } catch (e) { raw = String(st); }
        try {
          if (!st || typeof st !== 'object') throw new Error('not an object');
          if (st.v === undefined) st.v = 1;
          if (st.v > STATE_VERSION) throw new Error('saved by a newer version (' + st.v + ')');
          while (st.v < STATE_VERSION) { if (!MIGRATIONS[st.v]) throw new Error('no migration from version ' + st.v); st = MIGRATIONS[st.v](st); }
          if (!st.fields || typeof st.fields !== 'object') throw new Error('no fields');
          if (!C.isArr(st.log)) st.log = [];
          return { state: st };
        } catch (e) {
          return { state: null, preserved: { raw: raw, reason: e.message, at: new Date().toISOString() } };
        }
      }
      function gatherState() {
        var prov = {}, k;
        for (k in S.doc.fields) if (C.has(S.doc.fields, k)) prov[k] = C.rle(S.doc.prov[k]);
        var d = S.doc, st = { v: STATE_VERSION, fields: d.fields, prov: prov, notes: d.notes, outline: d.outline, used: d.used, cats: d.cats, srcs: d.srcs, view: d.view, sug: d.sug, seq: S.seq,
          stage: S.stage, log: S.log, clock: now(), clip: S.clip,
          seeded: S.seeded, ack: S.ack, selfReport: S.selfReport, submitted: S.submitted, submits: S.submits };
        if (S.preserved) st.preservedOldState = S.preserved;
        return st;
      }
      var saveTimer = null;
      function persist() {
        if (S.mode !== 'live') return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () { try { Zest.saveState(gatherState()); } catch (e) { /* ignore */ } }, 800);
      }
      function restoreState(saved) {
        if (!saved) return '';
        var m = migrate(saved);
        if (!m.state) { S.preserved = m.preserved; S.rec.event({ k: 'load', t: now(), note: 'earlier work kept, not restored: ' + m.preserved.reason }); persist(); return 'preserved'; }
        var st = m.state, k, text, pv;
        var base = C.emptyDoc();
        base.notes = (C.isArr(st.notes) ? st.notes : []).filter(function (n) { return n && C.isNote(n.id); }); base.outline = (C.isArr(st.outline) ? st.outline : []).filter(function (n) { return n && C.isItem(n.id); }); base.used = st.used && typeof st.used === 'object' ? st.used : {};
        base.cats = C.isArr(st.cats) ? st.cats : []; base.srcs = (C.isArr(st.srcs) ? st.srcs : []).filter(function (x) { return x && /^m\d+$/.test(x.id); }); base.view = st.view === 'grouped' ? 'grouped' : 'board'; base.sug = C.num(st.sug);
        S.doc = C.cloneDoc(base);
        for (k in st.fields) if (C.has(st.fields, k)) {
          text = C.str(st.fields[k]);
          pv = st.prov && st.prov[k] ? C.unrle(st.prov[k]) : '';
          S.doc.fields[k] = text; S.doc.prov[k] = pv.length === text.length ? pv : C.repeat('t', text.length);
        }
        if (!S.doc.cats.length) S.doc.cats = C.presetKinds(S.cfg.categories.preset);
        var sq = st.seq || {}; S.seq = { n: C.num(sq.n), o: C.num(sq.o), m: C.num(sq.m), k: C.num(sq.k) };
        S.log = st.log;
        S.rec = new C.Recorder(S.log, S.doc);
        S.clockBase = C.num(st.clock); S.clockStart = Date.now();
        S.seeded = !!st.seeded; S.ack = st.ack === undefined || st.ack === null ? null : C.num(st.ack); S.selfReport = !!st.selfReport;
        S.clip = st.clip && typeof st.clip === 'object' ? st.clip : null;
        S.submitted = !!st.submitted; S.submits = C.num(st.submits);
        S.preserved = st.preservedOldState || null;
        var stt = C.stats(S.log, S.cfg); S.typed = stt.typedChars; S.pasted = stt.pastedChars; S.cited = stt.citedChars;
        S.undo = {}; S.redo = {};
        S.rec.event({ k: 's', t: now(), at: new Date().toISOString() });
        S.stage = null; renderAll();
        setStage(st.stage || stages()[0], true);
        return 'restored';
      }

      // ---------------------------------------------------------------- submit (two clicks, retry, attempts)
      function attempts() { try { return S.mode === 'live' && Zest.getAttempts ? Zest.getAttempts() : null; } catch (e) { return null; } }
      function updateSubmit() {
        var b = $('submit');
        if (S.submitting || S.armed) return;
        var att = attempts(), locked = S.submitted && att && att.canRetry === false;
        b.disabled = !S.mode || !!locked || !C.words(C.finalText(S.doc.fields, S.cfg));
        b.className = 'btn primary';
        b.textContent = S.retry ? 'Retry submit' : locked ? 'Submitted' : S.submitted ? 'Submit again' : 'Submit';
        b.title = b.disabled && !locked ? 'Write your essay first' : '';
      }
      $('submit').addEventListener('click', function () {
        var b = this;
        if (b.disabled || S.submitting) return;
        if (!S.armed && !S.retry) {
          var cs = checks(), done = 0, i; for (i = 0; i < cs.length; i++) if (cs[i].pass) done++;
          S.armed = true; b.className = 'btn armed';
          b.textContent = 'Click again to submit (' + done + ' of ' + cs.length + ' done)';
          var cl = $('checklist'); cl.className = 'card'; void cl.offsetWidth; cl.className = 'card flash';
          try { cl.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
          S.armTimer = setTimeout(function () { S.armed = false; updateSubmit(); }, 5000);
          return;
        }
        clearTimeout(S.armTimer); S.armed = false;
        doSubmit();
      });
      function doSubmit() {
        var b = $('submit');
        if (S.awayAt !== null) comeBack();
        var art = C.makeArtifacts({ cfg: S.cfg, doc: S.doc, log: S.log, seeded: S.seeded, ack: S.ack, selfReport: S.selfReport, preserved: S.preserved, version: VERSION });
        S.submitting = true; b.disabled = true; b.className = 'btn primary'; b.textContent = 'Submitting...';
        $('submit-msg').className = 'banner err';
        if (S.mode !== 'live') {
          S.submitting = false;
          try { sessionStorage.setItem(PREVIEW_KEY, JSON.stringify({ score: null, maxScore: null, artifacts: art, submittedAt: art.submittedAt })); } catch (e) { /* too big or blocked */ }
          showResult(art, 'preview');
          updateSubmit();
          return;
        }
        var p;
        try { p = Zest.submitWork({ artifacts: art, comment: 'Writing Studio: ' + art.done + ' of ' + art.total + ' checklist items done, ' + art.finalWords + ' words' }); } catch (e) { p = null; }
        if (!p || !p.then) { failed('Could not reach Canvas'); return; }
        p.then(function (res) {
          S.submitting = false;
          if (res && res.success) {
            S.retry = false; S.submitted = true; S.submits++;
            S.rec.event({ k: 'sub', t: now(), n: S.submits });
            try { Zest.saveState(gatherState()); } catch (e) { /* ignore */ }
            showResult(art, res.agsStatus || 'ok');
            updateSubmit();
          } else failed(res && res.error);
        }, function (err) { failed(err && err.message); });
      }
      function failed(msg) {
        S.submitting = false; S.retry = true; updateSubmit();
        $('submit-msg').textContent = 'Not submitted yet' + (msg ? ' (' + msg + ')' : '') + '. Your work is safe. Click Retry submit.';
        $('submit-msg').className = 'banner err show';
      }
      function showResult(art, status) {
        var t;
        $('r-title').textContent = status === 'preview' ? 'Preview: not submitted' : 'Submitted';
        if (status === 'preview') t = 'In Canvas your essay and its writing history go to your teacher, who grades it with the class rubric. Nothing was sent.';
        else if (status === 'failed') t = 'Your essay is saved and sent. Canvas has not marked it as submitted yet; it will update shortly, so there is no need to submit again.';
        else if (status === 'skipped') t = 'Your essay is saved. This page is not a graded assignment.';
        else t = 'Your essay went to your teacher, who grades it with the class rubric. You can keep improving it and submit again if your teacher allows.';
        $('r-text').textContent = t;
        $('r-done').textContent = art.done + ' of ' + art.total + ' checklist items done · ' + C.fmt(art.finalWords) + ' words';
        $('result').className = 'modal show';
        try { $('r-back').focus(); } catch (e) { /* ignore */ }
      }
      $('r-back').addEventListener('click', function () { $('result').className = 'modal'; });

      // ---------------------------------------------------------------- full screen
      function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
      function fsNote(msg) { var n = $('fs-note'); n.textContent = msg; n.className = 'banner info show'; setTimeout(function () { n.className = 'banner info'; }, 8000); }
      var NO_FS = 'Full screen isn’t allowed here; ask your teacher to turn on Fullscreen in the Zest settings.';
      $('btn-fs').addEventListener('click', function () {
        if (fsElement()) { var x = document.exitFullscreen || document.webkitExitFullscreen; try { var q = x && x.call(document); if (q && q.catch) q.catch(function () {}); } catch (e) { /* ignore */ } return; }
        if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled)) { fsNote(NO_FS); return; }
        var r = document.documentElement, req = r.requestFullscreen || r.webkitRequestFullscreen;
        try { var p = req.call(r); if (p && p.catch) p.catch(function () { fsNote(NO_FS); }); } catch (e) { fsNote(NO_FS); }
      });
      function onFs() {
        $('btn-fs').textContent = fsElement() ? 'Exit full screen' : 'Full screen';
        if (S.mode) { S.rec.event({ k: 'fs', t: now(), on: !!fsElement() }); persist(); }
      }
      document.addEventListener('fullscreenchange', onFs);
      document.addEventListener('webkitfullscreenchange', onFs);

      // ---------------------------------------------------------------- start-up: preview or live
      function fresh() {
        S.doc = C.emptyDoc(); S.log = []; S.rec = new C.Recorder(S.log, S.doc);
        S.clockBase = 0; S.clockStart = Date.now(); S.seeded = false; S.ack = null; S.selfReport = false; S.clip = null;
        S.submitted = false; S.submits = 0; S.retry = false; S.typed = 0; S.pasted = 0; S.awayAt = null; S.undo = {}; S.redo = {}; S.dirty = false; S.preserved = null;
        S.seq = { n: 0, o: 0, m: 0, k: 0 }; S.filter = null; S.cited = 0;
        S.rec.event({ k: 's', t: 0, at: new Date().toISOString() });
        S.rec.event({ k: 'ki', t: 0, cats: C.presetKinds(S.cfg.categories.preset) });
      }
      function begin() {
        renderShell(); fresh(); S.stage = null; renderAll();
        el('fi').disabled = false;
        S.stage = null; setStage(stages()[0], true);
        setPrompt(true);
        openRecorded(false);
      }
      function startPreview() {
        if (S.mode) return;
        S.mode = 'preview';
        S.cfg = C.resolveConfig(DEFAULT_CONFIG, {});
        begin();
        $('preview-banner').className = 'banner preview show';
        $('sync').className = 'pill show'; $('sync-dot').className = 'dot preview'; $('sync-text').textContent = 'Preview';
      }
      function param(k) { try { return Zest.getParameter(k, null); } catch (e) { return null; } }
      function startLive() {
        if (S.mode === 'live') return;
        var cfg = null;
        try { cfg = Zest.getAssessmentConfig(); } catch (e) { cfg = null; }
        S.cfg = C.resolveConfig(cfg || DEFAULT_CONFIG, { pasteMode: param('pasteMode'), showPasteMeter: param('showPasteMeter') });
        S.mode = 'live';
        $('preview-banner').className = 'banner preview';
        $('result').className = 'modal';
        begin();
        var labels = { synced: 'Saved', dirty: 'Saving soon', syncing: 'Saving...', error: 'Offline: saved on this device', expired: 'Reopen from Canvas to keep saving' };
        $('sync').className = 'pill show';
        Zest.onSyncStatus(function (s) { $('sync-dot').className = 'dot ' + s; $('sync-text').textContent = labels[s] || s; });
        Zest.loadState().then(function (st) {
          if (S.dirty) return;
          var how = restoreState(st);
          if (!how) return;
          if (S.ack !== null) closeRecorded();
          setPrompt(!C.words(C.finalText(S.doc.fields, S.cfg)) && S.stage === stages()[0]);
          refresh();
          if (how === 'preserved') $('restored-banner').textContent = 'This activity was updated and your earlier work could not be opened in it. It is kept safely and your teacher can see it; you can start again here.';
          $('restored-banner').className = 'banner restored show';
          if (how === 'preserved') return;
          setTimeout(function () { $('restored-banner').className = 'banner restored'; }, 5000);
        }, function () { /* nothing saved */ });
      }
      Zest.onReady(function () { startLive(); });
      setTimeout(function () { if (!S.mode && !Zest.isReady()) startPreview(); }, 1200);

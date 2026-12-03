      // ================================================================ Writing Studio: teacher review
      var C = WSCore;
      var PREVIEW_KEY = 'writing-studio-preview';
      function $(id) { return document.getElementById(id); }
      var esc = C.esc, num = C.num, str = C.str, isArr = C.isArr;
      function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined; }   // lookups by submitted strings
      var A = null, CFG = null, D = null, LOG = [], R = null, shown = null, hl = false, tab = 'final', selFlag = -1;
      var STAGE_FIELD = { draft: 'dr', revise: 'fi' };

      // ---------------------------------------------------------------- replay engine
      // One step per key of every typing run and one per other entry; the
      // text at any step is rebuilt with the same code the student page uses
      // (WSCore.applyEntry), from a checkpoint every 100 entries.
      var CP = 100;
      function spansFor(flags) {
        var out = [], i, f;
        for (i = 0; i < flags.length; i++) { f = flags[i] || {}; if (f.kind === 'away-burst' || f.kind === 'steady') out.push({ f: str(f.f), t0: num(f.t0), t1: num(f.t1) }); }
        return out;
      }
      function tagger(e, spans) {   // typed keys inside a flagged burst are tagged 'b'
        if (!spans.length || e.k !== 'r') return null;
        var hit = false, i, gaps, times = null;
        for (i = 0; i < spans.length; i++) if (spans[i].f === e.f) hit = true;
        if (!hit) return null;
        return function (j) {
          if (!times) { gaps = C.decGaps(e.g); times = []; var t = num(e.t); for (var q = 0; q < str(e.s).length; q++) { if (q) t += num(gaps[q]); times.push(t); } }
          for (var s = 0; s < spans.length; s++) if (spans[s].f === e.f && times[j] >= spans[s].t0 - 1 && times[j] <= spans[s].t1 + 1) return 'b';
          return 't';
        };
      }
      function buildReplay(log, spans) {
        var r = { log: log, li: [], k: [], t: [], rt: [], cps: [], tag: [], view: [], cache: null }, i, j, e, gaps, t, last = null, rt = 0, view = 'brainstorm';
        var doc = C.emptyDoc();
        function push(li, k, tm) {
          if (last !== null) rt += Math.max(0, Math.min(tm - last, C.T.IDLE_CAP_MS));
          last = tm; r.li.push(li); r.k.push(k); r.t.push(tm); r.rt.push(rt);
        }
        for (i = 0; i < log.length; i++) {
          if (i % CP === 0) r.cps.push(C.cloneDoc(doc));
          e = log[i];
          r.tag.push(e && typeof e === 'object' ? tagger(e, spans) : null);
          if (e && e.f && C.stageOf(e.f)) view = C.stageOf(e.f); else if (e && e.k === 'g' && own(C.STAGE_NAMES, e.to)) view = e.to;
          else if (e && /^n[a-z]$/.test(e.k)) view = 'brainstorm'; else if (e && /^o[a-z]$/.test(e.k)) view = 'outline';
          r.view.push(view);
          if (!e || typeof e !== 'object') { push(i, 0, last === null ? 0 : last); continue; }
          if (e.k === 'r') {
            gaps = C.decGaps(e.g); t = num(e.t);
            for (j = 0; j < str(e.s).length; j++) { if (j) t += num(gaps[j]); push(i, j + 1, t); }
            if (!str(e.s).length) push(i, 0, num(e.t));
          } else push(i, 0, num(e.t, last === null ? 0 : last));
          C.applyEntry(doc, e, undefined, r.tag[i]);
        }
        r.end = doc;
        return r;
      }
      // The doc just before entry li (cached for smooth playback).
      function docBefore(li) {
        var c = R.cache, d, i;
        if (c && c.li === li) return c.doc;
        if (c && c.li < li && li - c.li <= CP) { d = C.cloneDoc(c.doc); i = c.li; }
        else { d = C.cloneDoc(R.cps[Math.floor(li / CP)]); i = Math.floor(li / CP) * CP; }
        for (; i < li; i++) C.applyEntry(d, R.log[i], undefined, R.tag[i]);
        R.cache = { li: li, doc: d };
        return d;
      }
      function docAt(s) {
        var li = R.li[s], k = R.k[s], d = C.cloneDoc(docBefore(li)), e = R.log[li];
        if (e && e.k === 'r') C.applyEntry(d, e, k, R.tag[li]); else C.applyEntry(d, e, undefined, R.tag[li]);
        var caret = null;
        if (e && e.k === 'r') { var x = C.runEffect(e, k); caret = { f: e.f, p: Math.max(0, num(e.p) - x.del) + x.ins.length }; }
        else if (e && e.k === 'e') caret = { f: e.f, p: num(e.p) + str(e.i).length };
        return { doc: d, caret: caret, e: e };
      }

      // ---------------------------------------------------------------- captions
      var CLS = { paste: 'Pasted from outside', move: 'Moved own text', quote: 'Quoted from a source', ins: 'Inserted (not typed)', dict: 'Dictation-style insert', ext: 'Changed without typing', fix: 'Spelling fix', del: 'Deleted', undo: 'Undo', redo: 'Redo' };
      function where(f) { f = str(f); return own(C.FIELD_LABEL, f) ? C.FIELD_LABEL[f] : C.isNote(f) ? 'a note' : C.isItem(f) ? 'the outline' : C.isSrcField(f) ? 'My sources' : 'the essay'; }
      function kname(id) { var k = D ? C.kindOf(D, id) : null; return k ? k.name : 'no kind'; }
      function caption(e, s) {
        if (!e || typeof e !== 'object') return '';
        var n = str(e.i).length, i;
        if (e.k === 'r') {
          for (i = 0; i < A.flags.length; i++) { var f = A.flags[i]; if ((f.kind === 'away-burst' || f.kind === 'steady') && f.f === e.f && R.t[s] >= num(f.t0) - 1 && R.t[s] <= num(f.t1) + 1) return { text: str(f.caption), burst: true }; }
          return { text: 'Typing in ' + where(e.f) };
        }
        if (e.k === 'e') {
          if (e.c === 'paste') return { text: 'Pasted ' + C.fmt(n) + ' characters from outside into ' + where(e.f) + ': “' + str(e.i).slice(0, 90) + (n > 90 ? '…' : '') + '”' };
          if (e.c === 'del') return { text: 'Deleted ' + C.plural(num(e.n), 'character') + ' in ' + where(e.f) };
          if (e.c === 'fix') return { text: 'Spelling fix in ' + where(e.f) };
          return { text: (own(CLS, e.c) || 'Changed') + ': ' + C.plural(n, 'character') + ' in ' + where(e.f) };
        }
        if (e.k === 'x') return { text: 'Refused ' + (e.via === 'drop' ? 'drop' : 'paste') + ' (' + (e.why === 'block' ? 'pasting is off' : 'over the limit') + '): ' + C.plural(num(e.n), 'character') };
        if (e.k === 'a') return { text: 'Left the page' };
        if (e.k === 'b') return { text: 'Back after ' + C.dur(e.ms) + ' away' };
        if (e.k === 'g') return { text: 'Switched to ' + (own(C.STAGE_NAMES, e.to) || str(e.to)) };
        if (e.k === 's') return { text: 'Opened the activity' + (e.at ? ' (' + fmtDate(e.at) + ')' : '') };
        if (e.k === 'c') return { text: 'Revise started as a copy of the draft' };
        if (e.k === 'fs') return { text: e.on ? 'Entered full screen' : 'Left full screen' };
        if (e.k === 'ack') return { text: 'Read “What’s recorded” and started' };
        if (e.k === 'sr') return { text: e.on ? 'Said they use dictation or an assistive tool' : 'Unticked the dictation / assistive tool box' };
        if (e.k === 'pt') return { text: 'Added outline point ' + num(e.n) };
        var STR = { na: 'Added a sticky note', nd: 'Deleted a note', nm: 'Moved a note', ng: 'Grouped the notes by kind', nv: 'Showed the notes as a board', nq: e.q === 'q' ? 'Marked a note as an exact quote' : e.q === 'p' ? 'Marked a note as in their own words' : 'Cleared a note\u2019s quote mark',
          ki: 'Started with the ' + ((C.PRESETS[str(CFG && CFG.categories.preset)] || {}).name || '') + ' kinds of notes', kc: 'Changed the colour of a kind', sa: 'Added a source of their own', oi: 'Added an outline item', od: 'Deleted an outline item', om: 'Moved an outline item', ol: 'Moved an outline item to level ' + num(e.lv), og: 'Used \u201cSuggest an order\u201d and accepted it (a move, not typing)' };
        if (own(STR, e.k)) return { text: STR[e.k] };
        if (e.k === 'nk') return { text: 'Set a note\u2019s kind: ' + kname(e.cat) };
        if (e.k === 'nl') return { text: e.to ? 'Linked a note to another (goes with)' : 'Unlinked a note' };
        if (e.k === 'ns') return { text: e.src ? 'Attached a source to a note: ' + C.srcLabel(D || C.emptyDoc(), CFG, e.src) : 'Removed a note\u2019s source' };
        if (e.k === 'kr') return { text: 'Renamed a kind to \u201c' + str(e.name) + '\u201d' };
        if (e.k === 'ka') return { text: 'Added a kind \u201c' + str(e.name) + '\u201d' };
        if (e.k === 'ob') return { text: (e.nw ? 'Added ' : 'Built the outline from ') + C.plural(isArr(e.items) ? e.items.length : 0, 'note') + (e.nw ? ' new since the last visit' : '') };
        if (e.k === 'sub') return { text: 'Submitted (' + num(e.n) + ')' };
        if (e.k === 'load') return { text: 'Opened after an update: ' + str(e.note) };
        return { text: str(e.k) };
      }
      function fmtDate(iso) { var d = new Date(iso); return isNaN(d.getTime()) ? str(iso) : d.toLocaleString(); }

      // ---------------------------------------------------------------- text rendering with provenance
      function provHtml(text, prov, caretAt) {
        text = str(text); prov = str(prov);
        if (prov.length !== text.length) prov = C.repeat('t', text.length);
        var h = '', i = 0, j, tg;
        while (i <= text.length) {
          if (caretAt === i) h += '<span class="rc" id="rc"></span>';
          if (i === text.length) break;
          tg = prov.charAt(i); j = i + 1;
          while (j < text.length && prov.charAt(j) === tg && j !== caretAt) j++;
          h += tg === 't' ? esc(text.slice(i, j)) : '<span class="pv-' + esc(tg) + '">' + esc(text.slice(i, j)) + '</span>';
          i = j;
        }
        return h;
      }
      function stageHtml(doc, stage, caret) {
        var h = '', i, f, fs;
        function part(fid, label) {
          var c = caret && caret.f === fid ? caret.p : null, t = doc.fields[fid];
          if (!t && c === null && label) return '';
          return (label ? '<span class="rv-label">' + esc(label) + '</span>' : '') + provHtml(t, doc.prov[fid], c);
        }
        if (stage === 'brainstorm') {
          for (i = 0; i < doc.notes.length; i++) { var n = doc.notes[i], k = C.kindOf(doc, n.cat); h += '<span class="rnote" style="' + kstyle(k) + '"><span class="rv-label" style="color:#1f2a25">' + esc(k ? k.name : 'Note ' + (i + 1)) + (n.src ? ' \u00b7 ' + esc(C.srcLabel(doc, CFG, n.src)) : '') + '</span>' + part(n.id, '') + '</span>'; }
          if (!doc.notes.length) h = '<span class="muted">(no notes yet)</span>';
          return h;
        }
        if (stage === 'outline') { h += part('th', 'Thesis'); var lv = C.levels(doc.outline), lb = C.outlineLabels(doc.outline); for (i = 0; i < doc.outline.length; i++) { var it = doc.outline[i]; h += '<span class="ritem lv' + lv[i] + '"><b>' + lb[i] + '</b> ' + (str(doc.fields[it.id]) || caret && caret.f === it.id ? provHtml(doc.fields[it.id], doc.prov[it.id], caret && caret.f === it.id ? caret.p : null) : '<i class="muted">' + esc(it.hd || '') + '</i>') + '</span>'; } }
        else if (stage === 'reflect') { fs = CFG.reflectionQuestions; for (i = 0; i < 3; i++) h += part('r' + (i + 1), fs[i] || 'Question ' + (i + 1)); }
        else { f = STAGE_FIELD[stage] || 'dr'; h = part(f, ''); }
        return h || '<span class="muted">(empty)</span>';
      }

      // ---------------------------------------------------------------- replay UI
      var cur = 0, timer = null, playRT = 0, lastFrame = 0;
      function showStep(s) {
        if (!R || !R.li.length) return;
        s = Math.max(0, Math.min(R.li.length - 1, s)); cur = s;
        $('scrub').value = s;
        var x = docAt(s), e = x.e, view = R.view[R.li[s]];
        var cap = caption(e, s);
        $('caption').textContent = C.mmss(R.t[s]) + '  ' + (cap ? cap.text : '');
        $('caption').className = cap && cap.burst ? 'burst' : '';
        $('rv-stage').textContent = 'Step ' + (s + 1) + ' of ' + R.li.length + ' · ' + (C.STAGE_NAMES[view] || '');
        var wf = STAGE_FIELD[view];
        $('rv-words').textContent = wf ? C.plural(C.words(x.doc.fields[wf]), 'word') : '';
        var v = $('replay-view');
        v.innerHTML = stageHtml(x.doc, view, x.caret);
        var rc = $('rc');
        if (rc) { var top = rc.offsetTop - v.offsetTop; if (top < v.scrollTop + 20 || top > v.scrollTop + v.clientHeight - 30) v.scrollTop = Math.max(0, top - v.clientHeight / 2); }
        $('rtime').textContent = C.mmss(R.rt[s]) + ' / ' + C.mmss(R.rt[R.rt.length - 1]) + ' replay time';
      }
      function stepAtRT(rt) { var lo = 0, hi = R.rt.length - 1; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (R.rt[m] <= rt) lo = m; else hi = m - 1; } return lo; }
      function stepAtT(t, li) { for (var s = 0; s < R.li.length; s++) if (R.li[s] >= li && R.t[s] >= t - 1) return s; return R.li.length - 1; }
      function stop() { if (timer) { clearInterval(timer); timer = null; } $('play').textContent = 'Play'; }
      $('scrub').addEventListener('input', function () { stop(); showStep(+this.value); });
      $('play').addEventListener('click', function () {
        if (timer) { stop(); return; }
        if (cur >= R.li.length - 1) cur = 0;
        playRT = R.rt[cur]; lastFrame = Date.now();
        $('play').textContent = 'Pause';
        timer = setInterval(function () {
          var t = Date.now(), sp = +$('speed').value || 16;
          playRT += (t - lastFrame) * sp; lastFrame = t;
          var s = stepAtRT(playRT);
          if (s !== cur) showStep(s);
          if (s >= R.li.length - 1) stop();
        }, 60);
      });
      function markers() {
        var h = '', max = R.rt[R.rt.length - 1] || 1, i, e, s = 0, n = 0, cls;
        for (i = 0; i < R.log.length && n < 400; i++) {
          while (s < R.li.length - 1 && R.li[s] < i) s++;
          e = R.log[i]; if (!e) continue;
          cls = e.k === 'e' && e.c === 'paste' ? 'paste' : e.k === 'e' && (e.c === 'ins' || e.c === 'dict' || e.c === 'ext') ? 'ins' : e.k === 'x' ? 'refused' : e.k === 'b' ? 'away' : e.k === 'g' ? 'stage' : e.k === 's' ? 'session' : '';
          if (cls) { h += '<span class="mk ' + cls + '" style="left:' + (R.rt[s] / max * 100).toFixed(2) + '%"></span>'; n++; }
        }
        for (i = 0; i < A.flags.length; i++) { s = stepAtT(num(A.flags[i].t0), num(A.flags[i].li0)); h += '<span class="mk mflag" style="left:' + (R.rt[s] / max * 100).toFixed(2) + '%"></span>'; }
        $('markers').innerHTML = h;
      }

      // ---------------------------------------------------------------- panels
      function tile(label, value, alert) { return '<div class="tile' + (alert ? ' alert' : '') + '"><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>'; }
      function renderTiles() {
        var st = A.stats || {}, pct = Math.round(num(st.pasteShare) * 100);
        $('tiles').innerHTML = tile('Time writing', C.dur(st.activeMs)) + tile('Sessions', C.fmt(st.sessions || 1)) + tile('Final words', C.fmt(A.finalWords)) +
          tile('Typed / pasted', (100 - pct) + '% / ' + pct + '%', pct > 0) + tile('Outside pastes', C.fmt(st.pastesOut) + ' · ' + C.fmt(st.pastedChars) + ' ch', num(st.pastesOut) > 0) +
          tile('Refused pastes', C.fmt(st.pasteAttempts), num(st.pasteAttempts) > 0) + tile('Inserted, not typed', C.fmt(st.inserts) + ' · ' + C.fmt(st.insertedChars) + ' ch', num(st.inserts) > 0) +
          tile('Flags', C.fmt(A.flags.length), A.flags.length > 0);
      }
      function finalHtml() {
        var f = A.finalField === 'dr' || A.finalField === 'fi' ? A.finalField : C.finalField(CFG, A.fields), d = R ? R.end : null;
        var text = str(A.finalText), prov = d && d.fields[f] === text ? d.prov[f] : '';
        return '<p class="muted">' + C.fmt(C.words(text)) + ' words</p><div class="essay box' + (hl ? '' : ' nohl') + '">' + provHtml(text, prov, null) + '</div>';
      }
      function plainBox(t) { return '<p class="muted">' + C.fmt(C.words(t)) + ' words</p><div class="essay box">' + (str(t) ? esc(t) : '<span class="muted">(empty)</span>') + '</div>'; }
      function kstyle(k) { var c = C.PALETTE[(k && k.color) || 'grey'] || C.PALETTE.grey; return 'background:' + c[0] + ';border-color:' + c[1]; }
      function chip(k) { return k ? '<span class="kchip" style="' + kstyle(k) + '">' + esc((k.icon ? k.icon + ' ' : '') + k.name) + '</span>' : ''; }
      function schip(ref, qm) { return ref ? '<span class="kchip src">' + esc((qm === 'q' ? '\u201c\u201d ' : qm === 'p' ? '\u2248 ' : '') + C.srcLabel(D, CFG, ref)) + '</span>' : ''; }
      function boardHtml() {
        var h = '', i, n, k, b = A.breakdown || {}, R = C.roleNames(CFG), r, kk, parts;
        if (!D.notes.length) return '<p class="muted">No sticky notes.</p>';
        h += '<p class="muted"><b>' + C.plural(num(b.notes), 'note') + '</b> with words';
        var byRole = b.byRole && typeof b.byRole === 'object' ? b.byRole : {};
        for (r in byRole) if (own(byRole, r)) { parts = []; for (kk in byRole[r]) if (own(byRole[r], kk)) parts.push(num(byRole[r][kk]) + ' ' + kk); h += ' &middot; <b>' + esc(r) + ':</b> ' + esc(parts.join(', ')); }
        h += '</p>';
        var sc = isArr(A.structure) ? A.structure : [];
        if (CFG.categories.preset !== 'plain') h += '<div class="sc-box"><b>Structure check the student saw:</b> ' + (sc.length ? '<ul>' + sc.map(function (m) { return '<li>' + esc(m && m.msg) + '</li>'; }).join('') + '</ul>' : 'every part had a note.') + '</div>';
        h += '<div class="rboard">';
        for (i = 0; i < D.notes.length; i++) {
          n = D.notes[i]; k = C.kindOf(D, n.cat);
          h += '<div class="rcard" id="rn-' + esc(n.id) + '" style="' + kstyle(k) + '"><div class="rmeta"><span class="muted">' + (i + 1) + '.</span> ' + chip(k) + schip(n.src, n.qm) + '</div><div class="rtext">' + (str(D.fields[n.id]) ? esc(D.fields[n.id]) : '<span class="muted">(empty)</span>') + '</div>' + (n.link && C.findBy(D.notes, n.link) ? '<div class="muted">goes with ' + esc(C.noteLabel(D, n.link)) + '</div>' : '') + '</div>';
        }
        return h + '</div>';
      }
      function outlineHtml() {
        var h = '<div class="ol-row"><b>Thesis:</b> ' + (str(D.fields.th) ? esc(D.fields.th) : '<span class="muted">(empty)</span>') + '</div>', i, it, inf, lv = C.levels(D.outline), lb = C.outlineLabels(D.outline);
        h += '<ol class="routline">';
        for (i = 0; i < D.outline.length; i++) {
          it = D.outline[i]; inf = C.itemInfo(D, it);
          var edge = inf.kind ? (C.PALETTE[inf.kind.color] || C.PALETTE.grey)[1] : '#c8cfc6';
          h += '<li class="ritem lv' + lv[i] + '" style="border-left-color:' + edge + '"><b>' + lb[i] + '</b> ' + chip(inf.kind) + schip(inf.src, inf.note && inf.note.qm) + ' ' + (str(D.fields[it.id]) ? esc(D.fields[it.id]) : '<i class="muted">' + esc(it.hd || '(empty)') + '</i>') + (it.from ? '' : ' <span class="muted">(added in the outline)</span>') + '</li>';
        }
        h += '</ol>';
        var parts = isArr(A.parts) ? A.parts : [];
        if (parts.length) h += '<div class="sc-box"><b>Structure parts in the outline:</b> ' + parts.map(function (p) { return '<span class="' + (p && p.ok ? 'ok' : 'no') + '">' + (p && p.ok ? '&#10003;' : '&#10007;') + '</span> ' + esc(p && p.label) + (p && p.have ? ' (' + esc(p.have) + ')' : ''); }).join(' &nbsp; ') + '</div>';
        h += '<p class="muted">\u201cSuggest an order\u201d: ' + (num(A.suggestUsed) ? 'used and accepted ' + C.plural(num(A.suggestUsed), 'time') + ' (context only, not a concern)' : 'not used') + '.</p>';
        return h;
      }
      function pathLabels() {   // 2.a.i style references
        var lv = C.levels(D.outline), lb = C.outlineLabels(D.outline), stack = [], out = [], i;
        for (i = 0; i < lb.length; i++) { stack.length = lv[i] - 1; stack.push(lb[i].replace(/\.$/, '')); out.push(stack.join('.')); }
        return out;
      }
      function renderSources() {
        var list = isArr(A.sources) ? A.sources : [], h = '', i, j, s, notes, items;
        for (i = 0; i < list.length; i++) {
          s = list[i] || {}; notes = []; items = [];
          for (j = 0; j < D.notes.length; j++) if (D.notes[j].src === s.ref) notes.push(j + 1);
          var pl = pathLabels(); for (j = 0; j < D.outline.length; j++) { var inf = C.itemInfo(D, D.outline[j]); if (inf.src === s.ref) items.push(pl[j]); }
          h += '<li><b>' + esc(s.label) + '</b>' + (s.teacher ? ' <span class="muted">(provided)</span>' : ' <span class="muted">(student\u2019s own)</span>') + (s.title && s.title !== s.label ? ': ' + esc(s.title) : '') + (s.where ? ' <span class="muted">&middot; ' + esc(s.where) + '</span>' : '') +
            '<br><span class="' + (notes.length ? '' : 'muted') + '">' + (notes.length ? 'Notes ' + esc(notes.join(', ')) + (items.length ? '; outline items ' + esc(items.join(', ')) : '') : 'not used') + '</span></li>';
        }
        $('sources-used').innerHTML = h || '<li class="muted">No sources were provided or added.</li>';
      }
      function renderTab() {
        var F = A.fields, h = '', i;
        $('hl-bar').hidden = tab !== 'final';
        if (tab === 'final') h = finalHtml();
        else if (tab === 'brainstorm') h = CFG.stages.brainstorm.on ? boardHtml() : '<p class="muted">Brainstorm was turned off.</p>';
        else if (tab === 'outline') h = CFG.stages.outline.on ? outlineHtml() : '<p class="muted">Outline was turned off.</p>';
        else if (tab === 'draft') h = CFG.stages.draft.on ? plainBox(F.dr) : '<p class="muted">Draft was turned off; the essay was written in Revise.</p>';
        else if (tab === 'diff') {
          if (!(CFG.stages.draft.on && CFG.stages.revise.on)) h = '<p class="muted">Draft or Revise was turned off, so there is no draft-to-final comparison.</p>';
          else {
            var d = C.diffWords(F.dr, F.fi), b = '';
            for (i = 0; i < d.ops.length; i++) b += d.ops[i][0] === '=' ? esc(d.ops[i][2]) : d.ops[i][0] === '+' ? '<ins>' + esc(d.ops[i][1]) + '</ins>' : '<del>' + esc(d.ops[i][1]) + '</del>';
            h = '<p><b>' + d.pct + '% changed</b> from draft to final: <ins>+' + C.fmt(d.added) + ' words</ins> <del>−' + C.fmt(d.removed) + ' words</del> (' + C.fmt(C.words(F.dr)) + ' → ' + C.fmt(C.words(F.fi)) + ' words)</p><div class="essay box">' + b + '</div>';
          }
        }
        else if (tab === 'reflect') {
          if (!CFG.stages.reflect.on) h = '<p class="muted">Reflection was turned off.</p>';
          else for (i = 0; i < CFG.reflectionQuestions.length; i++) h += '<div class="q">' + (i + 1) + '. ' + esc(CFG.reflectionQuestions[i]) + '</div><div class="essay">' + (str(F['r' + (i + 1)]) ? esc(F['r' + (i + 1)]) : '<span class="muted">(no answer)</span>') + '</div>';
        }
        $('stage-view').innerHTML = h;
        var tabs = document.querySelectorAll('.tab');
        for (i = 0; i < tabs.length; i++) tabs[i].setAttribute('aria-selected', tabs[i].getAttribute('data-tab') === tab ? 'true' : 'false');
      }
      $('tabs').addEventListener('click', function (e) { var t = e.target.getAttribute && e.target.getAttribute('data-tab'); if (t) { tab = t; renderTab(); } });
      $('hl-toggle').addEventListener('click', function () { hl = !hl; this.setAttribute('aria-pressed', hl ? 'true' : 'false'); $('legend').hidden = !hl; renderTab(); });
      function renderFlags() {
        var h = '', i, f;
        if (!A.flags.length) h = '<div class="noflags">No flags. Nothing in how this essay was written stood out. That is not proof either way; the replay and the questions are still there.</div>';
        for (i = 0; i < A.flags.length; i++) {
          f = A.flags[i] || {};
          h += '<button type="button" class="flag" data-i="' + i + '"><span class="ft">' + esc(f.title) + '</span><span class="fc">' + esc(f.caption) + '</span><span class="fm">' + esc(C.STAGE_NAMES[f.stage] || '') + ' · at ' + esc(C.mmss(f.t0)) + ' · ' + esc(f.disclaimer || 'Worth a conversation, not proof.') + ' Click to see it in the replay.</span><span class="fd">' + esc(f.detail) + '</span>' + (f.note ? '<span class="fn">' + esc(f.note) + '</span>' : '') + '</button>';
        }
        if (A.selfReport) h += '<p class="muted">The student said they use dictation or another assistive tool.</p>';
        $('flags').innerHTML = h;
      }
      $('flags').addEventListener('click', function (e) {
        var b = e.target; while (b && b !== this && !b.getAttribute('data-i')) b = b.parentNode;
        if (!b || b === this || !R) return;
        var i = +b.getAttribute('data-i'), f = A.flags[i], bs = document.querySelectorAll('.flag');
        for (var j = 0; j < bs.length; j++) bs[j].className = 'flag' + (j === i ? ' sel' : '');
        selFlag = i; stop();
        showStep(stepAtT(num(f.t0), num(f.li0)));
        try { $('replay-card').scrollIntoView({ block: 'nearest' }); } catch (x) { /* ignore */ }
      });
      function renderOral() {
        var q = isArr(A.oral) ? A.oral : [], h = '', i;
        for (i = 0; i < q.length; i++) h += '<li>' + esc(q[i] && q[i].q) + '</li>';
        $('oral').innerHTML = h || '<li class="muted">No questions (the essay is empty).</li>';
      }
      function renderChecks() {
        var cs = isArr(A.checks) ? A.checks : [], h = '', i, c;
        for (i = 0; i < cs.length; i++) { c = cs[i] || {}; h += '<li><span class="' + (c.pass ? 'ok' : 'no') + '">' + (c.pass ? '&#10003;' : '&#10007;') + '</span> ' + esc(c.label) + ' <span class="muted">(' + esc(c.have) + ')</span></li>'; }
        $('checks').innerHTML = h;
        $('done-pill').textContent = num(A.done) + ' of ' + num(A.total) + ' checklist items done';
      }
      function renderLog() {
        var st = A.stats || {}, rows = [], i, p, h;
        var add = function (list, kind) { if (isArr(list)) for (i = 0; i < list.length; i++) { p = list[i] || {}; rows.push({ t: num(p.t), f: str(p.f), stage: str(p.stage), n: num(p.n), x: str(p.x), kind: kind || str(p.c), why: str(p.why), into: p.note ? str(p.note) + (p.kind ? ' (' + str(p.kind) + ')' : '') + (p.src ? ', source: ' + str(p.src) : ', no source') : '', cs: !!p.cs }); } };
        add(st.pastes, 'paste'); add(st.attempts, 'refused'); add(st.others);
        rows.sort(function (a, b) { return a.t - b.t; });
        var LBL = { paste: 'Outside paste', refused: 'Refused', move: 'Moved own text', quote: 'Quoted source', ins: 'Inserted', dict: 'Dictation-style', ext: 'Changed w/o typing' };
        var TAGC = { paste: 'paste', refused: 'refused', move: 'move', quote: 'quote' };
        if (!rows.length) h = '<p class="muted">No pastes, refused pastes or inserts. Everything was typed.</p>';
        else {
          h = '<table class="log"><tr><th>When</th><th>What</th><th>Chars</th><th>Text (first 160)</th></tr>';
          for (i = 0; i < rows.length; i++) {
            p = rows[i];
            h += '<tr><td><button type="button" class="linkbtn" data-t="' + p.t + '">' + esc(C.mmss(p.t)) + '</button><br><span class="muted">' + esc(own(C.STAGE_NAMES, p.stage) || '') + '</span></td><td><span class="tag ' + (own(TAGC, p.kind) || 'ins') + '">' + esc(own(LBL, p.kind) || p.kind) + '</span>' + (p.kind === 'refused' ? '<br><span class="muted">' + esc(p.why === 'block' ? 'pasting off' : p.why === 'cap' ? 'over the character cap' : 'over the limit') + '</span>' : '') + '</td><td>' + C.fmt(p.n) + '</td><td class="x">' + esc(p.x) + (p.n > 160 ? '…' : '') + (p.into ? '<br><span class="muted">into ' + esc(p.into) + (p.cs ? ' (cited: not counted toward the limit)' : '') + '</span>' : '') + '</td></tr>';
          }
          h += '</table>';
        }
        h += '<p class="muted">Paste share = pasted ÷ (pasted + typed) characters, counting every character ever pasted (deleting or retyping pasted text does not lower it). Paste setting: ' + esc((A.settings && A.settings.pasteMode) || CFG.paste.mode) + (CFG.paste.mode === 'limit' ? ' (' + CFG.paste.limitPercent + '%' + (CFG.paste.limitChars ? ', ' + CFG.paste.limitChars + ' characters' : '') + ')' : '') + '.</p>';
        $('pastelog').innerHTML = h;
        var d = isArr(A.disclosure) ? A.disclosure : C.disclosure(CFG), t = '', j;
        for (i = 0; i < d.length; i++) { t += '<h3>' + esc(d[i] && d[i].h) + '</h3><ul>'; var ps = d[i] && isArr(d[i].p) ? d[i].p : []; for (j = 0; j < ps.length; j++) t += '<li>' + esc(ps[j]) + '</li>'; t += '</ul>'; }
        t += '<p class="muted">' + (A.ack === null || A.ack === undefined ? 'No record of the student closing this panel.' : 'The student read this and started writing at ' + esc(C.mmss(A.ack)) + '. They can reopen it any time from “What’s recorded”.') + '</p>';
        if (CFG.accommodation && CFG.accommodation.on) t += '<p class="muted"><b>Accommodation on file</b>' + (CFG.accommodation.note ? ': ' + esc(CFG.accommodation.note) : '') + '</p>';
        $('told').innerHTML = t;
      }
      $('pastelog').addEventListener('click', function (e) { var t = e.target.getAttribute && e.target.getAttribute('data-t'); if (t !== null && t !== undefined && R) { stop(); showStep(stepAtT(+t, 0)); try { $('replay-card').scrollIntoView({ block: 'nearest' }); } catch (x) { /* ignore */ } } });

      // ---------------------------------------------------------------- loading a submission
      var KNOWN = { 1: true };
      function rawView(title, note, data) {
        $('raw-card').style.display = '';
        $('raw-title').textContent = title; $('raw-note').textContent = note;
        var txt; try { txt = JSON.stringify(data, null, 2); } catch (e) { txt = String(data); }
        $('raw').textContent = txt && txt.length > 200000 ? txt.slice(0, 200000) + '\n...' : txt;
      }
      function load(sub) {
        var a = (sub && sub.artifacts) || {};
        var ver = a.formatVersion === undefined ? 1 : a.formatVersion;
        $('who').innerHTML = '<b>' + esc(sub.userName || 'Student') + '</b>' + (sub.submittedAt ? ' &middot; submitted ' + esc(fmtDate(sub.submittedAt)) : '');
        if ((a.format !== undefined && a.format !== 'writing-studio') || !KNOWN[ver] || !a.fields || typeof a.fields !== 'object') {
          rawView('Submitted data', 'This submission was made with a version of the activity this page does not know (format ' + String(a.format) + ', version ' + String(ver) + '). Here is everything it contains.', a);
          $('essay-title').textContent = 'Writing Studio';
          return;
        }
        if (a.preservedOldState) rawView('Earlier work kept from before an update', 'The activity was updated while this student had work saved, and that work could not be opened in the new version (' + String(a.preservedOldState.reason || '') + '). It is shown here as it was saved.', a.preservedOldState.raw);
        loadV1(a);
      }
      function loadV1(a) {
        A = a;
        CFG = C.resolveConfig(a.config || {}, {});
        if (a.settings && a.settings.pasteMode) CFG.paste.mode = str(a.settings.pasteMode);
        var F = {}, i;
        for (i = 0; i < C.FIELD_IDS.length; i++) F[C.FIELD_IDS[i]] = str(a.fields[C.FIELD_IDS[i]]);
        var keys0 = Object.keys(a.fields);
        for (i = 0; i < keys0.length; i++) if (!own(F, keys0[i])) F[keys0[i]] = str(a.fields[keys0[i]]);
        A.fields = F;
        A.finalText = a.finalText !== undefined ? str(a.finalText) : C.finalText(F, CFG);
        A.finalWords = a.finalWords !== undefined ? num(a.finalWords) : C.words(A.finalText);
        A.flags = isArr(a.flags) ? a.flags.filter(function (f) { return f && typeof f === 'object'; }) : [];
        LOG = isArr(a.log) ? a.log.filter(function (e) { return e && typeof e === 'object'; }) : [];
        var keys = a.fields && typeof a.fields === 'object' ? Object.keys(a.fields) : [];
        for (i = 0; i < keys.length; i++) if (!own(F, keys[i])) F[keys[i]] = str(a.fields[keys[i]]);
        D = C.cloneDoc({ fields: F, prov: {}, notes: isArr(a.notes) ? a.notes.filter(function (n) { return n && typeof n === 'object'; }) : [], outline: isArr(a.outline) ? a.outline.filter(function (n) { return n && typeof n === 'object'; }) : [],
          cats: isArr(a.kinds) ? a.kinds.filter(function (n) { return n && typeof n === 'object'; }) : [], srcs: isArr(a.mySources) ? a.mySources.filter(function (n) { return n && typeof n === 'object'; }) : [], used: {}, view: 'board', sug: num(a.suggestUsed) });
        for (i = 0; i < keys.length; i++) D.prov[keys[i]] = '';
        $('essay-title').textContent = CFG.title;
        renderTiles(); renderChecks(); renderFlags(); renderOral(); renderLog(); renderSources();
        R = buildReplay(LOG, spansFor(A.flags));
        // The replay must end exactly on what was submitted.
        var same = true;
        for (i = 0; i < keys.length; i++) if (R.end.fields[keys[i]] !== F[keys[i]]) same = false;
        if (JSON.stringify(D.notes) !== JSON.stringify(C.cloneDoc(R.end).notes) || C.cloneDoc(R.end).outline.map(function (x) { return x.id + ':' + x.lv; }).join() !== D.outline.map(function (x) { return x.id + ':' + x.lv; }).join()) same = false;
        $('mismatch').className = 'banner warn' + (same || !LOG.length ? '' : ' show');
        $('scrub').max = Math.max(0, R.li.length - 1);
        if (R.li.length) { markers(); showStep(R.li.length - 1); }
        else { $('caption').textContent = 'No writing history was submitted.'; $('replay-view').innerHTML = provHtml(A.finalText, '', null); }
        renderTab();
      }

      Zest.onReady(function () {
        if (shown === 'live') return;
        shown = 'live';
        $('preview-banner').className = 'banner preview';
        if (!Zest.isReviewMode()) { $('stage-view').textContent = 'This page is for SpeedGrader.'; return; }
        var sub = Zest.getSubmission();
        if (!sub) { $('stage-view').textContent = 'No submission yet from this student.'; return; }
        load(sub);
      });
      setTimeout(function () {
        if (shown || Zest.isReady()) return;
        shown = 'preview';
        $('preview-banner').className = 'banner preview show';
        var mine = null;
        try { mine = JSON.parse(sessionStorage.getItem(PREVIEW_KEY) || 'null'); } catch (e) { mine = null; }
        if (mine && mine.artifacts) { $('pv-title').textContent = 'Your preview submission.'; $('pv-text').textContent = 'What a teacher sees in SpeedGrader.'; mine.userName = 'You (preview)'; load(mine); }
        else load(SAMPLE);
      }, 1200);

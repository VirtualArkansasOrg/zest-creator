// Shared helpers for the Writing Studio paths. Everything a student does goes
// through real key presses and clicks; only two things are simulated, because
// headless Chromium cannot do them for real: an outside paste/drop (a paste or
// drop event carrying clipboard data, as Chrome delivers it from another app)
// and leaving the page (visibilitychange + blur, as a tab switch delivers).
'use strict';

const TEXT = {
  // Sticky notes: [text, kind id, source ref]; the verify board uses the Argument kinds.
  notes: [
    ['High schools should start at 8:30 or later', 'claim'],
    ['Teens need more sleep', 'reason'],
    ['Teens need 8 to 10 hours of sleep', 'stat', 't0'],
    ['Body clocks shift later during puberty', 'fact', 'new'],
    ['Better attendance and grades', 'reason'],
    ['First period attendance went up in Seattle', 'stat', 'm1'],
    ['Buses and sports would be harder', 'other'],
    ['Change bus routes, move practice later', 'answer'],
  ],
  levels: [1, 1, 2, 2, 1, 2, 1, 2],
  thesis: 'High schools should start at 8:30 or later because teens need more sleep to learn and stay safe.',
  draft: [
    'Most students at my school are tired before first period even starts. The first bell rings at 7:30, so a lot of us wake up before six. High schools should start at 8:30 or later because teens need more sleep to learn and to stay safe.',
    'Teens need more sleep than most people think. According to Source A, teenagers need eight to ten hours of sleep each night, but their body clocks make it hard to fall asleep early. When school starts too early, students lose sleep every single day. Tired students have trouble paying attention and remembering what they learned.',
    'Some people say a later start would cause problems for buses, sports, and students with after school jobs. Those problems are real, but they can be solved. Districts can change bus routes, and practices can move a little later. Our health should matter more than a schedule.',
    'Starting later would help students do better in school and feel better too.',
  ],
  reviseAfter: 'what they learned.',
  reviseInsert: ' Source B says that when one district started later, more students came to first period on time.',
  reviseEnd: ' If we want students to learn, we have to let them wake up first. I hope our school board will vote for a later start next year.',
  reflect: [
    'The hardest part was the counterargument paragraph because I had to explain the other side fairly before saying why I disagree.',
    'I added evidence from Source B about attendance and I made my conclusion stronger with a call to action.',
  ],
};
const draftText = () => TEXT.draft.join('\n\n');
const words = (t) => String(t || '').split(/\s+/).filter(Boolean).length;

function rng(seed) {   // mulberry32: the same run every time
  let a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const NEAR = { a: 's', e: 'r', i: 'o', o: 'p', u: 'y', t: 'r', n: 'm', s: 'd', r: 't', h: 'j', l: 'k', d: 'f', c: 'v', m: 'n', g: 'h', p: 'o', w: 'e', y: 'u', b: 'v', f: 'g', k: 'l', v: 'b' };

// A human-like rhythm: uneven key gaps, small pauses between some words, a
// thinking pause now and then, longer pauses after sentences, and typos fixed
// with Backspace. o.think = n forces a 3.3 s pause every n words (re-reading).
async function humanType(h, text, o) {
  o = o || {};
  const r = rng(o.seed || 7);
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (NEAR[c] && r() < (o.typo === undefined ? 0.025 : o.typo)) {
      await h.keyboard.type(NEAR[c]);
      await h.sleep(90 + r() * 120);
      await h.sleep(250 + r() * 300);
      await h.press('Backspace');
      await h.sleep(80 + r() * 100);
    }
    if (c === '\n') await h.press('Enter'); else await h.keyboard.type(c);
    let d = 10 + r() * 50;
    if (c === ' ') {
      w++;
      if (r() < 0.15) d += 250 + r() * 400;
      if (r() < (o.mid === undefined ? 0.07 : o.mid)) d += 2100 + r() * 300;
      if (o.think && w % o.think === 0) d += 2200;
    }
    // a planning pause after each sentence (2 s or more), as composing writers do
    if ((/[.!?]/.test(c) && (text[i + 1] === ' ' || text[i + 1] === undefined)) || (c === '\n' && text[i + 1] !== '\n')) d += 2000 + r() * 400;
    await h.sleep(d);
  }
}
async function fastType(h, text) {
  const parts = text.split('\n');
  for (let i = 0; i < parts.length; i++) {
    if (i) await h.press('Enter');
    if (parts[i]) await h.type(parts[i], { delay: 6 });
  }
}
async function steadyType(h, text, o) {   // a transcriber: even gaps, no corrections, no real pauses
  const r = rng((o && o.seed) || 3);
  for (const c of text) { await h.keyboard.type(c); await h.sleep(95 + r() * 30); }
}

async function begin(h) {
  await h.waitFor('#recorded.show');
  await h.checkpoint('recorded');
  await h.click('#recorded-ok');
  await h.locator('#recorded.show').waitFor({ state: 'hidden' });
}
async function center(h, sel) { await h.eval((q) => { const e = document.querySelector(q); if (e) e.scrollIntoView({ block: 'center' }); }, sel); }
async function stage(h, id) {
  await h.click('#step-' + id);
  await h.waitFor('#stage-' + id + '.show');
}
async function field(h, id) {   // click into a box and put the caret at the end
  await center(h, '#f-' + id);   // never click inside the wrapper's bottom 48 px strip
  await h.click('#f-' + id);
  await h.press('Control+End');
}
async function setCaret(h, id, from, to) {
  await h.eval(([id, a, b]) => { const el = document.getElementById('f-' + id); el.focus(); el.setSelectionRange(a, b === undefined ? a : b); }, [id, from, to]);
}
// Outside paste and drop, as Chrome delivers them from another app.
async function paste(h, id, text, html) {
  return h.eval(([id, text, html]) => {
    const el = document.getElementById('f-' + id); el.focus();
    const dt = new DataTransfer(); dt.setData('text/plain', text); if (html) dt.setData('text/html', html);
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  }, [id, text, html || '']);
}
async function drop(h, id, text) {
  return h.eval(([id, text]) => {
    const el = document.getElementById('f-' + id); el.focus();
    const dt = new DataTransfer(); dt.setData('text/plain', text);
    const ev = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  }, [id, text]);
}
async function leavePage(h, ms) {
  await h.eval(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('blur'));
  });
  await h.sleep(ms);
  await h.eval(() => {
    delete document.visibilityState; delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });
}
async function submit(h) {
  await h.submit(async () => {
    await h.click('#submit');
    await h.checkpoint('confirm');
    await h.click('#submit');
  }, { retry: () => h.click('#submit') });
}

// ---- sticky notes, kinds, sources, the outline
const KINDS = ['hook', 'claim', 'reason', 'quote', 'stat', 'example', 'fact', 'insight', 'other', 'answer', 'wrap', 'question'];
async function addNotes(h, texts) {   // "+ Add a note", then Enter starts each next note
  await h.click('#btn-addnote');
  for (let i = 0; i < texts.length; i++) { if (i) await h.press('Enter'); await fastType(h, texts[i]); }
}
async function noteIds(h) { return h.eval(() => Array.prototype.map.call(document.querySelectorAll('#board .note'), n => n.getAttribute('data-id'))); }
async function popOpen(h) { return h.locator('#pop').isVisible(); }
// Choose a kind from the note's menu, by mouse or by keyboard (Enter, arrows, Enter).
async function setKind(h, id, kind, how) {
  const chip = `#note-${id} [data-act="kind"]`;
  if (how === 'keys') {
    await h.eval((sel) => document.querySelector(sel).focus(), chip);
    await h.press('Enter');
    await h.waitFor('#pop');
    const idx = KINDS.indexOf(kind);
    for (let i = 0; i < idx; i++) await h.press('ArrowDown');   // focus starts on the first kind
    await h.press('Enter');
  } else {
    await h.click(chip);
    await h.waitFor('#pop');
    await h.checkpoint('kind-menu');
    await h.click(`#pop .pi[data-v="${kind}"]`);
  }
}
async function setSource(h, id, ref, custom) {   // ref: t0/t1, m1..., or 'new' with custom = [title, where]
  if (!(await popOpen(h))) await h.click(`#note-${id} [data-act="src"]`);
  await h.waitFor('#pop');
  await h.checkpoint('source-menu');
  if (ref === 'new') {
    await h.click('#pop .pi[data-new]');
    await h.waitFor('#sources-panel input');
    await fastType(h, custom[0]);
    await h.press('Tab');
    await fastType(h, custom[1]);
  } else await h.click(`#pop .pi[data-v="${ref}"]`);
}
async function closePop(h) { if (await popOpen(h)) await h.press('Escape'); }
async function rows(h) { return h.eval(() => Array.prototype.map.call(document.querySelectorAll('#outline .orow'), r => { const t = r.querySelector('textarea'); return r.getAttribute('data-lv') + ':' + (t.value || t.placeholder); })); }
async function dragTo(h, page, fromSel, toSel, pos) {   // mouse drag of a handle onto another element (pos: 'before' | 'after')
  await h.sleep(400);   // let the structure check and word counts settle first
  await h.eval(([a, b]) => { document.querySelector(b).scrollIntoView({ block: 'nearest' }); document.querySelector(a).scrollIntoView({ block: 'nearest' }); }, [fromSel, toSel]);
  const a = await h.locator(fromSel).boundingBox(), b = await h.locator(toSel).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  const tx = pos === 'after' ? b.x + b.width * 0.8 : b.x + b.width * 0.2, ty = pos === 'after' ? b.y + b.height * 0.75 : b.y + b.height * 0.25;
  await page.mouse.move(tx, ty, { steps: 12 });
  await page.mouse.up();
}
async function touchDrag(h, page, fromSel, toSel, pos) {   // the same with a finger (CDP touch events -> pointer events)
  await h.sleep(400);
  await h.eval(([a, b]) => { document.querySelector(b).scrollIntoView({ block: 'nearest' }); document.querySelector(a).scrollIntoView({ block: 'nearest' }); }, [fromSel, toSel]);
  const a = await h.locator(fromSel).boundingBox(), b = await h.locator(toSel).boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const x0 = a.x + a.width / 2, y0 = a.y + a.height / 2, x1 = pos === 'after' ? b.x + b.width * 0.8 : b.x + b.width * 0.2, y1 = b.y + b.height * 0.5;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 10, y: y0 + (y1 - y0) * i / 10 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

module.exports = { center, KINDS, addNotes, noteIds, setKind, setSource, closePop, rows, dragTo, touchDrag, TEXT, draftText, words, rng, humanType, fastType, steadyType, begin, stage, field, setCaret, paste, drop, leavePage, submit };

#!/usr/bin/env node
// Verify a zest in a real browser before it is packaged.
//
//   node scripts/zest-verify.js content/my-quiz                    standard checks + verify/plan.json
//   node scripts/zest-verify.js content/my-quiz --only preview,paths
//   node scripts/zest-verify.js content/my-quiz --update-screenshots   keep this run's screenshots as
//                                                                    the reviewed baseline (verify/screenshots/)
//   node scripts/zest-verify.js content/my-quiz --json              print report.json
//   node scripts/zest-verify.js content/my-quiz --server            also run it through zest-server's
//                                                                    real routes (needs ZEST_SERVER_DIR, see /zest-verify)
//   node scripts/zest-verify.js content/my-quiz --capture-fixtures  save this version's saved states,
//                                                                    submission and editor config to
//                                                                    verify/fixtures/<version>/
//   node scripts/zest-verify.js content/my-quiz --capture-fixtures --from <git ref | .zest | folder>
//                                                                    the same for an earlier version
//   --port <n> (default: first free of 8790-8799)   --headed
//
// Output: <outDir>/verify/<slug>/ with report.md, report.json, CANVAS-CHECKLIST.md and the
// screenshots. Exit code 0 = everything passed (warnings allowed), 1 = a check failed,
// 2 = could not run (no Playwright, no browser, bad arguments).
//
// Playwright is the only dependency (npm install). The checks groups are:
//   build      zest-build's validation (errors stop the run)
//   preview    opened directly at each viewport: preview banner, no errors, no outside requests,
//              no alert/confirm/prompt, no sideways scrolling
//   live       in harness/embed.html: no banner, parameter sets load, late context
//   paths      every plan path in the harness at each viewport: real input, state saved and
//              restored (localStorage cleared), submission shape, size and expected score;
//              the second viewport's run fails the first submission to test the retry
//   faults     single-fault paths: only the expected checklist items fail
//   review     review.html in preview (sample) and with the path's real submission, plus a
//              crafted submission (markup in every string) that must not inject anything
//   fullscreen with and without the permission; the in-app button and the wrapper's
//   editor     editor.html in harness/editor.html, plus plan.editor.script
//   upgrade    every fixture in verify/fixtures/<version>/ (work saved and submitted with
//              earlier versions): the saved states load in this index.html and plan.upgrade.script
//              confirms the work is kept and can be finished; old submissions render in this
//              review.html; old editor configs still load and apply
//   server     only with --server
'use strict';
const fs = require('fs');
const path = require('path');
const { validate, loadConfig } = require('./zest-build');
const serve = require('./zest-serve');
const report = require('./verify/report');

const ROOT = path.resolve(__dirname, '..');
const GROUPS = ['build', 'preview', 'live', 'paths', 'faults', 'review', 'fullscreen', 'editor', 'upgrade', 'server'];
const DEFAULT_VIEWPORTS = [[1366, 768], [1024, 680]];
const PAYLOAD_LIMIT = 1000000;

// ---------------------------------------------------------------- arguments
const argv = process.argv.slice(2);
function flag(name) { return argv.includes(name); }
function opt(name) { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; }
const VALUE_FLAGS = ['--only', '--port', '--from', '--fixtures-out', '--out', '--source-label'];
const target = argv.find((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(argv[i - 1]));
if (!target) { console.error('usage: zest-verify.js <content-dir> [--only group,...] [--update-screenshots] [--json] [--server] [--port n] [--headed]'); process.exit(2); }
const DIR = path.resolve(target);
const SLUG = path.basename(DIR);
const ONLY = opt('--only') ? opt('--only').split(',').map(s => s.trim()) : null;
for (const g of ONLY || []) if (!GROUPS.includes(g)) { console.error(`unknown group "${g}" (${GROUPS.join(', ')})`); process.exit(2); }
const JSON_OUT = flag('--json');
const want = (g) => (g === 'server' ? flag('--server') && (!ONLY || ONLY.includes('server')) : !ONLY || ONLY.includes(g));
const config = loadConfig();
const OUT = opt('--out') || path.join(ROOT, config.outDir, 'verify', SLUG);
const CAPTURE = flag('--capture-fixtures');
const FIXTURES_OUT = opt('--fixtures-out') || path.join(DIR, 'verify', 'fixtures');
const captured = {};
const log = (...a) => { if (!JSON_OUT) console.log(...a); };

// ---------------------------------------------------------------- results
const R = {
  name: SLUG, dir: path.relative(ROOT, DIR) || '.', startedAt: new Date().toISOString(), checks: [], screenshots: [], timing: [],
  plan: false, viewports: DEFAULT_VIEWPORTS, spec: {}, browser: '?', bridge: '?', pathsRun: [], chromeKeys: [], usesState: false,
};
function check(group, name, ok, detail) {
  const status = ok === 'skip' ? 'skip' : ok === 'warn' ? 'warn' : ok ? 'pass' : 'fail';
  R.checks.push({ group, name, status, detail: detail === undefined ? '' : String(detail) });
  log(`  ${status === 'pass' ? 'ok  ' : status.toUpperCase().padEnd(4)} ${group}: ${name}${detail && status !== 'pass' ? `\n         ${String(detail).slice(0, 400)}` : ''}`);
  return status === 'pass';
}
async function timed(group, fn) {
  const t = Date.now();
  log(`\n[${group}]`);
  try { await fn(); }
  catch (e) { check(group, 'ran to the end', false, (e && e.stack || String(e)).split('\n').slice(0, 4).join(' | ')); }
  R.timing.push({ group, ms: Date.now() - t });
}

// ---------------------------------------------------------------- playwright
function loadPlaywright() {
  const tries = [path.join(ROOT, 'node_modules', 'playwright'), 'playwright'];
  for (const t of tries) { try { return require(t); } catch { /* next */ } }
  return null;
}
async function launch(pw) {
  const options = { headless: !flag('--headed') };
  try { return await pw.chromium.launch(options); }
  catch (first) {
    // The browser Playwright expects may not be installed; use a Chromium under
    // PLAYWRIGHT_BROWSERS_PATH (or /opt/pw-browsers) instead of downloading one.
    const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, '/opt/pw-browsers'].filter(Boolean);
    for (const r of roots) {
      if (!fs.existsSync(r)) continue;
      const dirs = fs.readdirSync(r).filter(d => /^chromium-\d+$/.test(d)).sort().reverse();
      for (const d of dirs) {
        for (const exe of ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-win/chrome.exe']) {
          const p = path.join(r, d, exe);
          if (fs.existsSync(p)) { try { return await pw.chromium.launch({ ...options, executablePath: p }); } catch { /* next */ } }
        }
      }
    }
    throw first;
  }
}

// ---------------------------------------------------------------- page helpers
let BASE = '';
const EXTRA_ORIGINS = [];   // the real server in --server
let browser = null;
const MAIN_RE = () => new RegExp(`/content/${SLUG.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`);

// Every page gets: dialog recording (alert/confirm/prompt are blocked in Canvas),
// console and page errors, and outside requests (aborted and recorded).
async function newPage(viewport) {
  const ctx = await browser.newContext({ viewport: { width: viewport[0], height: viewport[1] }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.errors = []; page.external = []; page.dialogs = [];
  await ctx.addInitScript(() => {
    ['alert', 'confirm', 'prompt'].forEach((fn) => {
      const orig = window[fn];
      window[fn] = function (msg) {
        try { (window.top.__zvDialogs = window.top.__zvDialogs || []).push(fn + '(' + String(msg).slice(0, 80) + ')'); } catch (e) { /* cross-origin */ }
        return orig ? orig.apply(window, arguments) : undefined;
      };
    });
  });
  page.on('dialog', d => { page.dialogs.push(`${d.type()}(${d.message().slice(0, 80)})`); d.dismiss().catch(() => {}); });
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // A crafted payload's broken <img src=x> is the injection test's own doing.
    if (page.allowBrokenImages && /Failed to load resource/.test(t)) return;
    page.errors.push(t.slice(0, 300));
  });
  page.on('pageerror', e => page.errors.push('pageerror: ' + String(e.message).slice(0, 300)));
  await ctx.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith(BASE) || EXTRA_ORIGINS.some(o => u.startsWith(o)) || /^(data|blob|about):/.test(u)) return route.continue();
    page.external.push(u);
    return route.abort();
  });
  page.setDefaultTimeout(10000);
  return page;
}
async function closePage(page) { try { await page.context().close(); } catch { /* gone */ } }
function contentFrame(page, file) {
  const re = MAIN_RE();
  return page.frames().find(f => f !== page.mainFrame() && re.test(f.url()) && (!file || f.url().split('?')[0].endsWith('/' + file))) || null;
}
async function waitForFrame(page, file, timeout = 10000) {
  const t = Date.now();
  for (;;) {
    const f = contentFrame(page, file);
    if (f) return f;
    if (Date.now() - t > timeout) throw new Error(`content frame ${file || ''} did not load`);
    await page.waitForTimeout(100);
  }
}
async function rec(page) { return page.evaluate(() => window.__zest || null); }
async function dialogsOf(page) {
  const fromInit = await page.evaluate(() => window.__zvDialogs || []).catch(() => []);
  return page.dialogs.concat(fromInit);
}
async function overflowX(frame) {
  return frame.evaluate(() => {
    const d = document.documentElement;
    return d.scrollWidth > d.clientWidth + 1 ? `${d.scrollWidth}px content in ${d.clientWidth}px` : '';
  }).catch(() => '');
}
async function visible(frame, sel) {
  if (!sel) return false;
  try { return await frame.locator(sel).first().isVisible(); } catch { return false; }
}
async function settle(page, frame, plan, ms) {
  if (plan.ready) await frame.locator(plan.ready).first().waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(ms === undefined ? 600 : ms);
}

// ---------------------------------------------------------------- screenshots
const baselineDir = path.join(DIR, 'verify', 'screenshots');
async function shot(target, name, what) {
  const file = path.join(OUT, name.replace(/[^\w.-]+/g, '-') + '.png');
  try { await target.screenshot({ path: file }); }
  catch (e) { check('screenshots', name, 'warn', 'could not take: ' + e.message); return; }
  const entry = { file: path.basename(file), what };
  const base = path.join(baselineDir, path.basename(file));
  if (fs.existsSync(base)) entry.changed = report.comparePng(file, base);
  R.screenshots.push(entry);
}

// ---------------------------------------------------------------- the h helpers for path scripts
function harnessUrl(page, q) {
  const s = new URLSearchParams({ zest: SLUG, fresh: '1', ...q });
  return `${BASE}/harness/${page}?${s}`;
}
function makeHelpers(page, ctx) {
  const plan = ctx.plan;
  const h = {
    page, mode: ctx.mode, viewport: ctx.viewport, options: ctx.options || {}, params: ctx.params || null, pathName: ctx.pathName,
    keyboard: page.keyboard, mouse: page.mouse,
    frame: () => ctx.findFrame ? (ctx.findFrame() || page.mainFrame()) : ctx.mode === 'preview' ? page.mainFrame() : (contentFrame(page, ctx.file) || page.mainFrame()),
    locator: (sel) => h.frame().locator(sel),
    async type(text, o) { await page.keyboard.type(String(text), { delay: (o && o.delay) || 15 }); },
    async press(key, o) { await page.keyboard.press(key, o); },
    async click(sel, o) { await h.frame().locator(sel).first().click(o); },
    async dblclick(sel, o) { await h.frame().locator(sel).first().dblclick(o); },
    async fill(sel, value) { await h.frame().locator(sel).first().fill(String(value)); },
    async select(sel, value) { await h.frame().locator(sel).first().selectOption(value); },
    async waitFor(sel, o) { await h.frame().locator(sel).first().waitFor({ state: 'visible', ...(o || {}) }); },
    async text(sel) { return (await h.frame().locator(sel).first().textContent()) || ''; },
    async value(sel) { return h.frame().locator(sel).first().inputValue(); },
    async eval(fn, arg) { return h.frame().evaluate(fn, arg); },
    async sleep(ms) { await page.waitForTimeout(ms); },
    log(msg) { log(`         ${ctx.pathName}: ${msg}`); },
    expect(ok, name, detail) { return check(ctx.group, `${ctx.label}: ${name}`, !!ok, detail); },
    /** Wait until the work is on the (harness) server: forces a bridge sync and waits for it. */
    async waitForSaved(timeout = 8000) {
      if (ctx.server) return ctx.server.waitForSaved(h);
      if (ctx.mode !== 'live') return false;
      // Let the zest's own debounced save happen first: wait until the bridge's
      // local copy has not changed for quietMs.
      const quietMs = (plan.restore && plan.restore.quietMs) || 1500;
      const stamp = () => h.frame().evaluate(() => { try { return Object.keys(localStorage).filter(k => k.indexOf('zest-state-') === 0).map(k => (JSON.parse(localStorage.getItem(k)) || {}).timestamp).join(','); } catch (e) { return ''; } }).catch(() => '');
      let last = await stamp(), since = Date.now();
      const tq = Date.now();
      while (Date.now() - since < quietMs && Date.now() - tq < timeout) {
        await page.waitForTimeout(200);
        const now = await stamp();
        if (now !== last) { last = now; since = Date.now(); }
      }
      const before = (await rec(page)).saves;
      await h.frame().evaluate(() => { try { return window.Zest && Zest.syncNow ? Zest.syncNow() : null; } catch (e) { return null; } }).catch(() => {});
      const t = Date.now();
      while (Date.now() - t < timeout) {
        const r = await rec(page);
        if (r.saves > before || (r.saves > 0 && await h.frame().evaluate(() => window.Zest && Zest.getSyncStatus && Zest.getSyncStatus() === 'synced').catch(() => false))) return true;
        await page.waitForTimeout(150);
      }
      return false;
    },
    async screenshot(name, what) { await shot(page, name, what || `${ctx.label}: ${name}`); },
    async checkpoint(label) {
      if (CAPTURE && ctx.capture && !captured.mid && label !== 'start' && (!plan.fixtures || !plan.fixtures.midAt || plan.fixtures.midAt === label) && R.usesState) {
        await h.waitForSaved();
        captured.mid = await serverState(page);
      }
      for (const s of plan.screenshots || []) if (s.path === ctx.pathName && s.at === label && !ctx.shotTaken[s.name] && (ctx.primary || s.viewport)) {
        ctx.shotTaken[s.name] = true;
        await shot(page, s.name, s.what || `${ctx.pathName} at "${label}" (${ctx.viewport.join('x')})`);
      }
    },
    /** The newest submission the harness received, or null. */
    async getSubmission() { const r = await rec(page); const s = r && r.submissions; return s && s.length ? s[s.length - 1] : null; },
    /**
     * Submit through the zest's own controls. fn clicks/presses what a student would;
     * o.retry does it again after a failed submission (default: fn again).
     * Before submitting, the first live run checks that the work survives a reload.
     */
    async submit(fn, o) {
      o = o || {};
      await h.checkpoint('before-submit');
      if (ctx.server) { await fn(); ctx.submission = await ctx.server.waitForSubmission(); await h.checkpoint('submitted'); return ctx.submission; }
      if (ctx.mode !== 'live') { await fn(); ctx.submitted = true; await h.checkpoint('submitted'); return null; }
      if (ctx.restoreCheck) await restoreCheck(page, h, ctx);
      const before = (await rec(page)).submissions.length;
      await fn();
      const first = await waitForSubmission(page, before);
      if (!first) { h.expect(false, 'a submission reached the wrapper', 'nothing was sent within 10 s of the submit action'); return null; }
      if (first.outcome === 'error') {
        h.expect(true, 'the first submission failed (the harness was told to fail it)');
        await page.waitForTimeout(800);
        const errs = page.errors.length;
        try { await (o.retry || fn)(); } catch (e) { h.expect(false, 'the student can retry after a failed submission', 'the retry action failed: ' + String(e.message).split('\n')[0]); return null; }
        const again = await waitForSubmission(page, before + 1);
        h.expect(again && again.outcome !== 'error', 'the student can retry after a failed submission', again ? '' : 'no second submission was sent');
        h.expect(page.errors.length === errs, 'no errors after the failed submission', page.errors.slice(errs).join(' | '));
        ctx.submission = again;
      } else ctx.submission = first;
      await page.waitForTimeout(500);
      await h.checkpoint('submitted');
      return ctx.submission;
    },
  };
  return h;
}
async function waitForSubmission(page, count, timeout = 10000) {
  const t = Date.now();
  while (Date.now() - t < timeout) {
    const r = await rec(page);
    if (r && r.submissions.length > count) { await page.waitForTimeout(200); return r.submissions[count]; }
    await page.waitForTimeout(150);
  }
  return null;
}

// Form fields (and plan.restore.probe texts) before and after reloading the content
// with localStorage cleared, so the restore must come from the server copy.
async function snapshotFields(frame, probe, ignore) {
  return frame.evaluate(([probe, ignore]) => {
    const out = {};
    const els = document.querySelectorAll('input, textarea, select');
    for (let i = 0; i < els.length; i++) {
      const e = els[i];
      if ((ignore || []).some(sel => e.matches(sel))) continue;
      if (e.type === 'hidden' || e.type === 'file' || e.type === 'button' || e.type === 'submit') continue;
      const key = (e.id || e.name || e.tagName) + '#' + i;
      out[key] = e.type === 'checkbox' || e.type === 'radio' ? (e.checked ? 'checked' : '') : e.value;
    }
    (probe || []).forEach((sel) => { const el = document.querySelector(sel); out['probe ' + sel] = el ? (el.value !== undefined && el.tagName !== 'DIV' ? el.value : el.textContent.trim()) : '(missing)'; });
    return out;
  }, [probe, ignore]);
}
async function restoreCheck(page, h, ctx) {
  ctx.restoreCheck = false;
  const plan = ctx.plan;
  const saved = await h.waitForSaved();
  if (CAPTURE && ctx.capture) { captured.complete = await serverState(page); return; }   // capturing: keep the run as the old version had it
  const r = await rec(page);
  check('paths', `${ctx.label}: work is saved to the server (Zest.saveState)`, saved && r.saves > 0, `saves: ${r.saves}`);
  if (!r.saves) return;
  check('paths', `${ctx.label}: saved state size`, r.stateBytes < (plan.limits && plan.limits.stateBytes || PAYLOAD_LIMIT), `${r.stateBytes} bytes`);
  const probe = (plan.restore && plan.restore.probe) || [];
  const ignore = (plan.restore && plan.restore.ignore) || [];
  const before = await snapshotFields(h.frame(), probe, ignore);
  const loadsBefore = r.loads;
  // The harness's "server" lives in the same origin's localStorage, so clear
  // everything except it (the bridge's zest-state-* copy and the zest's own keys).
  await h.frame().evaluate(() => { try { Object.keys(localStorage).forEach((k) => { if (k.indexOf('zest-harness:') !== 0) localStorage.removeItem(k); }); } catch (e) { /* ignore */ } });
  await page.evaluate(() => { const f = document.getElementById('content-frame'); f.src = f.src.split('#')[0]; });
  await page.waitForTimeout(300);
  const frame = await waitForFrame(page, ctx.file);
  await frame.waitForLoadState('load').catch(() => {});
  await settle(page, frame, plan, (plan.restore && plan.restore.wait) || 1500);
  const after = await snapshotFields(h.frame(), probe, ignore);
  const r2 = await rec(page);
  check('paths', `${ctx.label}: content asked for its saved work after a reload (Zest.loadState)`, r2.loads > loadsBefore, `loads ${loadsBefore} -> ${r2.loads}`);
  const diffs = Object.keys(before).filter(k => before[k] !== after[k]);
  check('paths', `${ctx.label}: work restored after a reload with localStorage cleared`, diffs.length === 0,
    diffs.slice(0, 4).map(k => `${k}: ${JSON.stringify(String(before[k]).slice(0, 60))} -> ${JSON.stringify(String(after[k]).slice(0, 60))}`).join('; '));
  if (plan.restore && plan.restore.after) await runScript(plan.restore.after, page, h);
}

function resolveScript(rel) {
  const p = path.resolve(DIR, 'verify', rel);
  if (!fs.existsSync(p)) throw new Error(`verify/${rel} not found`);
  delete require.cache[require.resolve(p)];
  const fn = require(p);
  if (typeof fn !== 'function') throw new Error(`verify/${rel} must export async function (page, h)`);
  return fn;
}
async function runScript(rel, page, h) { return resolveScript(rel)(page, h); }

// ---------------------------------------------------------------- checklist and expectations
function getPath(obj, p) { return String(p || '').split('.').filter(Boolean).reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj); }
function checklistOf(sub, plan) {
  const list = getPath(sub, plan.checklist || 'artifacts.checks');
  if (!Array.isArray(list)) return null;
  return list.map(c => ({ id: String(c.id || c.key || c.label || c.name || ''), pass: !(c.pass === false || c.ok === false || c.passed === false) }));
}
function checkExpect(group, label, sub, expect, plan) {
  if (!expect) return;
  if (!sub) { check(group, `${label}: expected result`, false, 'no submission'); return; }
  const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6;
  if (expect.score !== undefined) {
    const e = expect.score;
    const ok = typeof e === 'object' && e !== null ? sub.score >= (e.min === undefined ? -Infinity : e.min) && sub.score <= (e.max === undefined ? Infinity : e.max) : near(sub.score, e);
    check(group, `${label}: score ${JSON.stringify(e)}`, ok, `got ${sub.score}`);
  }
  if (expect.maxScore !== undefined) check(group, `${label}: maxScore ${expect.maxScore}`, near(sub.maxScore, expect.maxScore), `got ${sub.maxScore}`);
  if (expect.checklistFailing !== undefined) {
    const list = checklistOf(sub, plan);
    if (!list) { check(group, `${label}: checklist`, false, `no array at ${plan.checklist || 'artifacts.checks'} in the submission`); return; }
    const failing = list.filter(c => !c.pass).map(c => c.id).sort();
    const want = expect.checklistFailing.slice().sort();
    check(group, `${label}: failing checks are exactly ${JSON.stringify(want)}`, JSON.stringify(failing) === JSON.stringify(want), `failing: ${JSON.stringify(failing)}`);
  }
  if (expect.artifacts) {
    for (const [k, v] of Object.entries(expect.artifacts)) {
      const got = getPath(sub.artifacts, k);
      check(group, `${label}: artifacts.${k} = ${JSON.stringify(v)}`, JSON.stringify(got) === JSON.stringify(v), `got ${JSON.stringify(got)}`.slice(0, 200));
    }
  }
}
function checkPayload(group, label, sub, spec, plan) {
  if (!sub) return;
  const limit = (plan.limits && plan.limits.payloadBytes) || PAYLOAD_LIMIT;
  if (spec.grading === 'auto') check(group, `${label}: auto-graded payload has a numeric score within 0..maxScore`, typeof sub.score === 'number' && isFinite(sub.score) && sub.score >= 0 && typeof sub.maxScore === 'number' && sub.maxScore > 0 && sub.score <= sub.maxScore + 1e-9, `score ${sub.score}, maxScore ${sub.maxScore}`);
  if (spec.grading === 'teacher') check(group, `${label}: teacher-graded payload has no score`, sub.score === null || sub.score === undefined, `score ${sub.score}`);
  check(group, `${label}: payload carries artifacts`, sub.artifacts && typeof sub.artifacts === 'object' && Object.keys(sub.artifacts).length > 0, JSON.stringify(sub.artifacts).slice(0, 120));
  check(group, `${label}: payload size under ${limit} bytes`, sub.bytes < limit, `${sub.bytes} bytes`);
}
function standardPageChecks(group, label, page, frame, extra) {
  return (async () => {
    check(group, `${label}: no console errors`, page.errors.length === 0, page.errors.slice(0, 5).join(' | '));
    check(group, `${label}: no requests outside the package`, page.external.length === 0, page.external.slice(0, 5).join(' '));
    const d = await dialogsOf(page);
    check(group, `${label}: no alert/confirm/prompt`, d.length === 0, d.join(' '));
    if (frame && !(extra && extra.noOverflow)) { const o = await overflowX(frame); check(group, `${label}: no sideways scrolling`, !o, o); }
  })();
}

// ---------------------------------------------------------------- groups
async function runPreview(plan) {
  const banner = plan.preview && plan.preview.banner;
  for (const vp of R.viewports) {
    const page = await newPage(vp), label = `preview ${vp.join('x')}`;
    await page.goto(`${BASE}/content/${SLUG}/${R.spec.mainFile || 'index.html'}`);
    await page.waitForTimeout(1800);
    if (banner) check('preview', `${label}: preview banner shown (no context after 1.2 s)`, await visible(page.mainFrame(), banner), banner);
    else check('preview', `${label}: preview mode`, 'warn', 'plan.preview.banner is not set: opened outside Canvas the zest cannot be tried or screenshot without a server (see content-patterns: preview mode)');
    await standardPageChecks('preview', label, page, page.mainFrame());
    await shot(page, `preview-${vp.join('x')}`, `opened directly (preview) at ${vp.join('x')}`);
    await closePage(page);
  }
}

async function runLive(plan) {
  const vp = R.viewports[0];
  const banner = plan.preview && plan.preview.banner;
  const sets = plan.parameterSets && plan.parameterSets.length ? plan.parameterSets : [{ name: 'defaults', params: null }];
  for (const set of sets) {
    const page = await newPage(vp), label = `live, parameters "${set.name}"`;
    const q = {}; if (set.params) q.params = JSON.stringify(set.params);
    await page.goto(harnessUrl('embed.html', q));
    const frame = await waitForFrame(page);
    await settle(page, frame, plan, 1600);
    const r = await rec(page);
    check('live', `${label}: wrapper sent the context`, r.contexts === 1, `contexts: ${r.contexts}`);
    if (banner) check('live', `${label}: no preview banner`, !(await visible(frame, banner)));
    if (plan.ready) check('live', `${label}: started (${plan.ready} visible)`, await visible(frame, plan.ready));
    if (set.expectText) for (const t of [].concat(set.expectText)) check('live', `${label}: shows "${t}"`, (await frame.evaluate(() => document.body.innerText)).includes(t));
    if (set.script) await runScript(set.script, page, makeHelpers(page, { plan, mode: 'live', viewport: vp, params: set.params, pathName: set.name, label, group: 'live', shotTaken: {} }));
    await standardPageChecks('live', label, page, frame);
    await shot(page, `live-${set.name}`, `in the embed harness with parameters "${set.name}" (${vp.join('x')})`);
    await closePage(page);
  }
  // Late context: preview first, then live without a reload.
  const page = await newPage(vp);
  await page.goto(harnessUrl('embed.html', { delay: '2500' }));
  const frame = await waitForFrame(page);
  await page.waitForTimeout(1900);
  if (banner) check('live', 'late context: preview banner while waiting', await visible(frame, banner));
  await page.waitForTimeout(2200);
  const f2 = contentFrame(page) || frame;
  if (banner) check('live', 'late context (2.5 s): switches to live, banner gone', !(await visible(f2, banner)));
  else check('live', 'late context (2.5 s): context received', (await rec(page)).contexts === 1);
  if (plan.ready) check('live', `late context: started (${plan.ready} visible)`, await visible(f2, plan.ready));
  await standardPageChecks('live', 'late context', page, f2);
  await closePage(page);
}

async function runPaths(plan, kind) {
  const list = kind === 'faults' ? (plan.singleFaults || []) : (plan.paths || []);
  if (!list.length) { check(kind, kind === 'faults' ? 'single-fault paths' : 'plan paths', 'skip', kind === 'faults' ? 'plan.singleFaults is empty' : 'no paths in verify/plan.json: nothing completes the task'); return; }
  let first = true;
  for (const p of list) {
    const mode = p.mode || 'live';
    const vps = kind === 'faults' || CAPTURE ? [R.viewports[0]] : (p.viewports === 'first' ? [R.viewports[0]] : R.viewports);
    if (kind === 'paths') R.pathsRun.push(p.name);
    for (let i = 0; i < vps.length; i++) {
      const vp = vps[i];
      const failFirst = kind === 'paths' && i === 1 && mode === 'live' && R.spec.grading && R.spec.grading !== 'none' && p.retry !== false;
      const label = `${p.name} ${vp.join('x')}${failFirst ? ' (first submit fails)' : ''}`;
      const page = await newPage(vp);
      const ctx = { plan, mode, viewport: vp, options: p.options, params: p.params || null, pathName: p.name, label, group: kind, shotTaken: R.shotTaken, primary: i === 0,
        capture: kind === 'paths' && first && i === 0 && mode === 'live',
        restoreCheck: kind === 'paths' && first && mode === 'live' && R.usesState && !(plan.restore && plan.restore.skip) };
      const q = { submit: failFirst ? 'fail-once' : 'ok' }; if (p.params) q.params = JSON.stringify(p.params);
      if (mode === 'live') await page.goto(harnessUrl('embed.html', q));
      else await page.goto(`${BASE}/content/${SLUG}/${R.spec.mainFile || 'index.html'}`);
      const frame = mode === 'live' ? await waitForFrame(page) : page.mainFrame();
      await settle(page, frame, plan, mode === 'live' ? 1500 : 1800);
      const h = makeHelpers(page, ctx);
      await h.checkpoint('start');
      const t = Date.now();
      try { await runScript(p.script, page, h); }
      catch (e) { check(kind, `${label}: path script ran to the end`, false, String(e.message).split('\n').slice(0, 6).join(' | ')); }
      await h.checkpoint('end');
      log(`         ${label}: ${((Date.now() - t) / 1000).toFixed(1)} s`);
      if (mode === 'live') {
        const sub = ctx.submission || (p.expect ? await h.getSubmission() : null);
        if (R.spec.grading && R.spec.grading !== 'none') {
          if (!sub) check(kind, `${label}: submitted`, false, 'the path did not submit (call h.submit(...))');
          checkPayload(kind, label, sub, R.spec, plan);
        }
        checkExpect(kind, label, sub, p.expect, plan);
        if (sub && kind === 'paths' && !R.liveSubmission) R.liveSubmission = sub;
        if (CAPTURE && ctx.capture && sub) captured.submission = { score: sub.score, maxScore: sub.maxScore, artifacts: sub.artifacts, comment: sub.comment };
      }
      await standardPageChecks(kind, label, page, h.frame());
      await closePage(page);
      first = false;
    }
  }
}

// Does the page show something the student submitted? A string from the
// artifacts, or failing that a number (not 0 or 1) from them.
function showsWork(text, artifacts) {
  const strings = [], nums = [];
  (function walk(v) {
    if (typeof v === 'string') { if (v.trim().length >= 4 && v.length < 300 && !/^\d{4}-\d\d-\d\dT/.test(v)) strings.push(v.trim()); }
    else if (typeof v === 'number') { if (v !== 0 && v !== 1 && isFinite(v)) nums.push(String(v)); }
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  })(artifacts);
  const hit = strings.find(x => text.includes(x.slice(0, 60))) || nums.find(n => new RegExp('(^|[^\\d.])' + n.replace('.', '\\.') + '($|[^\\d])').test(text));
  if (!strings.length && !nums.length) return { ok: 'skip', detail: 'nothing in the artifacts to look for' };
  return { ok: !!hit, detail: hit ? JSON.stringify(hit.slice(0, 60)) : `none of ${strings.length} strings and ${nums.length} numbers from the artifacts appear on the page` };
}

// Every string in the artifacts (and the name and comment) replaced by markup.
const PAYLOADS = [
  '"><img src=x data-zvpwn=1 onerror="window.__zvPwned=1">',
  '<svg data-zvpwn=1 onload="window.__zvPwned=1"></svg>',
  "javascript:window.__zvPwned=1",
  "</script><script>window.__zvPwned=1</script>",
  "'><iframe data-zvpwn=1 src=\"javascript:parent.__zvPwned=1\"></iframe>",
];
function poison(v, n) {
  if (typeof v === 'string') return PAYLOADS[n.i++ % PAYLOADS.length] + v.slice(0, 20);
  if (Array.isArray(v)) return v.map(x => poison(x, n));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = poison(v[k], n); return o; }
  return v;
}
async function openReview(plan, sub, vp, q) {
  const page = await newPage(vp);
  if (sub !== undefined) await page.addInitScript((s) => { if (window === window.top) window.__zestSubmission = s; }, sub);
  await page.goto(harnessUrl('review.html', { fresh: '0', ...(q || {}) }));
  const frame = await waitForFrame(page, null, 10000);
  if (plan.review && plan.review.ready) await frame.locator(plan.review.ready).first().waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  await page.waitForTimeout((plan.review && plan.review.wait) || 1500);
  return { page, frame };
}
async function runReview(plan) {
  const reviewFile = R.manifest.reviewFile;
  if (!reviewFile) { check('review', 'review page', R.spec.grading && R.spec.grading !== 'none' ? false : 'skip', 'no review.html'); return; }
  const vp = R.viewports[0];
  const rv = plan.review || {};
  // 1. Preview: the built-in sample.
  {
    const page = await newPage(vp);
    await page.goto(`${BASE}/content/${SLUG}/${reviewFile}`);
    await page.waitForTimeout(2000);
    const banner = rv.banner || (plan.preview && plan.preview.banner);
    if (banner) check('review', 'preview: sample shown with the preview banner', await visible(page.mainFrame(), banner), banner);
    else check('review', 'preview: sample submission', 'warn', 'plan.review.banner is not set: opened outside SpeedGrader the review page cannot show a sample (see content-patterns: preview mode)');
    if (rv.sampleText) for (const t of [].concat(rv.sampleText)) check('review', `preview: sample shows "${t}"`, (await page.evaluate(() => document.body.innerText)).includes(t));
    await standardPageChecks('review', 'preview', page, page.mainFrame());
    await shot(page, 'review-preview', `review page opened directly (sample) at ${vp.join('x')}`);
    await closePage(page);
  }
  // 2. The submission the first path made.
  const sub = R.liveSubmission;
  if (!sub) { check('review', 'with a real submission', 'skip', 'no path produced a submission (run the paths group too)'); return; }
  const realSub = { score: sub.score, maxScore: sub.maxScore, artifacts: sub.artifacts, comment: sub.comment, submittedAt: new Date().toISOString(), userId: 'harness-user-42', userName: 'Jordan Learner' };
  {
    const { page, frame } = await openReview(plan, realSub, vp);
    const text = await frame.evaluate(() => document.body.innerText).catch(() => '');
    if (rv.expectText) for (const t of [].concat(rv.expectText)) check('review', `live: shows "${t}"`, text.includes(t));
    else {
      const w = showsWork(text, sub.artifacts);
      check('review', 'live: shows the student\'s real work (a value from the artifacts)', w.ok, w.detail + (w.ok ? '' : '; set plan.review.expectText'));
    }
    if (rv.banner || (plan.preview && plan.preview.banner)) check('review', 'live: no preview banner', !(await visible(frame, rv.banner || plan.preview.banner)));
    if (rv.script) await runScript(rv.script, page, makeHelpers(page, { plan, mode: 'live', file: reviewFile, viewport: vp, pathName: 'review', label: 'review', group: 'review', shotTaken: {}, submission: realSub, options: { submission: realSub } }));
    await standardPageChecks('review', 'live', page, frame, { noOverflow: true });
    await shot(page, 'review-live', `review harness with the "${R.pathsRun[0]}" submission`);
    await closePage(page);
  }
  // 3. Crafted submission.
  {
    const n = { i: 0 };
    const evil = { ...realSub, artifacts: poison(realSub.artifacts, n), comment: PAYLOADS[0], userName: PAYLOADS[1] + 'Student' };
    const { page, frame } = await openReview(plan, evil, vp);
    page.allowBrokenImages = true;
    if (rv.script && rv.scriptOnCrafted !== false) {
      try { await runScript(rv.script, page, makeHelpers(page, { plan, mode: 'live', file: reviewFile, viewport: vp, pathName: 'review-crafted', label: 'crafted', group: 'review-crafted', shotTaken: {}, options: { crafted: true } })); }
      catch { /* a crafted submission may well break the script; only injection matters here */ }
    }
    await page.waitForTimeout(500);
    const res = await frame.evaluate(() => ({
      pwned: !!window.__zvPwned || !!(window.parent && window.parent.__zvPwned),
      marked: document.querySelectorAll('[data-zvpwn]').length,
      jsLinks: Array.prototype.filter.call(document.querySelectorAll('a[href],iframe[src],form[action]'), e => /^\s*javascript:/i.test(e.getAttribute('href') || e.getAttribute('src') || e.getAttribute('action') || '')).length,
    })).catch(e => ({ pwned: false, marked: 0, jsLinks: 0, error: e.message }));
    const d = await dialogsOf(page);
    check('review', `crafted submission (${n.i} strings replaced with markup): nothing injected`, !res.pwned && res.marked === 0 && res.jsLinks === 0 && d.length === 0,
      `script ran: ${res.pwned}, injected elements: ${res.marked}, javascript: links: ${res.jsLinks}, dialogs: ${d.length}${res.error ? ', ' + res.error : ''}`);
    const errs = page.errors.filter(e => !/Failed to load resource/.test(e));
    check('review', 'crafted submission: page keeps working (no page errors)', errs.length === 0 ? true : 'warn', errs.slice(0, 3).join(' | '));
    await closePage(page);
  }
}

async function runFullscreen(plan) {
  const perms = Array.isArray(R.spec.permissions) ? R.spec.permissions : [];
  const fsp = plan.fullscreen || {};
  if (!perms.includes('fullscreen')) {
    check('fullscreen', 'fullscreen permission', 'skip', 'zest.json does not ask for "fullscreen"');
    if (fsp.button) check('fullscreen', 'in-app button without the permission', false, `plan.fullscreen.button is set but zest.json has no "permissions": ["fullscreen"]`);
    return;
  }
  const vp = R.viewports[0];
  const isFs = (f) => f.evaluate(() => !!(document.fullscreenElement || document.webkitFullscreenElement)).catch(() => false);
  const fillOk = async (frame) => {
    const size = await frame.evaluate((sel) => { const e = sel ? document.querySelector(sel) : document.documentElement; const r = e ? e.getBoundingClientRect() : { height: 0, width: 0 }; return { w: window.innerWidth, h: window.innerHeight, eh: Math.round(r.height), ew: Math.round(r.width) }; }, fsp.fill || null);
    return { ok: size.w === vp[0] && size.h === vp[1] && (!fsp.fill || size.eh >= vp[1] * 0.9), size };
  };
  // Allowed
  {
    const page = await newPage(vp);
    await page.goto(harnessUrl('embed.html', { fs: '1', h: String(vp[1] - 90) }));
    let frame = await waitForFrame(page);
    await settle(page, frame, plan, 1500);
    // embed.js lays a 48 px hover strip (#fs-trigger) over the bottom of the
    // content when the permission is on; it takes every click there.
    const covered = await frame.evaluate(() => {
      const out = [], H = window.innerHeight;
      const els = document.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [onclick]');
      for (let i = 0; i < els.length; i++) {
        const r = els[i].getBoundingClientRect(), st = getComputedStyle(els[i]);
        if (!r.width || !r.height || st.visibility === 'hidden' || st.display === 'none') continue;
        if (r.bottom > H - 48 && r.top < H) out.push({ centre: (r.top + r.bottom) / 2 > H - 48, what: (els[i].id ? '#' + els[i].id : els[i].tagName.toLowerCase()) + ' (' + Math.round(r.top) + '-' + Math.round(r.bottom) + ' of ' + H + ')' });
      }
      return out;
    });
    const strip = 'the wrapper\'s Fullscreen strip covers the bottom 48 px and takes the clicks there';
    const full = covered.filter(c => c.centre), part = covered.filter(c => !c.centre);
    check('fullscreen', 'no controls under the bottom 48 px', full.length === 0, `${strip}: ${full.map(c => c.what).join(', ')}`);
    if (part.length) check('fullscreen', 'controls partly under the bottom 48 px', 'warn', `${strip}; the lower edge of ${part.map(c => c.what).join(', ')} does not respond`);
    if (fsp.button) {
      await frame.locator(fsp.button).first().click();
      await page.waitForTimeout(600);
      check('fullscreen', 'in-app button: the page goes full screen', await isFs(frame));
      const f = await fillOk(frame);
      check('fullscreen', `in-app button: layout fills ${vp.join('x')}`, f.ok, JSON.stringify(f.size));
      await shot(page, 'fullscreen', `in-app full screen at ${vp.join('x')}`);
      await frame.evaluate(() => (document.exitFullscreen || document.webkitExitFullscreen).call(document)).catch(() => {});
      await page.waitForTimeout(500);
      check('fullscreen', 'leaving full screen restores the frame size', !(await isFs(frame)) && (await frame.evaluate(() => window.innerHeight)) === vp[1] - 90);
    } else check('fullscreen', 'in-app full screen button', 'warn', 'plan.fullscreen.button is not set: the wrapper\'s hover strip is hard to find on touch Chromebooks (content-patterns: fullscreen)');
    // The wrapper's own button (hover strip at the bottom)
    await page.mouse.move(vp[0] / 2, vp[1] - 100);
    await page.waitForTimeout(200);
    await page.locator('#fs-btn').click({ force: true }).catch(() => {});
    await page.waitForTimeout(600);
    frame = contentFrame(page) || frame;
    const top = await page.evaluate(() => !!document.fullscreenElement);
    const size = await frame.evaluate(() => [window.innerWidth, window.innerHeight]);
    check('fullscreen', 'wrapper Fullscreen button: the content fills the screen', top && size[0] === vp[0] && size[1] === vp[1], `fullscreen ${top}, frame ${size.join('x')}`);
    if (!fsp.button) await shot(page, 'fullscreen', `wrapper full screen at ${vp.join('x')}`);
    await page.evaluate(() => document.exitFullscreen && document.fullscreenElement && document.exitFullscreen()).catch(() => {});
    await standardPageChecks('fullscreen', 'allowed', page, frame, { noOverflow: true });
    await closePage(page);
  }
  // Not allowed
  {
    const page = await newPage(vp);
    await page.goto(harnessUrl('embed.html', { fs: '0' }));
    const frame = await waitForFrame(page);
    await settle(page, frame, plan, 1500);
    check('fullscreen', 'without the permission the wrapper shows no Fullscreen strip', !(await page.locator('#fs-trigger').isVisible()));
    if (fsp.button && await visible(frame, fsp.button)) {
      await frame.locator(fsp.button).first().click();
      await page.waitForTimeout(600);
      check('fullscreen', 'without the permission: no full screen', !(await isFs(frame)));
      if (fsp.note) check('fullscreen', 'without the permission: an in-page note explains it', await visible(frame, fsp.note), fsp.note);
      await shot(page, 'fullscreen-denied', 'in-app button pressed without the permission');
    }
    // Chrome logs this itself when a page asks anyway; harmless, but avoidable.
    const policy = page.errors.filter(e => /Permissions policy violation: fullscreen/.test(e));
    if (policy.length) {
      page.errors = page.errors.filter(e => !policy.includes(e));
      check('fullscreen', 'not allowed: the page asked for full screen anyway', 'warn', 'Chrome logs "Permissions policy violation"; check document.fullscreenEnabled first and show a note (content-patterns: fullscreen)');
    }
    await standardPageChecks('fullscreen', 'not allowed', page, frame);
    await closePage(page);
  }
}

async function runEditor(plan) {
  if (!R.manifest.editorFile) { check('editor', 'settings editor', 'skip', 'no editor.html'); return; }
  const vp = R.viewports[0];
  const page = await newPage(vp);
  await page.goto(harnessUrl('editor.html', {}));
  const frame = await waitForFrame(page, R.manifest.editorFile);
  await page.waitForTimeout(1500);
  const ep = plan.editor || {};
  if (ep.ready) check('editor', `editor started (${ep.ready} visible)`, await visible(frame, ep.ready));
  if (ep.script) await runScript(ep.script, page, makeHelpers(page, { plan, mode: 'live', file: R.manifest.editorFile, viewport: vp, pathName: 'editor', label: 'editor', group: 'editor', shotTaken: {} }));
  if (CAPTURE) { const r = await rec(page).catch(() => null); captured.editorConfig = (r && r.lastConfig) || R.manifest.assessmentConfig || null; }
  await standardPageChecks('editor', 'editor', page, contentFrame(page, R.manifest.editorFile) || frame);
  await shot(page, 'editor', `settings editor in the editor harness (${vp.join('x')})`);
  await closePage(page);
}

// ---------------------------------------------------------------- fixtures and upgrades
async function serverState(page) {
  return page.evaluate((slug) => { try { const s = JSON.parse(localStorage.getItem('zest-harness:' + slug)); return s && s.state !== undefined ? s.state : null; } catch (e) { return null; } }, SLUG).catch(() => null);
}
function writeFixtures() {
  const version = R.spec.version || '0.0.0';
  const dir = path.join(FIXTURES_OUT, version);
  fs.mkdirSync(dir, { recursive: true });
  const put = (name, data) => { if (data !== undefined && data !== null) fs.writeFileSync(path.join(dir, name), JSON.stringify(data, null, 2) + '\n'); };
  put('state-mid.json', captured.mid);
  put('state-complete.json', captured.complete);
  put('submission.json', captured.submission);
  if (R.manifest.editorFile) put('editor-config.json', captured.editorConfig);
  put('meta.json', { name: R.spec.name, version, capturedAt: new Date().toISOString(), source: opt('--source-label') || R.dir, bridge: R.bridge,
    note: 'Made by zest-verify --capture-fixtures with the harness\'s made-up student. Not packaged (verify/ is a development folder).' });
  const got = ['mid', 'complete', 'submission', 'editorConfig'].filter(k => captured[k]);
  check('upgrade', `fixtures for ${version} written to ${path.relative(ROOT, dir)}`, got.length > 0, got.length ? got.join(', ') : 'nothing was captured: the plan needs a live path that saves and submits');
}
function semverKey(v) { const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v) || [0, 0, 0, 0]; return [+m[1], +m[2], +m[3]]; }
function fixtureVersions() {
  const base = path.join(DIR, 'verify', 'fixtures');
  if (!fs.existsSync(base)) return [];
  return fs.readdirSync(base).filter(d => fs.statSync(path.join(base, d)).isDirectory())
    .sort((a, b) => { const x = semverKey(a), y = semverKey(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
}
async function seededPage(vp, store) {
  const page = await newPage(vp);
  await page.addInitScript(([key, value]) => {
    if (window !== window.top || sessionStorage.getItem('zv-seeded')) return;
    sessionStorage.setItem('zv-seeded', '1');
    localStorage.setItem(key, value);
  }, ['zest-harness:' + SLUG, JSON.stringify(store)]);
  return page;
}
async function runUpgrade(plan) {
  const versions = fixtureVersions();
  const inUse = (plan.upgrade && plan.upgrade.versionsInUse) || [];
  for (const v of inUse) check('upgrade', `fixtures exist for ${v} (in use in Canvas)`, versions.includes(v), `capture them from that version: node scripts/zest-verify.js ${R.dir} --capture-fixtures --from <git ref or .zest of ${v}>`);
  if (!versions.length) { check('upgrade', 'compatibility fixtures', 'warn', `none yet: run node scripts/zest-verify.js ${R.dir} --capture-fixtures so the next version is checked against this one`); return; }
  if (!versions.includes(R.spec.version)) check('upgrade', `fixtures for the current version ${R.spec.version}`, 'warn', 'capture them before release (--capture-fixtures) so later updates are checked against it');
  const vp = R.viewports[0];
  const up = plan.upgrade || {};
  for (const v of versions) {
    const dir = path.join(DIR, 'verify', 'fixtures', v);
    const read = (n) => { const f = path.join(dir, n); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : undefined; };
    const tag = v === R.spec.version ? `${v} (this version)` : `${v} -> ${R.spec.version}`;
    for (const kind of ['mid', 'complete']) {
      const state = read(`state-${kind}.json`);
      if (state === undefined) continue;
      const label = `${tag}: ${kind === 'mid' ? 'half-done' : 'finished'} work saved by ${v}`;
      const page = await seededPage(vp, { state, version: 3, updatedAt: '2026-01-15T10:00:00.000Z' });
      await page.goto(harnessUrl('embed.html', { fresh: '0' }));
      const frame = await waitForFrame(page);
      await settle(page, frame, plan, (plan.restore && plan.restore.wait) || 1500);
      const r = await rec(page);
      check('upgrade', `${label}: loads (Zest.loadState answered with the old state)`, r.loads > 0, `loads: ${r.loads}`);
      if (up.script) {
        const ctx = { plan, mode: 'live', viewport: vp, options: { fixture: { version: v, kind, state } }, pathName: `upgrade-${v}-${kind}`, label, group: 'upgrade', shotTaken: {}, primary: false };
        const h = makeHelpers(page, ctx);
        try { await runScript(up.script, page, h); }
        catch (e) { check('upgrade', `${label}: upgrade script ran to the end`, false, String(e.message).split('\n').slice(0, 4).join(' | ')); }
        if (ctx.submission) { checkPayload('upgrade', label, ctx.submission, R.spec, plan); if (up.expect && up.expect[kind]) checkExpect('upgrade', label, ctx.submission, up.expect[kind], plan); }
      } else check('upgrade', `${label}: work is kept and can be finished`, 'warn', 'plan.upgrade.script is not set: nothing checks that the old work is still there');
      await standardPageChecks('upgrade', label, page, contentFrame(page) || frame);
      await shot(page, `upgrade-${v}-${kind}`, label);
      await closePage(page);
    }
    const sub = read('submission.json');
    if (sub && R.manifest.reviewFile) {
      const label = `${tag}: submission made with ${v} in this review.html`;
      const realSub = { ...sub, submittedAt: '2026-01-15T10:00:00.000Z', userId: 'harness-user-42', userName: 'Jordan Learner' };
      const { page, frame } = await openReview(plan, realSub, vp);
      const text = await frame.evaluate(() => document.body.innerText).catch(() => '');
      const w = showsWork(text, sub.artifacts);
      check('upgrade', `${label}: shows the student's work`, w.ok, w.detail);
      await standardPageChecks('upgrade', label, page, frame, { noOverflow: true });
      await shot(page, `upgrade-${v}-review`, label);
      await closePage(page);
    }
    const cfg = read('editor-config.json');
    if (cfg && R.manifest.editorFile) {
      const label = `${tag}: editor config saved with ${v}`;
      let page = await seededPage(vp, { configOverride: cfg });
      await page.goto(harnessUrl('editor.html', { fresh: '0' }));
      const ef = await waitForFrame(page, R.manifest.editorFile);
      await page.waitForTimeout(1500);
      await standardPageChecks('upgrade', `${label}: the editor opens it`, page, ef);
      await shot(page, `upgrade-${v}-editor`, label);
      await closePage(page);
      page = await seededPage(vp, { configOverride: cfg });
      await page.goto(harnessUrl('embed.html', { fresh: '0' }));
      const sf = await waitForFrame(page);
      await settle(page, sf, plan, 1500);
      check('upgrade', `${label}: a student launch uses it`, JSON.stringify((await rec(page)).assessmentConfig) === JSON.stringify(cfg));
      if (plan.ready) check('upgrade', `${label}: the student page starts (${plan.ready} visible)`, await visible(sf, plan.ready));
      await standardPageChecks('upgrade', `${label}: student page`, page, sf);
      await closePage(page);
    }
  }
}

// An earlier version: put it on disk, give it this plan, capture its fixtures
// into this zest's verify/fixtures/<its version>/ with a child run.
function captureFrom(source) {
  const { materialize } = require('./lib/package-source');
  const m = materialize(source, DIR);
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'zest-old-'));
  const oldDir = path.join(tmp, SLUG);
  fs.cpSync(m.dir, oldDir, { recursive: true });
  if (!fs.existsSync(path.join(oldDir, 'verify', 'plan.json'))) fs.cpSync(path.join(DIR, 'verify'), path.join(oldDir, 'verify'), { recursive: true, filter: (p) => !p.includes(`${path.sep}fixtures`) });
  const oldSpec = JSON.parse(fs.readFileSync(path.join(oldDir, 'zest.json'), 'utf8'));
  log(`capturing fixtures of ${oldSpec.name} ${oldSpec.version} (${m.label}) with this plan's paths`);
  const args = [__filename, oldDir, '--capture-fixtures', '--only', 'paths,editor', '--fixtures-out', FIXTURES_OUT, '--source-label', m.label, '--out', path.join(ROOT, config.outDir, 'verify', `${SLUG}-${oldSpec.version}`)];
  if (opt('--port')) args.push('--port', opt('--port'));
  const res = require('child_process').spawnSync(process.execPath, args, { stdio: JSON_OUT ? 'ignore' : 'inherit' });
  process.exit(res.status === null ? 2 : res.status);
}

// ---------------------------------------------------------------- main
async function main() {
  if (CAPTURE && opt('--from')) return captureFrom(opt('--from'));
  const t0 = Date.now();
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/\.(png|md|json)$/.test(f)) fs.rmSync(path.join(OUT, f));
  log(`zest-verify ${R.dir}`);

  // build
  const v = validate(DIR, config);
  R.spec = v.spec || {};
  R.usesState = v.files ? /Zest\.(saveState|loadState)\s*\(/.test(fs.existsSync(path.join(DIR, R.spec.mainFile || 'index.html')) ? fs.readFileSync(path.join(DIR, R.spec.mainFile || 'index.html'), 'utf8') : '') : false;
  log('\n[build]');
  check('build', 'zest-build --check: no errors', v.errors.length === 0, v.errors.join(' | '));
  for (const w of v.warnings) check('build', 'zest-build warning', 'warn', w);
  if (v.errors.length) return finish(t0);
  R.manifest = serve.manifest(DIR);

  // plan
  const planFile = path.join(DIR, 'verify', 'plan.json');
  let plan = {};
  if (fs.existsSync(planFile)) {
    try { plan = JSON.parse(fs.readFileSync(planFile, 'utf8')); R.plan = true; }
    catch (e) { check('build', 'verify/plan.json is valid JSON', false, e.message); return finish(t0); }
  } else check('build', 'verify/plan.json', 'warn', 'no plan: standard checks only, nothing completes the task (see the verification skill)');
  R.viewports = Array.isArray(plan.viewports) && plan.viewports.length ? plan.viewports : DEFAULT_VIEWPORTS;
  R.chromeKeys = plan.chromeKeys || [];
  R.shotTaken = {};

  const pw = loadPlaywright();
  if (!pw) {
    check('build', 'Playwright available', false, 'Playwright is not installed. Run: npm install   (it uses an installed Chromium or: npx playwright install chromium)');
    R.unverified = true;
    return finish(t0, 2);
  }
  try { browser = await launch(pw); }
  catch (e) {
    check('build', 'Chromium starts', false, 'Playwright could not start Chromium: ' + String(e.message).split('\n')[0] + '. Run: npx playwright install chromium (or set PLAYWRIGHT_BROWSERS_PATH)');
    R.unverified = true;
    return finish(t0, 2);
  }
  R.browser = `Chromium ${browser.version()}`;
  R.bridge = (/Source: ([^\n]*)/.exec(fs.readFileSync(path.join(ROOT, 'harness', 'zest-bridge.js'), 'utf8')) || ['', 'unknown'])[1];

  // static server
  let srv = null;
  const wanted = opt('--port') ? [Number(opt('--port'))] : [8790, 8791, 8792, 8793, 8794, 8795, 8796, 8797, 8798, 8799];
  for (const port of wanted) { try { srv = await serve.start({ dirs: [DIR], port }); break; } catch { /* busy */ } }
  if (!srv) { check('build', 'local server', false, `no free port in ${wanted.join(', ')}`); await browser.close(); return finish(t0, 2); }
  BASE = srv.url;
  log(`serving on ${BASE}; ${R.browser}`);

  try {
    if (want('preview')) await timed('preview', () => runPreview(plan));
    if (want('live')) await timed('live', () => runLive(plan));
    if (want('paths') || want('review')) await timed('paths', () => runPaths(plan, 'paths'));
    if (want('faults')) await timed('faults', () => runPaths(plan, 'faults'));
    if (want('review')) await timed('review', () => runReview(plan));
    if (want('fullscreen')) await timed('fullscreen', () => runFullscreen(plan));
    if (want('editor')) await timed('editor', () => runEditor(plan));
    if (want('upgrade') && !CAPTURE) await timed('upgrade', () => runUpgrade(plan));
    if (CAPTURE) writeFixtures();
    if (want('server')) await timed('server', () => require('./verify/server-stage').run({ DIR, SLUG, R, plan, check, log, newPage, makeHelpers, runScript, checkPayload, checkExpect, shot, standardPageChecks, snapshotFields, showsWork, ports: wanted.filter(p => p !== srv.port), allowOrigin: (o) => EXTRA_ORIGINS.push(o) }));
    for (const s of plan.screenshots || []) if (!R.shotTaken[s.name] && (!ONLY || ONLY.includes('paths'))) check('paths', `screenshot "${s.name}"`, false, `path "${s.path}" never reached checkpoint "${s.at}" (call h.checkpoint('${s.at}'))`);
  } finally {
    await browser.close().catch(() => {});
    await srv.close();
  }
  if (flag('--update-screenshots')) {
    fs.mkdirSync(baselineDir, { recursive: true });
    for (const s of R.screenshots) fs.copyFileSync(path.join(OUT, s.file), path.join(baselineDir, s.file));
    log(`\nbaseline screenshots updated in ${path.relative(ROOT, baselineDir)}/`);
  }
  return finish(t0);
}

function finish(t0, code) {
  R.ms = Date.now() - t0;
  R.counts = { pass: 0, fail: 0, warn: 0, skip: 0 };
  for (const c of R.checks) R.counts[c.status]++;
  R.result = R.unverified ? 'unverified' : R.counts.fail ? 'fail' : 'pass';
  fs.mkdirSync(OUT, { recursive: true });
  const { manifest: _m, shotTaken: _s, liveSubmission, ...out } = R;
  out.liveSubmissionBytes = liveSubmission ? liveSubmission.bytes : null;
  out.headlessLimits = report.HEADLESS_LIMITS;
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(out, null, 2));
  if (liveSubmission) fs.writeFileSync(path.join(OUT, 'submission.json'), JSON.stringify({ score: liveSubmission.score, maxScore: liveSubmission.maxScore, artifacts: liveSubmission.artifacts, comment: liveSubmission.comment }, null, 2));
  report.writeMarkdown(out, OUT);
  report.writeCanvasChecklist(out, OUT);
  if (JSON_OUT) console.log(JSON.stringify(out, null, 2));
  else {
    log(`\n${R.result.toUpperCase()}: ${R.counts.pass} passed, ${R.counts.fail} failed, ${R.counts.warn} warnings, ${R.counts.skip} skipped (${(R.ms / 1000).toFixed(0)} s)`);
    log(`report: ${path.relative(process.cwd(), path.join(OUT, 'report.md'))}  screenshots: ${R.screenshots.length}  human checks: ${path.relative(process.cwd(), path.join(OUT, 'CANVAS-CHECKLIST.md'))}`);
  }
  process.exitCode = code !== undefined ? code : R.counts.fail ? 1 : 0;
}

main().catch(e => { console.error(e); process.exit(2); });

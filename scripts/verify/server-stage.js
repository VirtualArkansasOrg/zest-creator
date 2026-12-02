// zest-verify --server: run the package through a real zest-server's routes.
//
// It boots zest-server's own test harness (tests/regression/harness.js: the
// real upload, content, embed, review, state and grades routes, without
// ltijs; Canvas's gradebook is a recorder), on a throwaway PostgreSQL
// database, and in Chromium:
//   1. uploads the previous version of the package (from git; else this one)
//      through POST /api/upload, as the picker does;
//   2. launches it as a student in a page that frames the wrapper like Canvas,
//      plays the plan's first live path and submits;
//   3. checks the submission row, the gradebook post and the saved state;
//   4. replaces the files with this version (PUT /api/content/:id/files, the
//      picker's update);
//   5. relaunches on a fresh browser (nothing in localStorage): the saved work
//      must come back from the server into the new index.html;
//   6. opens the old submission in the new review.html through /review.
// Requirements (see /zest-verify): ZEST_SERVER_DIR, a zest-server checkout
// (1.4 or later) with `npm ci` done; PostgreSQL reachable through DB_HOST,
// DB_PORT, DB_USER, DB_PASS, with rights to create a database. Anything
// missing fails the stage with a message saying what; it never passes
// without running.
'use strict';
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const { validate, writeZip, loadConfig } = require('../zest-build');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function launchToken(person, contentId) {
  const roles = person.role === 'teacher'
    ? ['http://purl.imsglobal.org/vocab/lis/v2/institution/person#Instructor', 'http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor']
    : ['http://purl.imsglobal.org/vocab/lis/v2/institution/person#Student', 'http://purl.imsglobal.org/vocab/lis/v2/membership#Learner'];
  const custom = { canvas_user_id: person.id, user_name: person.name, user_email: person.email, canvas_course_id: '82', canvas_assignment_id: '9001', canvas_assignment_allowed_attempts: '-1' };
  if (contentId) { custom.content_id = contentId; custom.embed_type = 'interactive'; }
  return {
    iss: 'https://canvas.instructure.com', clientId: '170000000000000001', deploymentId: '12:0f1e2d3c4b5a', platformId: 'platform-1', user: person.sub,
    userInfo: { given_name: person.name.split(' ')[0], family_name: person.name.split(' ')[1], name: person.name, email: person.email },
    platformInfo: { product_family_code: 'canvas', version: 'cloud', guid: 'school.instructure.com' },
    platformContext: {
      contextId: 'ctx-82', path: '/', user: person.sub, roles, targetLinkUri: 'https://zest.test',
      context: { id: 'ctx-82', label: 'TEST101', title: 'Test Course', type: ['http://purl.imsglobal.org/vocab/lis/v2/course#CourseOffering'] },
      resource: { id: 'rl-1', title: 'Verify' }, custom, launchPresentation: { document_target: 'iframe', locale: 'en' },
      messageType: contentId ? 'LtiResourceLinkRequest' : 'LtiDeepLinkingRequest', version: '1.3.0',
      endpoint: { scope: ['https://purl.imsglobal.org/spec/lti-ags/scope/score'], lineitems: 'https://school.instructure.com/api/lti/courses/82/line_items', lineitem: 'https://school.instructure.com/api/lti/courses/82/line_items/501' },
    },
  };
}
// Made-up people (the server's own regression tests use the same kind).
const TEACHER = { id: '101', name: 'Taylor Teacher', email: 'teacher@school.test', sub: 'aaaaaaaa-0000-4000-8000-000000000101', role: 'teacher' };
const STUDENT = { id: '201', name: 'Jordan Learner', email: 'student@school.test', sub: 'aaaaaaaa-0000-4000-8000-000000000201', role: 'student' };

async function run(env) {
  const { DIR, R, plan, check, log, newPage, allowOrigin, makeHelpers, runScript, checkPayload, shot, standardPageChecks, snapshotFields, showsWork, ports } = env;
  const G = 'server';
  const root = process.env.ZEST_SERVER_DIR;
  const need = (ok, what) => { if (!ok) check(G, 'requirements', false, what); return !!ok; };
  if (!need(root, 'ZEST_SERVER_DIR is not set: point it at a zest-server checkout with npm ci done (see /zest-verify, "--server")')) return;
  if (!need(fs.existsSync(path.join(root, 'tests', 'regression', 'harness.js')), `${root} has no tests/regression/harness.js (zest-server 1.4 or later)`)) return;
  if (!need(fs.existsSync(path.join(root, 'node_modules', 'express')) && fs.existsSync(path.join(root, 'node_modules', 'pg')), `${root}/node_modules is missing: run npm ci in that checkout`)) return;
  const PG = { host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USER || 'zest', password: process.env.DB_PASS || '', database: 'postgres' };
  const { Client } = require(require.resolve('pg', { paths: [root] }));
  const DB = `zest_verify_${Date.now().toString(36)}`;
  try { const c = new Client(PG); await c.connect(); await c.query(`CREATE DATABASE ${DB}`); await c.end(); }
  catch (e) { need(false, `PostgreSQL at ${PG.host}:${PG.port} as ${PG.user}: ${e.message}. Set DB_HOST, DB_PORT, DB_USER and DB_PASS to a server where a database can be created`); return; }
  const q = async (sql, params) => { const c = new Client({ ...PG, database: DB }); await c.connect(); try { return (await c.query(sql, params)).rows; } finally { await c.end(); } };

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-server-stage-'));
  const dataDir = path.join(tmp, 'uploads'); fs.mkdirSync(dataDir);
  let proc = null;
  try {
    // The previous version (from git) and this one, packaged as zest-build does.
    const config = loadConfig();
    const pack = (dir, name) => { const v = validate(dir, config); const out = path.join(tmp, name); writeZip(v.files, dir, out); return { file: out, spec: v.spec || {} }; };
    const current = pack(DIR, 'new.zest');
    let previous = null;
    try {
      const src = require('../lib/package-source');
      const prev = src.versionHistory(DIR).find(x => x.version !== R.spec.version);
      if (prev) previous = pack(src.fromGit(prev.commit, DIR), 'old.zest');
    } catch { /* no git */ }
    const first = previous || current;
    log(`         uploading ${first.spec.name} ${first.spec.version}, then replacing it with ${current.spec.version}${previous ? '' : ' (no earlier version in git, so the same version)'}`);

    let port = null;
    for (const p of ports) {
      const free = await new Promise(r => { const s = net.createServer(); s.once('error', () => r(false)); s.listen(p, '127.0.0.1', () => s.close(() => r(true))); });
      if (free) { port = p; break; }
    }
    if (!need(port, 'no free port for the server')) return;
    const base = `http://127.0.0.1:${port}`;
    allowOrigin(base);
    const penv = { ...process.env, PORT: String(port), TOOL_URL: base, DATA_DIR: dataDir, DB_NAME: DB, DB_SCHEMA: '', DB_HOST: PG.host, DB_PORT: String(PG.port), DB_USER: PG.user, DB_PASS: PG.password,
      ZEST_CLIENT_ID: '170000000000000001', ZEST_TEST_LINE_ITEM_MAX: '10', ZEST_LTI_KEY: crypto.randomBytes(24).toString('hex'), CANVAS_URL: 'https://canvas.test' };
    const mig = spawnSync(process.execPath, [path.join(root, 'scripts', 'db', 'migrate.js'), 'up'], { cwd: root, env: penv, encoding: 'utf8' });
    if (!need(mig.status === 0, 'zest-server migrations failed: ' + String(mig.stderr || mig.stdout).slice(-400))) return;
    let out = '';
    proc = spawn(process.execPath, [path.join(root, 'tests', 'regression', 'harness.js'), '--root', root, '--port', String(port)], { cwd: root, env: penv, stdio: ['ignore', 'pipe', 'pipe'] });
    proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
    let up = false;
    for (let i = 0; i < 60 && !up; i++) { try { up = (await fetch(`${base}/health`)).ok; } catch { /* not yet */ } if (!up) await sleep(500); }
    if (!need(up, 'the zest-server harness did not start: ' + out.slice(-400))) return;
    const info = await (await fetch(`${base}/__test/info`)).json().catch(() => ({}));
    check(G, `zest-server ${info.version || '?'} routes started on a throwaway database`, true);

    const api = async (ltik, method, p, body) => {
      const url = new URL(p, base); if (ltik) url.searchParams.set('ltik', ltik);
      const init = { method, headers: {} };
      if (body instanceof FormData) init.body = body; else if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
      const res = await fetch(url, init); const text = await res.text();
      let json = null; try { json = JSON.parse(text); } catch { /* html */ }
      return { status: res.status, text, json };
    };
    const session = async (tok) => (await api(null, 'POST', '/__test/session', tok)).json.ltik;
    const T = await session(launchToken(TEACHER));

    // 1. Upload through the picker's route.
    const form = new FormData();
    form.set('zipFile', new Blob([fs.readFileSync(first.file)], { type: 'application/zip' }), `${R.name}.zest`);
    form.set('title', first.spec.name || R.name); form.set('sourceType', 'zip'); form.set('embedType', 'interactive');
    form.set('width', '800'); form.set('height', '600'); form.set('permissions', JSON.stringify(first.spec.permissions || []));
    const upl = await api(T, 'POST', '/api/upload', form);
    const rec = (await api(null, 'GET', '/__test/recorded')).json || {};
    const item = rec.deepLinks && rec.deepLinks[0] && rec.deepLinks[0][0];
    if (!check(G, `upload ${first.spec.version} through the picker route (POST /api/upload)`, upl.status === 200 && item && item.custom && item.custom.content_id, `${upl.status} ${upl.text.slice(0, 200)}`)) return;
    const contentId = item.custom.content_id;
    const S = await session(launchToken(STUDENT, contentId));

    // 2. Student launch, framed like Canvas (the harness's /__test/host page).
    const vp = R.viewports[0];
    const p0 = (plan.paths || []).find(p => (p.mode || 'live') === 'live');
    if (!need(p0, 'the plan has no live path to play')) return;
    const frameOf = (page, file) => () => page.frames().find(f => f.url().includes(`/content/${contentId}/${file}`)) || null;
    const waitFrame = async (page, file) => { for (let i = 0; i < 150; i++) { const f = frameOf(page, file)(); if (f) return f; await sleep(100); } throw new Error(`no ${file} frame`); };
    const host = (p) => `${base}/__test/host?url=${encodeURIComponent(p)}`;
    let page = await newPage(vp);
    await page.goto(host(`/embed/${contentId}?ltik=${S}`));
    let frame = await waitFrame(page, first.spec.mainFile || 'index.html');
    await sleep(2000);
    const stateRow = async () => (await q('SELECT state FROM zest_student_state WHERE "contentId" = $1', [contentId]))[0];
    const subRows = async () => q('SELECT id, score, "maxScore", artifacts, "contentVersion" FROM zest_submissions WHERE "contentId" = $1 ORDER BY "submittedAt" ASC', [contentId]);
    const server = {
      async waitForSaved(h) {
        await h.frame().evaluate(() => { try { return window.Zest && Zest.syncNow ? Zest.syncNow() : null; } catch (e) { return null; } }).catch(() => {});
        for (let i = 0; i < 40; i++) { if (await stateRow()) return true; await sleep(250); }
        return false;
      },
      async waitForSubmission() {
        for (let i = 0; i < 60; i++) {
          const rows = await subRows();
          if (rows.length) return { id: rows[0].id, score: rows[0].score === null ? null : Number(rows[0].score), maxScore: rows[0].maxScore === null ? null : Number(rows[0].maxScore), artifacts: rows[0].artifacts, bytes: JSON.stringify(rows[0].artifacts || {}).length };
          await sleep(250);
        }
        return null;
      },
    };
    const ctx = { plan, mode: 'live', viewport: vp, options: p0.options, params: null, pathName: p0.name, label: `server: ${p0.name}`, group: G, shotTaken: {}, primary: false,
      findFrame: frameOf(page, first.spec.mainFile || 'index.html'), server };
    const h = makeHelpers(page, ctx);
    try { await runScript(p0.script, page, h); } catch (e) { check(G, `"${p0.name}" played against the real server`, false, String(e.message).split('\n')[0]); }
    const sub = ctx.submission;
    if (R.spec.grading && R.spec.grading !== 'none') {
      check(G, 'the submission is stored', !!sub, sub ? `score ${sub.score}/${sub.maxScore}` : 'no row in zest_submissions');
      if (sub) checkPayload(G, 'stored submission', sub, R.spec, plan);
      if (R.spec.grading === 'auto') {
        const ags = ((await api(null, 'GET', '/__test/recorded')).json || {}).ags || [];
        check(G, 'the score was posted to the stand-in gradebook (AGS)', ags.length >= 1 && !ags[0].failed, JSON.stringify(ags[0] && ags[0].grade || null).slice(0, 200));
      }
    }
    let saved = null;
    if (R.usesState) { await server.waitForSaved(h); saved = await stateRow(); check(G, 'the saved work reached the database', !!saved); }
    // plan.server.probe: compare only these elements' text (for zests whose form
    // fields look different once submitted); otherwise every form field.
    const sp = plan.server && plan.server.probe;
    const probe = sp || (plan.restore && plan.restore.probe) || [], ignore = sp ? ['input', 'textarea', 'select'] : (plan.restore && plan.restore.ignore) || [];
    const before = await snapshotFields(h.frame(), probe, ignore);
    await standardPageChecks(G, `${first.spec.version}: student page`, page, h.frame());
    await page.context().close();

    // 4. Replace the files (the picker's update).
    const rf = new FormData();
    rf.set('zipFile', new Blob([fs.readFileSync(current.file)], { type: 'application/zip' }), `${R.name}.zest`);
    const rep = await api(T, 'PUT', `/api/content/${contentId}/files`, rf);
    check(G, `replace the files with ${current.spec.version} (PUT /api/content/:id/files)`, rep.status === 200 && rep.json && rep.json.success && rep.json.contentVersion === 2, `${rep.status} ${rep.text.slice(0, 200)}`);
    if (rep.json && rep.json.warnings && rep.json.warnings.length) check(G, 'server warnings on replace', 'warn', rep.json.warnings.join(' | '));

    // 5. Relaunch on a fresh browser: the work must come from the database.
    page = await newPage(vp);
    await page.goto(host(`/embed/${contentId}?ltik=${S}`));
    frame = await waitFrame(page, current.spec.mainFile || 'index.html');
    await sleep(2500);
    if (saved) {
      const after = await snapshotFields(frame, probe, ignore);
      const diffs = Object.keys(before).filter(k => before[k] !== after[k]);
      check(G, `after the update, ${current.spec.version} restores the work saved with ${first.spec.version} (from the database, nothing in localStorage)`, diffs.length === 0,
        diffs.slice(0, 4).map(k => `${k}: ${JSON.stringify(String(before[k]).slice(0, 50))} -> ${JSON.stringify(String(after[k]).slice(0, 50))}`).join('; '));
    }
    await standardPageChecks(G, `${current.spec.version}: student page after the update`, page, frame);
    await shot(page, 'server-after-update', `student page from the real server after replacing ${first.spec.version} with ${current.spec.version}`);
    await page.context().close();

    // 6. The old submission in the new review page.
    if (sub && sub.id) {
      page = await newPage(vp);
      await page.goto(host(`/review/${contentId}?sub=${sub.id}&ltik=${T}`));
      const rfFrame = await waitFrame(page, current.spec.reviewFile || 'review.html').catch(() => null);
      if (check(G, 'SpeedGrader review opens the old submission', !!rfFrame)) {
        await sleep(2000);
        const text = await rfFrame.evaluate(() => document.body.innerText).catch(() => '');
        const w = showsWork(text, sub.artifacts);
        check(G, `the ${first.spec.version} submission shows the student's work in the ${current.spec.version} review page`, w.ok, w.detail);
        await standardPageChecks(G, 'review page', page, rfFrame, { noOverflow: true });
        await shot(page, 'server-review', 'SpeedGrader review page from the real server, the old submission');
      }
      const rows = await subRows();
      check(G, 'the submission records the package version it was made with (contentVersion 1)', rows[0] && Number(rows[0].contentVersion) === 1, JSON.stringify(rows[0] && rows[0].contentVersion));
      await page.context().close();
    }
  } finally {
    if (proc) { proc.kill('SIGTERM'); await sleep(300); }
    try { const c = new Client(PG); await c.connect(); await c.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`); await c.end(); } catch { /* left behind */ }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

module.exports = { run };

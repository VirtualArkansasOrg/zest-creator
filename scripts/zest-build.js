#!/usr/bin/env node
// Validate a Zest content directory and package it as dist/<name>.zest.
//
//   node scripts/zest-build.js content/my-quiz          validate and package
//   node scripts/zest-build.js content/my-quiz --check  validate only
//   node scripts/zest-build.js --all                    every directory under contentDir
//   node scripts/zest-build.js --json ...               machine-readable report
//
// Development files (DESIGN.md, NOTES.md, PROMPT.md, verify/, tests/, src/ and
// package.json; build.js when src/ exists) are checked for nothing and left out.
//
// Release comparison (an update of a zest students may already have used):
//   --baseline <folder | .zest | git ref>   compare with that earlier version
//   (default: the last version of the folder in git with a different version)
//   --no-baseline                           skip it
// Exit code 0 = packaged (or valid), 1 = errors found, 2 = usage error.
// No dependencies: the zip is written with zlib (deflate) directly.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_CONFIG = { bridgeUrl: '/public/zest-bridge.js', contentDir: 'content', outDir: 'dist' };
const GRADING = ['none', 'auto', 'teacher'];
const PARAM_TYPES = ['text', 'select', 'number', 'boolean'];
const SANDBOX_KEYS = ['allowScripts', 'allowSameOrigin', 'allowPopups', 'allowForms', 'allowModals', 'allowTopNavigation', 'allowPresentation', 'allowDownloads'];
const BLOCKED_EXT = new Set(['.exe', '.msi', '.dll', '.scr', '.bat', '.cmd', '.com', '.pif', '.vbs', '.vbe', '.wsf', '.wsh', '.ps1', '.psm1', '.jar', '.war', '.ear', '.lnk', '.url', '.scf', '.app', '.dmg', '.pkg', '.elf', '.bin', '.run', '.deb', '.rpm']);
const SKIP = [/(^|\/)\.(?!secure\/)[^/]*$/, /(^|\/)__MACOSX(\/|$)/, /(^|\/)node_modules(\/|$)/, /\.zest$/, /\.zip$/];
// Files that help build and verify a zest but are not part of the package.
// Matched against the path relative to the content directory.
const DEV_FILES = [/^DESIGN\.md$/, /^NOTES\.md$/, /^PROMPT\.md$/, /^CANVAS-CHECKLIST\.md$/, /^(verify|tests|src)\//, /^package(-lock)?\.json$/];
// Mirrors CONTROLLED_FEATURES in zest-server src/utils/html.js (1.6.0): the
// iframe permissions the picker can grant.
const PERMISSIONS = ['fullscreen', 'camera', 'microphone', 'geolocation', 'clipboard-write', 'encrypted-media', 'picture-in-picture', 'accelerometer', 'gyroscope'];
function isDevFile(rel, hasSrc) {
  return DEV_FILES.some(re => re.test(rel)) || (hasSrc && rel === 'build.js');
}
const MAX_FILE = 50 * 1024 * 1024;
const MAX_TOTAL = 100 * 1024 * 1024;

function loadConfig() {
  try { return { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(path.join(ROOT, 'zest.config.json'), 'utf8')) }; }
  catch { return { ...DEFAULT_CONFIG }; }
}

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = path.relative(base, abs).split(path.sep).join('/');
    if (SKIP.some(re => re.test(rel))) continue;
    if (entry.isSymbolicLink()) { out.push({ rel, abs, symlink: true }); continue; }
    if (entry.isDirectory()) walk(abs, base, out);
    else out.push({ rel, abs, size: fs.statSync(abs).size });
  }
  return out;
}

// Remove HTML, block and line comments so a comment that mentions alert() is
// not reported as a call. Strings are left alone; a false positive there is
// rare and worth a look anyway.
function stripComments(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\'"`])\/\/[^\n]*/g, '$1');
}

function safeRelative(p) {
  return typeof p === 'string' && p.length > 0 && !path.isAbsolute(p) && !p.includes('\\') && !p.includes('\0') && !p.split('/').includes('..');
}

function validate(dir, config) {
  const errors = [], warnings = [], notes = [];
  const err = (m) => errors.push(m), warn = (m) => warnings.push(m), note = (m) => notes.push(m);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return { errors: [`${dir} is not a directory`], warnings, notes, files: [] };

  const all = walk(dir);
  const hasSrc = fs.existsSync(path.join(dir, 'src')) && fs.statSync(path.join(dir, 'src')).isDirectory();
  const files = all.filter(f => !isDevFile(f.rel, hasSrc));
  const devFiles = all.filter(f => isDevFile(f.rel, hasSrc)).map(f => f.rel);
  const has = (rel) => files.some(f => f.rel === rel);
  const read = (rel) => fs.readFileSync(path.join(dir, rel), 'utf8');

  if (!has('index.html')) err('index.html is missing at the top level of the content directory');
  for (const f of files) {
    if (f.symlink) err(`${f.rel} is a symlink (the server removes symlinks; include the real file)`);
    if (BLOCKED_EXT.has(path.extname(f.rel).toLowerCase())) err(`${f.rel}: blocked file type (the server rejects the whole upload)`);
    if (f.size > MAX_FILE) err(`${f.rel} is ${(f.size / 1048576).toFixed(1)} MB; the per-file limit is 50 MB`);
  }
  const total = files.reduce((n, f) => n + (f.size || 0), 0);
  if (total > MAX_TOTAL) err(`content is ${(total / 1048576).toFixed(1)} MB uncompressed; the limit is 100 MB`);

  // Manifest
  let spec = null;
  if (has('zest.json')) {
    try { spec = JSON.parse(read('zest.json')); }
    catch (e) { err(`zest.json is not valid JSON: ${e.message}`); }
  } else {
    warn('zest.json is missing; the server will use defaults (title from the upload form, grading "none")');
  }
  const html = { index: has('index.html') ? read('index.html') : '', review: has('review.html') ? read('review.html') : '', editor: has('editor.html') ? read('editor.html') : '' };
  const usesGrading = /Zest\.(submitScore|submitWork)\s*\(/.test(html.index);
  const usesState = /Zest\.(saveState|loadState)\s*\(/.test(html.index);
  const usesParams = /Zest\.getParameter(s)?\s*\(/.test(html.index);

  if (spec && typeof spec === 'object') {
    if (spec.zestSpec !== undefined && !/^1\.\d+$/.test(String(spec.zestSpec))) err(`zest.json: zestSpec "${spec.zestSpec}" is not a 1.x version`);
    if (spec.zestSpec === undefined) warn('zest.json: add "zestSpec": "1.0" so servers can check compatibility');
    if (spec.grading !== undefined && !GRADING.includes(spec.grading)) err(`zest.json: grading must be one of ${GRADING.join(', ')}`);
    if (spec.grading && spec.grading !== 'none' && !usesGrading) warn(`zest.json says grading "${spec.grading}" but index.html never calls Zest.submitScore() or Zest.submitWork()`);
    if ((!spec.grading || spec.grading === 'none') && usesGrading) warn('index.html submits grades but zest.json does not declare "grading": "auto" or "teacher"');
    if (spec.grading === 'auto' && /Zest\.submitWork\s*\(/.test(html.index) && !/Zest\.submitScore\s*\(/.test(html.index)) warn('grading is "auto" but the content calls submitWork() (teacher-graded)');
    if (spec.grading === 'teacher' && /Zest\.submitScore\s*\(/.test(html.index)) warn('grading is "teacher" but the content calls submitScore() (auto-graded)');
    for (const key of ['mainFile', 'reviewFile', 'editorFile', 'assessmentFile', 'answerKey']) {
      const v = spec[key];
      if (v === undefined || v === null) continue;
      if (!safeRelative(v)) { err(`zest.json: ${key} "${v}" must be a relative path inside the package with no ".."`); continue; }
      if (!has(v)) err(`zest.json: ${key} points to "${v}" but that file does not exist`);
    }
    if (spec.answerKey && has(spec.answerKey)) {
      try { JSON.parse(read(spec.answerKey)); } catch (e) { err(`${spec.answerKey} is not valid JSON: ${e.message}`); }
      const keyText = has(spec.answerKey) ? read(spec.answerKey) : '';
      let parsed = null; try { parsed = JSON.parse(keyText); } catch { /* reported above */ }
      const values = parsed ? JSON.stringify(parsed) : '';
      if (values && html.index && values.length > 20 && html.index.includes(values)) err('index.html contains the answer key verbatim; students can read it');
      if (html.review && !/Zest\.getAnswerKey\s*\(/.test(html.review)) warn('review.html does not call Zest.getAnswerKey() although an answer key is declared');
    }
    if (spec.parameters !== undefined) {
      if (!Array.isArray(spec.parameters)) err('zest.json: parameters must be an array of { key, type, label, default }');
      else spec.parameters.forEach((p, i) => {
        if (!p || typeof p !== 'object') return err(`zest.json: parameters[${i}] is not an object`);
        if (!p.key || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(p.key)) err(`zest.json: parameters[${i}] needs a key (letters, digits, underscore)`);
        if (!PARAM_TYPES.includes(p.type)) err(`zest.json: parameters[${i}] (${p.key}) type must be one of ${PARAM_TYPES.join(', ')}`);
        if (p.type === 'select' && (!Array.isArray(p.options) || p.options.length === 0)) err(`zest.json: parameters[${i}] (${p.key}) is a select without options`);
        if (p.label === undefined) warn(`zest.json: parameters[${i}] (${p.key}) has no label`);
        if (p.default === undefined) warn(`zest.json: parameters[${i}] (${p.key}) has no default`);
        if (p.key && html.index && !new RegExp(`getParameter\\(\\s*['"]${p.key}['"]`).test(html.index) && !usesParams) warn(`parameter "${p.key}" is declared but index.html never reads it`);
      });
    }
    if (spec.sandbox !== undefined) {
      if (typeof spec.sandbox !== 'object' || spec.sandbox === null || Array.isArray(spec.sandbox)) err('zest.json: sandbox must be an object of booleans');
      else {
        for (const k of Object.keys(spec.sandbox)) if (!SANDBOX_KEYS.includes(k)) warn(`zest.json: sandbox.${k} is not a known flag (${SANDBOX_KEYS.join(', ')})`);
        if (spec.sandbox.allowTopNavigation) warn('sandbox.allowTopNavigation lets the content navigate the Canvas page; remove it unless there is a reason');
        if (spec.sandbox.allowModals) note('sandbox.allowModals does not make alert()/confirm() work inside Canvas');
        if (spec.sandbox.allowScripts === false || spec.sandbox.allowScripts === undefined) warn('sandbox.allowScripts is not true; the bridge will not run');
      }
    }
    if (spec.permissions !== undefined) {
      if (!Array.isArray(spec.permissions)) err('zest.json: permissions must be an array such as ["fullscreen"]');
      else for (const p of spec.permissions) if (!PERMISSIONS.includes(p)) warn(`zest.json: permission "${p}" is not one the server can grant (${PERMISSIONS.join(', ')}); it will be ignored`);
    }
    if (!Array.isArray(spec.permissions) || !spec.permissions.includes('fullscreen')) note('fullscreen is not requested; add "permissions": ["fullscreen"] to zest.json if students should be able to fill the screen (useful on Chromebooks)');
    if (spec.sandbox && spec.sandbox.allowPopups) note('sandbox.allowPopups lets the content open new windows and target="_blank" links; leave it off unless the content links out');
    if (spec.tags !== undefined && !Array.isArray(spec.tags)) err('zest.json: tags must be an array of strings');
    if (spec.allowedDomains !== undefined && !Array.isArray(spec.allowedDomains)) err('zest.json: allowedDomains must be an array of hostnames');
    if (!spec.name) warn('zest.json: name is missing; the upload form title will be used');
  }

  // Bridge include and Canvas rules
  const bridgeRe = /<script[^>]+src=["']([^"']*zest-bridge\.js)["']/i;
  for (const [name, text] of Object.entries(html)) {
    if (!text) continue;
    const m = text.match(bridgeRe);
    if (!m) { if (name === 'index' && (usesGrading || usesState || /\bZest\./.test(text))) err(`${name}.html uses Zest.* but does not include the bridge script`); continue; }
    if (m[1] !== config.bridgeUrl) {
      if (/^https?:\/\//.test(m[1])) warn(`${name}.html loads the bridge from ${m[1]}; use "${config.bridgeUrl}" so the package works on any Zest server`);
      else if (m[1] !== '/public/zest-bridge.js') warn(`${name}.html loads the bridge from ${m[1]}; zest.config.json says ${config.bridgeUrl}`);
    }
    const code = stripComments(text);
    for (const fn of ['alert', 'confirm', 'prompt']) {
      const re = new RegExp(`(^|[^\\w.])${fn}\\s*\\(`, 'g');
      const n = (code.match(re) || []).length;
      if (n) warn(`${name}.html calls ${fn}() ${n} time(s); Canvas blocks it inside the iframe. Use an in-page message or the two-click pattern.`);
    }
    if (/\bZest\./.test(text) && !/Zest\.onReady\s*\(/.test(text)) warn(`${name}.html uses Zest.* without Zest.onReady(); the context, config and submission are not available before it fires`);
    if (/Zest\.submit(?:Score|Work)\s*\([\s\S]{0,400}?\bsubmission\s*:/.test(text)) warn(`${name}.html passes "submission" to Zest.submitScore/submitWork; the bridge forwards only artifacts and comment, so the data never reaches the server (use artifacts)`);
    const external = [...text.matchAll(/(?:src|href)=["'](https?:\/\/[^"']+)["']/gi)].map(x => x[1]).filter(u => !u.includes('zest-bridge.js'));
    if (external.length) note(`${name}.html references external URLs: ${[...new Set(external.map(u => new URL(u).host))].join(', ')} (allowed by default; a server with a domain allowlist must include them)`);
  }
  if (usesGrading && !has('review.html') && !(spec && spec.reviewFile)) warn('graded content has no review.html; SpeedGrader will show index.html instead of the student\'s work');
  if (usesState && !/Zest\.onSyncStatus\s*\(/.test(html.index)) note('state is saved but no sync indicator (Zest.onSyncStatus) is shown');

  if (hasSrc) {
    note('src/ found: the shipped HTML is built from it. Run its build script before packaging; this checker does not run it and checks only the built files');
    const newest = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((m, e) => { const p = path.join(d, e.name); return Math.max(m, e.isDirectory() ? newest(p) : fs.statSync(p).mtimeMs); }, 0);
    if (has('index.html') && newest(path.join(dir, 'src')) > fs.statSync(path.join(dir, 'index.html')).mtimeMs) warn('src/ has changes newer than index.html; rebuild before packaging');
  }
  if (devFiles.length) note(`left out of the package (development files): ${devFiles.length > 6 ? devFiles.slice(0, 6).join(', ') + ` and ${devFiles.length - 6} more` : devFiles.join(', ')}`);
  note(`grading: ${(spec && spec.grading) || (usesGrading ? 'inferred from code' : 'none')}; state persistence: ${usesState ? 'yes' : 'no'}; files: ${files.length}; size: ${(total / 1024).toFixed(0)} KB`);
  return { errors, warnings, notes, files, spec, devFiles };
}

// --- release comparison ----------------------------------------------------
// An update replaces the files of copies students have already used: saved
// work, submissions and settings stay. So the new package must keep the same
// name, bump its version and keep every key old data refers to.
function semver(v) { const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(v || '')); return m ? [+m[1], +m[2], +m[3]] : null; }
function semverCmp(a, b) { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; }
function packageHash(dir) {
  const crypto = require('crypto');
  const v = validate(dir, loadConfig());
  const h = crypto.createHash('sha256');
  for (const f of v.files.slice().sort((a, b) => a.rel < b.rel ? -1 : 1)) { if (f.symlink) continue; h.update(f.rel + '\0'); h.update(fs.readFileSync(f.abs)); }
  return h.digest('hex');
}
function readJsonIn(dir, rel) { try { return JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8')); } catch { return null; } }
function paramMap(spec) {
  const out = {};
  const list = spec && spec.parameters;
  if (Array.isArray(list)) list.forEach(p => { if (p && p.key) out[p.key] = p; });
  else if (list && typeof list === 'object') Object.assign(out, list);
  return out;
}
function optionValues(p) { return (Array.isArray(p.options) ? p.options : []).map(o => (o && typeof o === 'object' ? String(o.value) : String(o))); }

function compareRelease(dir, r, baselineArg) {
  const src = require('./lib/package-source');
  const spec = r.spec;
  let base = null, label = '';
  if (baselineArg) {
    const m = src.materialize(baselineArg, dir);
    base = m.dir; label = m.label;
  } else {
    // Default: the last version of this folder in git that differs from this one.
    const hist = src.versionHistory(dir);
    if (!hist.length) { r.notes.push('release comparison: no earlier version of this folder in git (a new zest, or pass --baseline <folder|.zest|git-ref>)'); return; }
    const head = hist[0];
    if (head.version === spec.version) {
      const atHead = src.fromGit(head.commit, dir);
      if (atHead && packageHash(atHead) !== packageHash(dir)) r.warnings.push(`files changed since the last commit but the version is still ${spec.version}; if ${spec.version} was uploaded anywhere, bump the version (patch for a fix, minor for an added feature)`);
    }
    const prev = hist.find(h => h.version !== spec.version);
    if (!prev) { r.notes.push(`release comparison: git has only version ${spec.version} of this folder`); return; }
    base = src.fromGit(prev.commit, dir); label = `git ${prev.commit.slice(0, 7)}`;
  }
  const old = readJsonIn(base, 'zest.json') || {};
  const err = (m) => r.errors.push(m), warn = (m) => r.warnings.push(m), note = (m) => r.notes.push(m);
  note(`release comparison with ${old.version || '?'} (${label})`);
  if (packageHash(base) === packageHash(dir)) { note('release comparison: the package files are identical to the baseline'); return; }
  if ((old.name || '') !== (spec.name || '')) err(`zest.json name changed from "${old.name}" to "${spec.name}". The picker finds the copies to update by name: a new name uploads a separate item and every existing placement keeps the old one. Keep the name`);
  const nv = semver(spec.version), ov = semver(old.version);
  if (!nv) err(`zest.json version "${spec.version}" is not x.y.z`);
  else if (ov && semverCmp(nv, ov) <= 0) err(`version not bumped: ${spec.version} is not later than ${old.version}. Patch for a fix, minor for an added feature that keeps saved work and submissions readable, major only when saved data needs a migration (and it must still migrate)`);
  else if (ov && nv[0] > ov[0]) note(`major version change (${old.version} -> ${spec.version}): DESIGN.md must describe the migration of saved work and how review.html shows old submissions`);
  const op = paramMap(old), np = paramMap(spec);
  for (const k of Object.keys(op)) {
    if (!np[k]) { warn(`parameter "${k}" was removed; placements that set it keep the value but the new code ignores it. Keep keys; add new ones with defaults`); continue; }
    if (op[k].type !== np[k].type) warn(`parameter "${k}" changed type ${op[k].type} -> ${np[k].type}; values already stored for placements are still the old type`);
    if (op[k].type === 'select') { const gone = optionValues(op[k]).filter(v => !optionValues(np[k]).includes(v)); if (gone.length) warn(`parameter "${k}" lost option(s) ${gone.join(', ')}; a placement set to one of them must still work`); }
    if (JSON.stringify(op[k].default) !== JSON.stringify(np[k].default)) note(`parameter "${k}" default changed ${JSON.stringify(op[k].default)} -> ${JSON.stringify(np[k].default)} (affects placements that never set it)`);
  }
  if ((old.grading || 'none') !== (spec.grading || 'none')) warn(`grading changed ${old.grading || 'none'} -> ${spec.grading || 'none'}; applies to new submissions only, old ones keep their grades. The server warns when the item already has submissions`);
  const oak = old.answerKey ? readJsonIn(base, old.answerKey) : null, nak = spec.answerKey ? readJsonIn(dir, spec.answerKey) : null;
  if (!old.answerKey && spec.answerKey) warn('an answer key was added; review.html must still show submissions made before it existed');
  else if (old.answerKey && !spec.answerKey) warn('the answer key was removed; on replace the server keeps none, so review.html must not need it');
  else if (JSON.stringify(oak) !== JSON.stringify(nak)) warn('the answer key changed; review.html shows old submissions against the new key, so record what the student was given in their artifacts');
  for (const k of ['mainFile', 'reviewFile', 'editorFile', 'assessmentFile']) if ((old[k] || null) !== (spec[k] || null) && (old[k] || spec[k])) warn(`${k} changed ${old[k] || '(none)'} -> ${spec[k] || '(none)'}; links keep working (they go through the item), but check SpeedGrader and the editor after replacing`);
  if (old.assessmentFile && spec.assessmentFile) {
    const oa = readJsonIn(base, old.assessmentFile) || {}, na = readJsonIn(dir, spec.assessmentFile) || {};
    const gone = Object.keys(oa).filter(k => !(k in na));
    if (gone.length) warn(`${spec.assessmentFile} no longer has ${gone.join(', ')}; configs teachers saved with the editor still contain them and must still load`);
  }
  const perm = (x) => JSON.stringify((Array.isArray(x.permissions) ? x.permissions : []).slice().sort());
  if (perm(old) !== perm(spec)) warn(`permissions changed ${perm(old)} -> ${perm(spec)}; on replace each copy keeps the permissions set in the picker, so tick them there`);
  if (JSON.stringify(old.sandbox || null) !== JSON.stringify(spec.sandbox || null)) note('sandbox changed; on replace the server applies the new flags');
}

// --- minimal zip writer (deflate) ---------------------------------------
const CRC_TABLE = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function dosTime(d) { return ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff; }
function dosDate(d) { return (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff; }

function writeZip(files, dir, outFile) {
  const parts = [], central = [];
  let offset = 0;
  const now = new Date();
  for (const f of files) {
    const name = Buffer.from(f.rel, 'utf8');
    const data = fs.readFileSync(f.abs);
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime(now), 10); local.writeUInt16LE(dosDate(now), 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    parts.push(local, name, body);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8); cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(dosTime(now), 12); cd.writeUInt16LE(dosDate(now), 14); cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(body.length, 20);
    cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(name.length, 28); cd.writeUInt16LE(0, 30); cd.writeUInt16LE(0, 32); cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36); cd.writeUInt32LE(0, 38); cd.writeUInt32LE(offset, 42);
    central.push(cd, name);
    offset += local.length + name.length + body.length;
  }
  const cdBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6); end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cdBuf.length, 12); end.writeUInt32LE(offset, 16); end.writeUInt16LE(0, 20);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, Buffer.concat([...parts, cdBuf, end]));
  return fs.statSync(outFile).size;
}

// --- cli -------------------------------------------------------------------
function main() {
  const args = process.argv.slice(2);
  const bi = args.indexOf('--baseline');
  const baselineArg = bi === -1 ? null : args[bi + 1];
  if (bi !== -1 && (!baselineArg || baselineArg.startsWith('--'))) { console.error('--baseline needs a folder, a .zest file or a git ref'); process.exit(2); }
  const flags = new Set(args.filter(a => a.startsWith('--')));
  const targets = args.filter((a, i) => !a.startsWith('--') && !(bi !== -1 && i === bi + 1));
  const config = loadConfig();
  const json = flags.has('--json');
  let dirs = targets.map(t => path.resolve(t));
  if (flags.has('--all') || dirs.length === 0) {
    const base = path.join(ROOT, config.contentDir);
    if (fs.existsSync(base)) dirs = fs.readdirSync(base, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(base, d.name));
    if (dirs.length === 0) { console.error(`usage: zest-build.js <content-dir> [--check] [--json]\n(no directories found under ${config.contentDir}/)`); process.exit(2); }
  }
  let failed = false;
  const results = [];
  for (const dir of dirs) {
    const name = path.basename(dir);
    const r = validate(dir, config);
    if (!flags.has('--no-baseline') && r.spec) {
      try { compareRelease(dir, r, baselineArg); }
      catch (e) { (baselineArg ? r.errors : r.notes).push(`release comparison: ${e.message}`); }
    }
    let out = null;
    if (r.errors.length === 0 && !flags.has('--check')) {
      out = path.join(ROOT, config.outDir, `${name}.zest`);
      r.size = writeZip(r.files, dir, out);
    }
    if (r.errors.length) failed = true;
    results.push({ name, dir, out, ...r, files: r.files.map(f => f.rel) });
    if (!json) {
      console.log(`\n${name}  (${path.relative(process.cwd(), dir) || '.'})`);
      for (const m of r.errors) console.log(`  ERROR    ${m}`);
      for (const m of r.warnings) console.log(`  warning  ${m}`);
      for (const m of r.notes) console.log(`  note     ${m}`);
      if (out) console.log(`  packaged ${path.relative(process.cwd(), out)} (${(r.size / 1024).toFixed(0)} KB, ${r.files.length} files)`);
      else if (r.errors.length) console.log('  FAIL: fix the errors above and run again');
      else console.log('  PASS');
    }
  }
  if (json) console.log(JSON.stringify(results, null, 2));
  process.exit(failed ? 1 : 0);
}

if (require.main === module) main();
module.exports = { validate, writeZip, loadConfig, isDevFile, PERMISSIONS, compareRelease };

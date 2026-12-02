// Get an earlier version of a zest onto disk, from
//   - a directory (used as is),
//   - a .zest or .zip file (unpacked into a temporary directory),
//   - a git ref (the same content folder at that commit, e.g. HEAD~1, a tag, a hash).
// Used by zest-build --baseline and zest-verify --capture-fixtures --from. No dependencies.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

function tmpDir(label) { return fs.mkdtempSync(path.join(os.tmpdir(), `zest-${label}-`)); }

/** Unpack a zip (stored or deflated entries) into dir. Refuses paths that leave dir. */
function unzip(file, dir) {
  const buf = fs.readFileSync(file);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error(`${file} is not a zip`);
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad zip central directory');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    p += 46 + nlen + elen + clen;
    if (name.endsWith('/')) continue;
    const out = path.resolve(dir, name);
    if (!out.startsWith(path.resolve(dir) + path.sep)) throw new Error(`zip entry leaves the folder: ${name}`);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + csize);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, method === 8 ? zlib.inflateRawSync(data) : data);
  }
  // A package zipped with an enclosing folder: use that folder.
  const top = fs.readdirSync(dir);
  if (!fs.existsSync(path.join(dir, 'index.html')) && top.length === 1 && fs.statSync(path.join(dir, top[0])).isDirectory()) return path.join(dir, top[0]);
  return dir;
}

function gitRoot(dir) {
  try { return execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
}

/** The content folder at a git ref, written to a temporary directory; null if git has no such folder. */
function fromGit(ref, contentDir) {
  const root = gitRoot(contentDir);
  if (!root) return null;
  const rel = path.relative(root, path.resolve(contentDir)).split(path.sep).join('/');
  let list;
  try { list = execFileSync('git', ['-C', root, 'ls-tree', '-r', '--name-only', ref, '--', rel + '/'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean); }
  catch { return null; }
  if (!list.length) return null;
  const dir = path.join(tmpDir('git'), path.basename(contentDir));
  for (const f of list) {
    const out = path.join(dir, f.slice(rel.length + 1));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, execFileSync('git', ['-C', root, 'show', `${ref}:${f}`], { maxBuffer: 200 * 1024 * 1024 }));
  }
  return dir;
}

/** Commits (newest first) that changed the folder's zest.json, with the version each one had. */
function versionHistory(contentDir) {
  const root = gitRoot(contentDir);
  if (!root) return [];
  const rel = path.relative(root, path.resolve(contentDir)).split(path.sep).join('/');
  let commits;
  try { commits = execFileSync('git', ['-C', root, 'log', '--format=%H', '--', `${rel}/zest.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean); }
  catch { return []; }
  const out = [];
  for (const c of commits) {
    try { const spec = JSON.parse(execFileSync('git', ['-C', root, 'show', `${c}:${rel}/zest.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); out.push({ commit: c, version: spec.version || null, name: spec.name || null }); }
    catch { /* zest.json unreadable at that commit */ }
  }
  return out;
}

/**
 * Materialize source for contentDir. Returns { dir, label } or throws.
 * source: a directory, a .zest/.zip file or a git ref.
 */
function materialize(source, contentDir) {
  if (fs.existsSync(source) && fs.statSync(source).isDirectory()) return { dir: path.resolve(source), label: source };
  if (fs.existsSync(source) && /\.(zest|zip)$/i.test(source)) return { dir: unzip(source, tmpDir('zip')), label: path.basename(source) };
  const dir = fromGit(source, contentDir);
  if (dir) return { dir, label: `git ${source}` };
  throw new Error(`"${source}" is not a folder, a .zest file or a git ref that has ${path.basename(contentDir)}/`);
}

module.exports = { materialize, unzip, fromGit, versionHistory, gitRoot };

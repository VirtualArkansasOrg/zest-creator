#!/usr/bin/env node
// A small static server for trying and testing zests without a Zest server.
// No dependencies.
//
//   node scripts/zest-serve.js                      every directory under content/ and examples/
//   node scripts/zest-serve.js content/my-quiz      just that one
//   node scripts/zest-serve.js --port 8791 ...      default port 8790
//
// It serves
//   /content/<slug>/...        the package files (as the server does; development files such as
//                              DESIGN.md and verify/ answer 404, the answer key answers 403)
//   /public/zest-bridge.js     the vendored bridge (harness/zest-bridge.js)
//   /harness/...               embed.html, review.html, editor.html: stand-ins for the
//                              Zest wrapper pages (?zest=<slug>, options in each file's header)
//   /__zest/<slug>/manifest    zest.json, the answer key and the default assessment config,
//                              read by the harness pages the way the server reads them
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { loadConfig, isDevFile } = require('./zest-build');

const ROOT = path.resolve(__dirname, '..');
const HARNESS = path.join(ROOT, 'harness');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };

function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }

function defaultDirs() {
  const config = loadConfig();
  const out = [];
  for (const base of [path.join(ROOT, config.contentDir), path.join(ROOT, 'examples')]) {
    if (!fs.existsSync(base)) continue;
    for (const d of fs.readdirSync(base, { withFileTypes: true })) if (d.isDirectory()) out.push(path.join(base, d.name));
  }
  return out;
}

function manifest(dir) {
  const spec = readJson(path.join(dir, 'zest.json')) || {};
  const safe = (p) => typeof p === 'string' && !p.includes('..') && !path.isAbsolute(p);
  return {
    spec,
    answerKey: spec.answerKey && safe(spec.answerKey) ? readJson(path.join(dir, spec.answerKey)) : null,
    assessmentConfig: spec.assessmentFile && safe(spec.assessmentFile) ? readJson(path.join(dir, spec.assessmentFile)) : null,
    // The server finds review.html and editor.html at upload when zest.json does not name them.
    reviewFile: spec.reviewFile || (fs.existsSync(path.join(dir, 'review.html')) ? 'review.html' : null),
    editorFile: spec.editorFile || (fs.existsSync(path.join(dir, 'editor.html')) ? 'editor.html' : null),
  };
}

/**
 * Start the server. dirs: content directories, each mounted at /content/<basename>/.
 * onRequest(url) is called for every request (zest-verify counts them).
 * Resolves with { server, url, port, slugs, close }.
 */
function start({ dirs, port = 8790, host = '127.0.0.1', onRequest } = {}) {
  const mounts = new Map();
  for (const d of dirs) mounts.set(path.basename(d), path.resolve(d));
  const server = http.createServer((req, res) => {
    let u;
    try { u = decodeURIComponent(req.url.split('?')[0]); } catch { u = '/'; }
    if (onRequest) onRequest(req.url);
    const send = (code, body, type) => { res.writeHead(code, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(body); };
    const file = (f) => {
      if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return send(404, 'not found');
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
    };
    if (u.split('/').includes('..')) return send(400, 'bad path');
    if (u === '/favicon.ico') return send(204, '');
    if (u === '/public/zest-bridge.js' || u === '/public/zipembed-bridge.js') return file(path.join(HARNESS, 'zest-bridge.js'));
    if (u.startsWith('/harness/')) return file(path.join(HARNESS, u.slice('/harness/'.length)));
    let m = /^\/__zest\/([^/]+)\/manifest$/.exec(u);
    if (m) {
      if (!mounts.has(m[1])) return send(404, 'unknown zest');
      return send(200, JSON.stringify(manifest(mounts.get(m[1]))), TYPES['.json']);
    }
    m = /^\/content\/([^/]+)(\/.*)?$/.exec(u);
    if (m && mounts.has(m[1])) {
      const dir = mounts.get(m[1]);
      let rel = (m[2] || '/').slice(1);
      if (rel === '' || rel.endsWith('/')) rel += 'index.html';
      const spec = readJson(path.join(dir, 'zest.json')) || {};
      // The server moves the answer key into .secure/, which answers 403.
      if (rel.startsWith('.secure/') || (spec.answerKey && rel === spec.answerKey)) return send(403, 'forbidden');
      if (isDevFile(rel, fs.existsSync(path.join(dir, 'src'))) || rel.split('/').some(p => p.startsWith('.'))) return send(404, 'not part of the package');
      return file(path.join(dir, rel));
    }
    if (u === '/') {
      const rows = [...mounts.keys()].map(s => `<li><b>${s}</b>: <a href="/content/${s}/">preview</a> · <a href="/harness/embed.html?zest=${s}">embed harness</a> · <a href="/harness/review.html?zest=${s}">review harness</a>${fs.existsSync(path.join(mounts.get(s), 'review.html')) ? ` · <a href="/content/${s}/review.html">review preview</a>` : ''}${(readJson(path.join(mounts.get(s), 'zest.json')) || {}).editorFile ? ` · <a href="/harness/editor.html?zest=${s}">editor harness</a>` : ''}</li>`).join('');
      return send(200, `<!DOCTYPE html><meta charset="utf-8"><title>zest-serve</title><body style="font-family:system-ui;padding:20px"><h1>zest-serve</h1><ul>${rows}</ul><p>Harness options are listed at the top of harness/embed.html.</p>`, TYPES['.html']);
    }
    return send(404, 'not found');
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const p = server.address().port;
      resolve({ server, port: p, url: `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${p}`, slugs: [...mounts.keys()], close: () => new Promise(r => server.close(r)) });
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const pi = args.indexOf('--port');
  const port = pi === -1 ? 8790 : Number(args[pi + 1]);
  const dirs = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--port').map(a => path.resolve(a));
  const list = dirs.length ? dirs : defaultDirs();
  for (const d of list) if (!fs.existsSync(path.join(d, 'index.html'))) { console.error(`${d} has no index.html`); process.exit(2); }
  let s;
  try { s = await start({ dirs: list, port }); }
  catch (e) { console.error(`could not listen on port ${port}: ${e.message} (try --port 8791)`); process.exit(1); }
  console.log(`zest-serve on ${s.url}  (Ctrl+C to stop)\n`);
  for (const slug of s.slugs) {
    console.log(`${slug}`);
    console.log(`  preview          ${s.url}/content/${slug}/`);
    console.log(`  embed harness    ${s.url}/harness/embed.html?zest=${slug}`);
    console.log(`  review harness   ${s.url}/harness/review.html?zest=${slug}   (shows the last harness submission)`);
  }
}

if (require.main === module) main();
module.exports = { start, defaultDirs, manifest };

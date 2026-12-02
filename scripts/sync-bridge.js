#!/usr/bin/env node
// Keeps harness/zest-bridge.js, the copy of the Zest bridge that zest-serve
// and zest-verify serve at /public/zest-bridge.js, in step with zest-server.
//
//   node scripts/sync-bridge.js --from <zest-server checkout>          refresh the copy
//   node scripts/sync-bridge.js --check                                the copy is unedited
//   node scripts/sync-bridge.js --check --from <zest-server checkout>  ... and matches that checkout
//
// The copy starts with a header naming the server version and commit it came
// from and the sha256 of the original file; --check recomputes that hash so a
// hand edit is caught even without a server checkout. Exit 1 on a mismatch.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DEST = path.join(ROOT, 'harness', 'zest-bridge.js');
const args = process.argv.slice(2);
const check = args.includes('--check');
const fromIdx = args.indexOf('--from');
const from = fromIdx === -1 ? null : path.resolve(args[fromIdx + 1] || '');

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const HEADER_END = ' */\n';

function split(text) {
  const m = /^\/\* zest-creator vendored copy[\s\S]*?sha256: ([0-9a-f]{64})\n \*\/\n/.exec(text);
  if (!m) return null;
  return { hash: m[1], body: text.slice(m[0].length), header: m[0] };
}

function sourceInfo(dir) {
  const file = path.join(dir, 'public', 'zest-bridge.js');
  if (!fs.existsSync(file)) { console.error(`no public/zest-bridge.js in ${dir}`); process.exit(2); }
  let version = '?', commit = '?';
  try { version = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version; } catch { /* unknown */ }
  try { commit = execFileSync('git', ['-C', dir, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* not a git checkout */ }
  const body = fs.readFileSync(file);
  const bridge = (/version:\s*'([^']+)'/.exec(body.toString('utf8')) || [])[1] || '?';
  return { body, version, commit, bridge };
}

if (check) {
  if (!fs.existsSync(DEST)) { console.error('harness/zest-bridge.js is missing; run: node scripts/sync-bridge.js --from <zest-server checkout>'); process.exit(1); }
  const parts = split(fs.readFileSync(DEST, 'utf8'));
  if (!parts) { console.error('harness/zest-bridge.js has no vendored-copy header; refresh it with --from'); process.exit(1); }
  if (sha(Buffer.from(parts.body, 'utf8')) !== parts.hash) { console.error('harness/zest-bridge.js was edited by hand (its hash no longer matches the header); refresh it with --from'); process.exit(1); }
  if (from) {
    const src = sourceInfo(from);
    if (sha(src.body) !== parts.hash) { console.error(`harness/zest-bridge.js differs from ${from}/public/zest-bridge.js (server ${src.version}, ${src.commit}); run: node scripts/sync-bridge.js --from ${from}`); process.exit(1); }
    console.log(`harness/zest-bridge.js matches ${from} (server ${src.version}, ${src.commit})`);
  } else {
    console.log('harness/zest-bridge.js is an unedited vendored copy (' + (/Source: ([^\n]*)/.exec(parts.header) || ['', ''])[1] + ')');
  }
  process.exit(0);
}

if (!from) { console.error('usage: sync-bridge.js --from <zest-server checkout> | --check [--from <checkout>]'); process.exit(2); }
const src = sourceInfo(from);
const header = '/* zest-creator vendored copy of zest-server public/zest-bridge.js (MIT, Virtual Arkansas).\n' +
  ` * Source: zest-server ${src.version}, commit ${src.commit}, bridge ${src.bridge}.\n` +
  ' * Served by scripts/zest-serve.js and zest-verify.js at /public/zest-bridge.js. Do not edit;\n' +
  ' * refresh with: node scripts/sync-bridge.js --from <zest-server checkout>\n' +
  ` * sha256: ${sha(src.body)}\n` + HEADER_END;
fs.mkdirSync(path.dirname(DEST), { recursive: true });
fs.writeFileSync(DEST, header + src.body.toString('utf8'));
console.log(`wrote harness/zest-bridge.js from zest-server ${src.version} (${src.commit}), bridge ${src.bridge}`);

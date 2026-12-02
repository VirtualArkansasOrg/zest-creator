// Report writers for zest-verify: report.json, report.md, CANVAS-CHECKLIST.md,
// and a small PNG comparison for --update-screenshots baselines. No dependencies.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// What a headless run cannot prove; repeated in every report.
const HEADLESS_LIMITS = [
  'Keys Chrome keeps for itself in a real window (Ctrl+T/W/N/Tab, Ctrl+PageUp/PageDown, Ctrl+1-9, Ctrl+Shift+T and others) reach the page in headless Chromium, so a passing shortcut test does not mean a student can use that key.',
  'The real Canvas launch: LTI login, the picker settings, Canvas\'s own iframe (it must also allow fullscreen), the gradebook and SpeedGrader.',
  'The real Zest server: upload checks, the answer key moved to .secure/, state stored in the database across devices (only with --server, and then without Canvas).',
  'Chromebook speed, touch screens and on-screen keyboards, slow or dropped school networks, screen readers and zoom.',
];

function rel(from, p) { return path.relative(from, p).split(path.sep).join('/'); }

function writeMarkdown(r, dir) {
  const L = [];
  const icon = (s) => s === 'pass' ? 'PASS' : s === 'fail' ? 'FAIL' : s === 'warn' ? 'WARN' : 'SKIP';
  L.push(`# zest-verify: ${r.name}`, '');
  L.push(`- Result: **${r.result.toUpperCase()}** (${r.counts.pass} passed, ${r.counts.fail} failed, ${r.counts.warn} warnings, ${r.counts.skip} skipped)`);
  L.push(`- Zest: \`${r.dir}\` (${r.spec.name || '?'} ${r.spec.version || ''}, grading ${r.spec.grading || 'none'})`);
  L.push(`- Plan: ${r.plan ? '`verify/plan.json`' : 'none (standard checks only)'}; viewports ${r.viewports.map(v => v.join('x')).join(', ')}`);
  L.push(`- Browser: ${r.browser}; bridge: ${r.bridge}`);
  L.push(`- Took ${(r.ms / 1000).toFixed(1)} s on ${r.startedAt}`, '');
  const failed = r.checks.filter(c => c.status === 'fail');
  if (failed.length) {
    L.push('## Failures', '');
    for (const c of failed) L.push(`- **${c.group} / ${c.name}**: ${c.detail || ''}`);
    L.push('');
  }
  const warned = r.checks.filter(c => c.status === 'warn');
  if (warned.length) {
    L.push('## Warnings', '');
    for (const c of warned) L.push(`- ${c.group} / ${c.name}: ${c.detail || ''}`);
    L.push('');
  }
  L.push('## All checks', '', '| | Group | Check | Detail |', '|---|---|---|---|');
  for (const c of r.checks) L.push(`| ${icon(c.status)} | ${c.group} | ${c.name.replace(/\|/g, '\\|')} | ${String(c.detail || '').replace(/\|/g, '\\|').replace(/\n/g, ' ').slice(0, 300)} |`);
  L.push('', '## Screenshots', '', 'Look at every one (rubric in `/zest-verify`).', '');
  for (const s of r.screenshots) L.push(`- \`${s.file}\`: ${s.what}${s.changed !== undefined ? ` (vs baseline: ${s.changed})` : ''}`);
  L.push('', '## Timing', '');
  for (const t of r.timing) L.push(`- ${t.group}: ${(t.ms / 1000).toFixed(1)} s`);
  L.push('', '## What this run cannot prove', '');
  for (const x of HEADLESS_LIMITS) L.push(`- ${x}`);
  L.push('', 'Finish with the human checks in `CANVAS-CHECKLIST.md`.', '');
  fs.writeFileSync(path.join(dir, 'report.md'), L.join('\n'));
}

function writeCanvasChecklist(r, dir) {
  const spec = r.spec || {};
  const perms = Array.isArray(spec.permissions) ? spec.permissions : [];
  const params = Array.isArray(spec.parameters) ? spec.parameters : [];
  const graded = spec.grading === 'auto' || spec.grading === 'teacher';
  const L = [];
  L.push(`# Canvas checklist: ${spec.name || r.name} ${spec.version || ''}`, '');
  L.push('zest-verify checked this package in headless Chromium with stand-ins for the Zest wrapper. These checks need a person, a real Canvas test course and, ideally, a student Chromebook. Tick each one before assigning the activity.', '');
  L.push('## Upload', '');
  L.push(`- [ ] \`node scripts/zest-build.js ${r.dir}\` packaged \`dist/${r.name}.zest\` with no errors.`);
  L.push('- [ ] In a test course, edit a page or assignment, open the Zest button in the Rich Content Editor and upload the `.zest`.');
  L.push(`- [ ] Choose **${graded ? 'Interactive' : 'Interactive or Static'}**${graded ? ' (graded content needs it)' : ''}.`);
  if (perms.includes('fullscreen')) L.push('- [ ] Under permissions, **Fullscreen** is ticked (the package asks for it; an older placement may need it ticked by hand).');
  for (const p of perms.filter(p => p !== 'fullscreen')) L.push(`- [ ] Under permissions, **${p}** is ticked and you know why the activity needs it.`);
  if (params.length) {
    L.push('- [ ] Placement settings: check each value, or leave the default:');
    for (const p of params) L.push(`  - \`${p.key}\` (${p.label || p.type}): default \`${JSON.stringify(p.default)}\``);
  }
  if (spec.editorFile) L.push('- [ ] Open the settings editor from the picker, change one setting, save, and confirm a student launch uses it.');
  if (graded) L.push('- [ ] For an assignment: submission type External Tool, Zest, this content; points possible set.');
  L.push('', '## As a student (Student View, or a test student on a Chromebook)', '');
  L.push('- [ ] The activity opens with no preview banner and no error; the text is readable and nothing is cut off at the Chromebook screen size.');
  for (const pth of r.pathsRun) L.push(`- [ ] Do the "${pth}" path by hand, the way a student would, start to finish.`);
  if (r.usesState) L.push('- [ ] Leave halfway (close the tab), reopen the assignment from Canvas: the work is still there.');
  if (perms.includes('fullscreen')) L.push('- [ ] Full screen works from the activity\'s own button and from the Zest Fullscreen strip at the bottom; Esc leaves it.');
  if (r.chromeKeys.length) L.push(`- [ ] These shortcuts work in a real Chrome window (Chrome may keep them): ${r.chromeKeys.map(k => '`' + k + '`').join(', ')}.`);
  else L.push('- [ ] Any keyboard shortcuts the activity teaches work in a real Chrome window (F-keys on a Chromebook are Search + the top-row key).');
  if (graded) L.push('- [ ] Submit. The activity says it was submitted, and does not offer to resubmit the same answers as if it failed.');
  L.push('', '## As the teacher', '');
  if (spec.grading === 'auto') L.push('- [ ] The gradebook shows the score (scaled to the assignment\'s points).');
  if (spec.grading === 'teacher') L.push('- [ ] The gradebook shows the submission as needing grading.');
  if (graded) L.push('- [ ] SpeedGrader shows the review page with the student\'s real work (not the student view and not the sample), and the student\'s name.');
  if (graded) L.push('- [ ] A second attempt: as the student, start again (Zest\'s "Start a new attempt" bar or the activity\'s own control) and submit; SpeedGrader shows the newest attempt and the gradebook updates.');
  L.push('', `Generated by zest-verify from zest.json and verify/plan.json on ${r.startedAt}.`, '');
  fs.writeFileSync(path.join(dir, 'CANVAS-CHECKLIST.md'), L.join('\n'));
}

// --- PNG comparison (8-bit, non-interlaced, as Chromium writes them) --------
function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let off = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), kind = buf.toString('ascii', off + 4, off + 8), data = buf.subarray(off + 8, off + 8 + len);
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12]; }
    else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    off += 12 + len;
  }
  const bpp = { 2: 3, 6: 4, 0: 1, 4: 2 }[type];
  if (depth !== 8 || !bpp || interlace) throw new Error('unsupported PNG format');
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = y * stride, prev = row - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[row + x - bpp] : 0, b = y ? out[prev + x] : 0, c = y && x >= bpp ? out[prev + x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[row + x] = v & 255;
    }
  }
  return { w, h, bpp, data: out };
}

/** Share of pixels that differ by more than a little, as text. */
function comparePng(a, b) {
  try {
    const x = decodePng(fs.readFileSync(a)), y = decodePng(fs.readFileSync(b));
    if (x.w !== y.w || x.h !== y.h) return `size changed ${y.w}x${y.h} -> ${x.w}x${x.h}`;
    let diff = 0;
    const n = x.w * x.h;
    for (let i = 0; i < n; i++) {
      let d = 0;
      for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(x.data[i * x.bpp + k] - y.data[i * y.bpp + k]));
      if (d > 24) diff++;
    }
    return diff === 0 ? 'unchanged' : `${(100 * diff / n).toFixed(2)}% of pixels changed`;
  } catch (e) { return 'could not compare: ' + e.message; }
}

module.exports = { writeMarkdown, writeCanvasChecklist, comparePng, HEADLESS_LIMITS, rel };

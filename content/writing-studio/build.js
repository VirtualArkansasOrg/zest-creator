// Assemble index.html and review.html from src/ (node build.js). Inlines the
// shared core, the package's default config (for preview) and the generated
// review sample; then checks that every inline script parses as ES5 (with
// acorn when it can be required, e.g. NODE_PATH=<dir with acorn>).
'use strict';
var fs = require('fs'), path = require('path');
var DIR = __dirname, SRC = path.join(DIR, 'src');
function rd(f) { return fs.readFileSync(path.join(SRC, f), 'utf8'); }
function indent(s, n) { var p = new Array(n + 1).join(' '); return s.split('\n').map(function (l) { return l ? p + l : l; }).join('\n'); }
function safeJson(v) { var LS = new RegExp(String.fromCharCode(0x2028), 'g'), PS = new RegExp(String.fromCharCode(0x2029), 'g'); return JSON.stringify(v).replace(/</g, '\\u003c').replace(LS, '\\u2028').replace(PS, '\\u2029'); }
var core = rd('core.js').replace(/\nif \(typeof module[^\n]*\n?$/, '\n').trim();
var cfg = JSON.parse(fs.readFileSync(path.join(DIR, 'assessment.json'), 'utf8'));
var acorn = null; try { acorn = require('acorn'); } catch (e) { acorn = null; }
function build(tpl, app, out, extra) {
  var t = rd(tpl);
  t = t.replace('      /*@CORE@*/', function () { return indent(core, 6); });
  if (app) t = t.replace('      /*@APP@*/', function () { return rd(app).replace(/\s+$/, ''); });
  Object.keys(extra).forEach(function (k) { t = t.replace('/*@' + k + '@*/', function () { return extra[k]; }); });
  if (/\/\*@[A-Z]+@\*\//.test(t)) throw new Error(out + ': a placeholder was not filled');
  fs.writeFileSync(path.join(DIR, out), t);
  var re = /<script>([\s\S]*?)<\/script>/g, m, n = 0;
  while ((m = re.exec(t))) {
    if (acorn) acorn.parse(m[1], { ecmaVersion: 5 });
    else { new Function(m[1]); if (/(^|[^\w$.])(let|const|class)\s|=>|`/.test(m[1].replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\/\/[^\n]*/g, "''"))) throw new Error(out + ': ES2015 syntax found'); }
    n++;
  }
  console.log(out + ': ' + (t.length / 1024).toFixed(0) + ' KB, ' + n + ' inline script(s) parse as ' + (acorn ? 'ES5 (acorn)' : 'JavaScript (no acorn: rough ES5 check)'));
}
build('index.tpl.html', 'app.js', 'index.html', { DEFAULTCFG: safeJson(cfg) });
build('editor.tpl.html', null, 'editor.html', { DEFAULTCFG: safeJson(cfg) });
build('review.tpl.html', 'review-app.js', 'review.html', { SAMPLE: safeJson(require('./tests/sample.js').sample()) });

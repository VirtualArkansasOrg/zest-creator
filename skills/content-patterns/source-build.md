# Building a Big Zest From Sources (optional)

A zest must ship as inline HTML with ES5 code. For a large one (thousands of lines, a model shared by index.html and review.html), keep sources in `src/` and assemble the shipped files with a small script. `src/`, `build.js` (next to it) and `package.json` are development files: zest-build leaves them out of the package, says the built files must be current, warns when `src/` is newer, and never runs the build itself.

```
content/<slug>/
  src/index.tpl.html     the page with placeholders: /*@CORE@*/, /*@APP@*/
  src/review.tpl.html
  src/core.js            the model, grading and replay, shared by both pages
  src/app.js             the student UI
  src/review-app.js      the review UI
  build.js               writes index.html and review.html
  index.html, review.html (built, committed, shipped)
```

```javascript
// build.js (Node; run with node build.js)
'use strict';
var fs = require('fs'), path = require('path');
var SRC = path.join(__dirname, 'src');
function rd(f) { return fs.readFileSync(path.join(SRC, f), 'utf8'); }
function build(tpl, app, out) {
  var t = rd(tpl).replace('/*@CORE@*/', function () { return rd('core.js'); }).replace('/*@APP@*/', function () { return rd(app); });
  fs.writeFileSync(path.join(__dirname, out), t);
  // ES5 check of every inline script (acorn as a dev dependency, if you use it):
  // var acorn = require('acorn'), re = /<script>([\s\S]*?)<\/script>/g, m; while ((m = re.exec(t))) acorn.parse(m[1], { ecmaVersion: 5 });
}
build('index.tpl.html', 'app.js', 'index.html');
build('review.tpl.html', 'review-app.js', 'review.html');
```

- Use `function () { return ... }` as the replacement so `$` in the code is not treated as a pattern.
- Unit-test `core.js` in Node; run zest-verify on the **built** files.
- Rebuild before every verify and before packaging.

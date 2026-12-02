# Checklist Grading Tied to Standards

Auto-grading as a visible checklist: each row is one thing the student must show, tied to a standard, with points and a hint. Students see it update live (a teacher setting can hide it); the same rows go to the gradebook score and to SpeedGrader.

```javascript
var CHECKS = [
  { id: 'sum', label: 'Total uses SUM', std: '2.3.2', pts: 2, hint: 'Type =SUM( and select the amounts.', test: function (m) { return usesSum(m, 'Total'); } },
  { id: 'bold', label: 'Header row is bold', std: '2.3.1', pts: 1, hint: 'Select row 1 and press Ctrl+B.', test: function (m) { return rowBold(m, 0); } }
];
function grade(model) {
  var out = { checks: [], earned: 0, total: 0 }, i, c, pass;
  for (i = 0; i < CHECKS.length; i++) {
    c = CHECKS[i]; pass = false;
    try { pass = !!c.test(model); } catch (e) { pass = false; }   // a check never breaks the page
    out.total += c.pts; if (pass) out.earned += c.pts;
    out.checks.push({ id: c.id, label: c.label, std: c.std, pts: c.pts, pass: pass, hint: c.hint });
  }
  return out;
}
// Score sent: scaled to the teacher's maxScore parameter (0 = checklist total)
function scaled(g, maxScore) { var max = maxScore > 0 ? maxScore : g.total; return { score: Math.round(g.earned / g.total * max * 100) / 100, max: max }; }
```

- **Stable ids**: tests (`checklistFailing`) and old submissions refer to them; never reuse an id for a different check.
- **Find things by meaning**, not fixed positions (a label "Total", a header), so inserting a row or a different but valid layout still grades fairly. Be lenient where fair (case, spacing, equivalent forms) and say so in DESIGN.md.
- **Hints say what to do**, not what is wrong.
- Put `checks`, `earned` and `total` in the artifacts; review shows them as submitted and **never re-grades** an old submission with new rules.
- Write a single-fault path for each row that carries points (verification skill).
- Show the score next to the checklist the way it is computed; the submit button can say "Click again to submit (7/10)".

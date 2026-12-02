# Examples

Working zests to read, copy from and test against. Each has `verify/plan.json`, path scripts and compatibility fixtures, so `node scripts/zest-verify.js examples/<name>` runs it end to end (CI does this on every push).

| Folder | What it shows |
|---|---|
| `grade-test` | The smallest auto-graded quiz: radio buttons, saved progress, `submitScore`, a review table. Reference example from the Zest server. |
| `plant-growth-lab` | A teacher-graded, multi-phase lab with a simulation, an SVG chart and `submitWork`. Reference example from the Zest server. |
| `launch-lab` | Projectile motion: predict an angle, launch, practice shots; parameters with a reachability check, canvas animation, preview mode, a review field of every shot. Shown at VLLA 2026. |
| `graph-match` | Function transformations game: sliders and a draggable point, a settings editor (`editor.html` + `assessment.json`) and a select parameter. Shown at VLLA 2026. |
| `sketch-label` | Label a plant cell by drawing: pen, arrows, labels, undo; teacher-graded with a stroke-by-stroke replay in SpeedGrader. Shown at VLLA 2026. |
| `escape-the-archive` | A U.S. History escape room: four different locks, hints that cost points, an optional timer, and an answer key read only by `review.html`. Shown at VLLA 2026. |
| `launch-lab-recorded` | The unedited output of a recorded `/zest-new` run (see its NOTES.md), simpler than `launch-lab`. Shown at VLLA 2026. |

`PROMPT.md` and `NOTES.md` record how each was asked for and made; like `verify/`, they are not packaged.

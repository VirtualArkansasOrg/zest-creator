# DESIGN: Writing Studio

Written with `verify/plan.json` before any code (`/zest-new`). Not packaged.

## New or update

- [x] New zest: nothing in `content/` or `examples/` is called "Writing Studio" or is an essay-process tool (closest: keyboarding-practice, letter-lab in the ITB project, both different activities). Requested by Kyle (Virtual Arkansas); not in Canvas yet.
- [ ] Update.

## Purpose and standards

Students write an essay through a staged process (brainstorm, outline, draft, revise, reflect) in a focused writing app. The teacher grades it with their own rubric in SpeedGrader and gets **process evidence**: a keystroke-level replay, a paste log, and plain-English "worth a conversation" flags with oral check-in questions drawn from the student's own essay.

What it is honest about (in the student text, the teacher notes and this design): a browser activity **cannot prove or fully prevent AI use**. A student can retype AI text from a phone. The zest makes copying-in hard, makes retyping visible, and leaves evidence. It never computes an "AI score", never calls an AI or detector, and makes no network calls (only the bridge's own messages to the Zest wrapper).

Standards: the activity is the writing process itself; the teacher's rubric carries the standards. It gives evidence for (Common Core ELA, Writing, Grades 9-10 and 11-12, corestandards.org):
- W.9-10.5 / W.11-12.5: "Develop and strengthen writing as needed by planning, revising, editing, rewriting, or trying a new approach, focusing on addressing what is most significant for a specific purpose and audience."
- W.9-10.10 / W.11-12.10: "Write routinely over extended time frames (time for research, reflection, and revision) and shorter time frames (a single sitting or a day or two) for a range of tasks, purposes, and audiences."
(Arkansas ELA standards adopt the same writing-process strand; the teacher's rubric names the exact codes.)

## Audience and devices

Grades 9-12 English. Chromebook 1366x768 and 1024x680 first, keyboard and touch keyboard (composition input counts as typing), full screen (`"permissions": ["fullscreen"]`). Plain language at about grade 8 reading level for all student text. Spellcheck on (browser). No timers, no time pressure; the teacher's time guidance is shown as text only.

## Student task

1. **First open**: a "Before you start: what's recorded" panel (plain, for teens): keystroke timing, pastes and their size, when you leave the page, all drafts; why (your teacher sees your process); what it isn't (not an AI detector; nothing goes anywhere except your teacher via Canvas). Button "I understand, start writing". A "What's recorded" link in the header reopens it any time. Optional checkbox: "I use dictation or another assistive tool" (recorded, shown to the teacher as a student report).
2. **Header**: title, save status, What's recorded, Full screen, Submit (two clicks). **Stage stepper** under it: Brainstorm, Outline, Draft, Revise, Reflect (only enabled stages), each with a done dot. Students move freely back and forth.
3. **Prompt panel** (collapsible, open on first visit): the teacher's title and instructions (plain text with blank-line paragraphs, `- ` bullets and `**bold**`, rendered safely), time guidance, and the provided sources (each collapsible). Quoting from a provided source is recorded as "quoted from a source", not as an outside paste.
4. **Stages**
   - **Brainstorm: a sticky-note board** (a wrapping grid, top-left to bottom-right is the order; usable on a touch screen). "+ Add a note", or Enter in a note to start the next one (Shift+Enter for a new line). Each note: a **kind** chip (menu with one-line hints; keyboard: arrows/Enter/Esc), a **Source** chip (a teacher source, one of "My sources", or a new one; quote/paraphrase marker), a **Goes with** menu (link to another note, e.g. evidence to its reason), Delete (two clicks unless empty), and a drag handle. Reorder by dragging the handle (pointer events: mouse and touch) or Alt+arrow keys in a note (or arrow keys on the handle). A legend bar shows every kind with its count (click to highlight only those), "Edit kinds" (rename, recolour, add a kind with a role; if the teacher allows), "My sources" (title/author and URL or page, typed text only, never fetched) and "Group by kind" (re-orders the notes into columns per kind; recorded as a move). A gentle **structure check** under the legend lists what is missing ("Reason 2 has no evidence yet.", "1 statistic has no source yet.", "No “Other side” note yet...").
   - **Kinds and roles.** Students see friendly kinds; each maps to a hidden structure role used by the structure check, "Suggest an order" and the review. Presets (teacher picks one; default Argument):
     - Argument: Hook idea→Hook, My claim→Claim/Thesis, Reason→Reason, Interesting quote / Useful statistic / Example or story / Fact→Evidence (shades of blue, each with its own icon), Good insight→Explanation, Other side→Counterargument, My answer to the other side→Rebuttal, Wrap-up idea→Conclusion, Question to look up→none ("still to research").
     - Informative: Hook idea, Main idea (thesis), Subtopic (section), Interesting quote / Useful statistic / Fact / Example (support), Good insight (explanation), Wrap-up, Question to look up.
     - Literary analysis: Hook idea, My claim, Point, Quote from the text (support; prompts for a page or line), Good insight and Connection (analysis), Wrap-up.
     - Narrative: Opening, Character, Setting, Conflict, Event, Climax, Resolution, Reflection, Sensory detail and Dialogue idea (details nested under the nearest Event or Setting).
     - Plain colours: six colours, no roles (no structure check, no suggestion).
     Colours come from a fixed 13-colour palette of light backgrounds under dark text (≥ 4.5:1, unit-tested) with a darker edge; the text label is always shown, so colour is never the only cue. Renamed kinds keep their role; a student-added kind asks for a role or none. Hints are fixed per preset (not teacher-editable).
   - **Outline: the same notes as an ordered, nested list.** The first visit builds it from the notes in board order (level 1); notes added later are appended with a "new" badge (cleared when the item is edited or moved). Each item keeps its note's id, kind colour (left border) and kind + source chip. Reorder by dragging the handle or Alt+Up/Down (and ↑/↓ buttons); indent/outdent with Tab/Shift+Tab or the → / ← buttons (3 levels; an item can be at most one level deeper than the one above). Enter adds an item below, Backspace in an empty item deletes it; "+ Add an item"; delete with two clicks. The thesis is a separate box above the list. **"Suggest an order"** (opt-in, preview with Accept/Cancel) arranges the items into the preset's skeleton: Introduction (hooks, claim) → one section per Reason with its linked (or nearest-preceding) evidence nested under it and Good insight notes linked to that evidence one level deeper → Other side with its answer → Conclusion → Unplaced; empty sections are placeholder headings ("Add a reason") that are not saved as text. The claim note fills an empty thesis. Accepting is one recorded event (a move, never typing or pasting).
   - Draft: the essay editor (plain text, paragraphs; spellcheck; Undo/Redo by Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z and buttons), with a collapsible read-only "Your outline" panel above it showing the thesis, the nested outline with role labels and source chips.
   - Revise: starts as a copy of the draft the first time it is opened after the draft has words (before that the box says "Write your draft first"). The final essay is the Revise text, or the Draft while Revise is empty or turned off.
   - Reflect: 2-3 teacher questions, one box each.
5. **Under the editor**: word count and goal ("312 words · goal 200-800"), the paste meter when the mode is limit or allow and the meter is on: "Pasted: 312 characters (6% of your writing) · limit 10%". A refused paste shows an in-page message next to the editor.
6. **Checklist** (right column; below 1100 px a collapsible card): completion items only, with what is missing. Submit's first click shows "Click again to submit (4 of 6 done)"; incomplete work can still be submitted (the teacher decides).
7. Takes 1-3 class periods; work saves continuously.

## Paste and insert rules (Kyle's decisions)

| Mode | Outside paste / drop | Meter |
|---|---|---|
| `block` | refused: "Pasting from outside is turned off for this essay; type your own words." Recorded as an attempt. Drops refused. | hidden |
| `limit` (default) | accepted while total pasted ≤ the limit (default 10% of your writing, optional character cap); a paste that would go over is refused with a friendly message and recorded as an attempt | shown |
| `allow` | accepted and recorded | shown |

- **Paste accounting** (one definition everywhere): `pasted` = total characters ever pasted or dropped from outside (cumulative, never goes down: deleting or typing over pasted text does not reduce it). `typed` = total characters ever inserted by keystrokes (including touch-keyboard composition of a word, not counting deletions). **Share = pasted ÷ (pasted + typed).** A paste of n characters is allowed in limit mode when `(pasted + n) ÷ (pasted + n + typed) ≤ limitPercent` and, if a cap is set, `pasted + n ≤ limitChars`.
- **Moving own text** (copy/cut and paste inside the zest, any stage to any stage): detected by an in-app clipboard marker (`data-ws-clip` in the HTML flavour), by matching the remembered in-app clipboard text, or by the pasted text already existing in the student's own fields. Recorded as "moved own text", not counted. Text matching a provided source is "quoted from a source", not counted, shown to the teacher.
- **Other arrivals**: `beforeinput` insertFromPaste / insertFromDrop are routed through the same rules; insertReplacementText up to 30 characters (a spelling fix) is let through as a "fix"; any other single insertion of more than 3 characters that is not a paste (autocomplete, extensions, dictation, IME phrase) is recorded as "inserted N characters (not typed)"; a value change with no input event at all (an extension writing into the box) is caught by a 1-second check and recorded the same way. Touch-keyboard composition of one word (≤ 24 characters, at most one space) counts as typing. Phrase-sized composition without newlines is labelled "dictation-style".
- Drag-and-drop of text inside the editor is turned off (message: use cut and paste), so every drop is an outside drop.

Settings precedence: the editor config's `paste.mode` and `paste.showMeter` win when set to a value; their default `"placement"` means "use the placement parameters `pasteMode` / `showPasteMeter`" (defaults `limit` / `true`).

## Teacher settings

| Key | Type | Default | What it changes |
|---|---|---|---|
| `pasteMode` | select block / limit / allow | limit | Outside paste rule for this placement (config wins if the editor sets a mode) |
| `showPasteMeter` | boolean | true | Show students the paste meter in limit/allow (config wins if set) |

Assessment config (`editor.html` + `assessment.json`), `version: 1`:
- `title`, `instructions` (plain text: blank lines = paragraphs, `- ` = bullets, `**bold**`), `timeGuidance` (text, not enforced)
- `sources`: up to 6 of `{ title, text }`
- `categories {preset: argument|informative|literary|narrative|plain, studentEdit}`
- `stages`: `brainstorm {on, minNotes, minWords, minSourced, minKinds}`, `outline {on, minWords, minMainPoints, requireStructure, requireCounter}`, `draft {on, minWords}`, `revise {on, minChangedWords}`, `reflect {on, minWords}`; Draft or Revise must stay on
- `wordRange {min, max}` for the final essay
- `paste {mode: placement|block|limit|allow, limitPercent, limitChars (0 = none), showMeter: placement|true|false, citedCount}`: citedCount false = an outside paste into a note that has a source attached does not count toward the limit or the meter (it is still recorded, marked "cited", and still listed and flagged); default true (counts).
- `reflectionQuestions`: 1-3 strings
- `accommodation {on, note}`: on = "accommodation on file" for everyone using this copy (duplicate the zest in the picker for an accommodated group); the note is shown with every flag.

Defaults: a short argument essay ("Should high schools start later?") with two provided sources written for this activity; brainstorm 15 words, outline 20 words, draft 150 words, revise 15 changed words, reflect 8 words each, final 200-800 words, limit 10%.

## Grading

Mode: **teacher** (`Zest.submitWork`). No numeric score. The checklist is completion only, shown to the student before submitting and sent to the teacher. Disabled stages are left out.

| id | Check | Standard | Points | Hint when it fails |
|---|---|---|---|---|
| `brainstorm` | Brainstorm: at least N notes (default 5) and M words (default 15) | W.5 | - | Add sticky notes with your ideas. |
| `sources` | (optional, default off) at least N notes with a source | W.8 | - | Use Source on a note. |
| `kinds` | (optional, default off) notes of at least N different kinds | W.5 | - | Give your notes kinds. |
| `outline` | Outline: a thesis (3+ words), at least N words (20) and at least M main points with something under them (2) | W.5 | - | Write your thesis, then indent details under main points. |
| `structure` | (optional, default off) the outline has the preset's parts: thesis, 2+ sections each with support nested under it, a conclusion; the Counterargument part is its own toggle | W.5 | - | Try "Suggest an order", then fill the empty parts. |
| `draft` | Draft has at least N words | W.5, W.10 | - | Keep drafting: at least N words. |
| `revise` | Revision changed at least N words | W.5 | - | Revise: change, add or cut at least N words of your draft. |
| `reflect` | Every reflection question answered (N+ words) | W.5 | - | Answer each question in a sentence or two. |
| `words` | Final essay is within min-max words | W.10 | - | Your final essay should be min-max words. |

"Changed words" = words inserted plus words deleted in a word-level diff of draft → final. Students may resubmit per the wrapper's attempt policy (Submit again).

## Signals for the teacher (thresholds in one place: `src/core.js` `T`)

All are "worth a conversation, not proof", each with a plain explanation and its exact span (click jumps the replay there). Flags never change a grade.

| Flag | Fires when | Constants |
|---|---|---|
| `away-burst` | back from ≥ 5 s away, a burst starting within 60 s: ≥ 15 words up to the next 3 s pause, ≥ 1 complete sentence, ≥ 35 wpm, ≤ about 1 correction per 15 words (at least 1 allowed), and ≥ 1 sentence end crossed without a 1.5 s planning pause | `AWAY_MIN_MS 5000`, `AWAY_WINDOW_MS 60000`, `AB_PAUSE_MS 3000`, `AB_MIN_WORDS 15`, `AB_MIN_WPM 35`, `AB_WORDS_PER_CORR 15`, `AB_FLOW_MS 1500` |
| `steady` | a 60-word window of a typing stretch (no gap > 8 s) with ≤ 4 pauses of 2 s+ per 100 words, ≤ 2.5% backspaces, ≥ 2 complete sentences, ≥ 20 wpm, ≥ 2 sentence ends crossed without a 1.5 s planning pause (not already an away-burst) | `STRETCH_BREAK_MS 8000`, `PAUSE_MS 2000`, `ST_MIN_WORDS 60`, `ST_MAX_PAUSES_100W 4`, `ST_MAX_CORR 0.025`, `ST_MIN_SENT 2`, `ST_MIN_WPM 20`, `ST_MIN_FLOW 2` |
| `big-insert` | one outside paste or non-typed insertion ≥ 150 characters (dictation-style inserts excluded when an accommodation is on file) | `BIG_INSERT_CHARS 150` |
| `stage-jump` | a writing stage (draft, or revise vs. draft) gained ≥ 100 words while the typing done in it covers < 50% of them | `JUMP_MIN_WORDS 100`, `JUMP_TYPED_SHARE 0.5`, `CHARS_PER_WORD 6` |
| `early-final` | the first moment ≥ 60% of the final essay's 4-word sequences were present in draft/revise, less than 50% of the final's length had been typed | `EARLY_COVER 0.6`, `EARLY_TYPED_SHARE 0.5` |

Tuning: `tests/sim.js` generates realistic typing (log-normal key gaps, word hesitations, thinking pauses, planning pauses after sentences, typos fixed with backspace, phrase rewrites, tab switches with re-reading) for four writer profiles (average, fast, slow/ELL, fluent fast composer) and two copying profiles (steady and fast transcriber). `tests/core.test.js` runs 40 seeds each: genuine profiles must give zero flags; transcription ≥ 90%; a short copied burst inside genuine writing ≥ 80%. Measured on 200 seeds (`tests/tune.js 200`): genuine 0/200 for all four; transcribers 200/200; away-then-transcribe 199/200; short burst inside genuine writing 173-183/200 (misses are single copied sentences). A rhythm-evenness (CV) rule was tried and dropped because it did not separate the groups; the separating signal is the planning pause at sentence boundaries. Details in NOTES.md.

Away periods (blur / visibilitychange) are recorded quietly and shown only as context on the timeline; there is no "times left the page" score.

**Oral check-in prompts** (4-6, local heuristics, no AI): thesis, a statistic note and its source ("Your statistic '…' (from Source A): where did it come from, and what does it show?"), a note's cited source, the other side note, a reason's best evidence, (outline thesis or the last sentence of paragraph one), a body topic sentence, a distinctive word or phrase (long, uncommon, not in the prompt), a claim with its evidence (quotes, "for example", numbers), a cited source (a provided source title/author or quoted text), and the largest draft→final change ("Your draft said A, your final says B. Why did you change it?").

**Accommodations**: config `accommodation.on` → every flag shows "Accommodation on file: <note>" and dictation-style inserts are labelled "dictation (accommodation on file)" and excluded from big-insert, stage-jump and early-final. A student self-report is shown as "Student says they use dictation or assistive tools" (not treated as on file).

## Review page (SpeedGrader)

- Summary strip: active writing time, sessions, final words, typed vs pasted share, outside pastes (count, characters), blocked attempts, inserts not typed, flags.
- Completion checklist as submitted.
- Final essay with a toggle "Show where text came from": pasted (orange), inserted not typed (purple), typed in a flagged fast burst (yellow), quoted from a source (blue), moved own text (grey underline). Legend.
- Stage tabs: Brainstorm (the board as submitted, read-only, with kinds, sources and links; a breakdown by kind and by role, e.g. "Evidence: 2 quotes, 3 statistics"; the structure check), Outline (thesis and the numbered nested list with chips; which structure parts the outline has; whether "Suggest an order" was used, as context), Draft, Revision (draft→final diff with "N% changed: +A words, −D words"), Reflection.
- Replay: Play/Pause, 1x/4x/16x/64x, scrubber with markers (paste, insert, away, flag, stage, session), idle gaps over 2 s compressed to 2 s, the current stage's text with the caret, captions ("Back after 2 min away → typed 46 words in 38 s with 1 correction"). Must end exactly on the submitted text (warning banner otherwise).
- Flags panel (click jumps the replay and highlights the span) and the oral questions.
- Sources used: every teacher source (marked unused if never attached) and every student source (title, URL/page as plain escaped text, never a link) with the notes and outline items attached to it.
- Paste log (with the note, kind and source a paste went into; outside pastes, refused attempts, moves, quotes, inserts: time, stage, length, first 160 characters), and "What the student was told" (the disclosure text as shown, and when they acknowledged it).
- Everything submitted is escaped. Unknown formats get the raw (escaped) view; preserved old state is shown labelled.
- Sample (preview): "Avery Student", generated by `tests/sim.js` at build time from a real essay process with one suspicious episode (2 min away, then an outside paste of a sentence and a 46-word burst), so the sample shows a flag.

## State

`saveState` (debounced 800 ms) with `v: 1`: `fields` (fixed boxes th/dr/fi/r1-r3 plus note n*, outline item o* and my-source m*a/m*b texts), `prov` (run-length provenance per field), `notes` [{id, cat, src, link, qm}], `outline` [{id, lv, from, nw, hd?}], `used`, `cats` (the student's kinds), `srcs` (my sources), `view`, `sug`, `seq` (id counters), `stage`, `log`, `clock`, `clip` (last in-app clipboard text, ≤ 20,000 chars, for move detection across reloads), `seeded`, `ack`, `selfReport`, `submitted`, `preservedOldState`. Restore puts every box back, the stage, the clock (time continues; a session marker with wall-clock time is logged). Start over is not offered (the process record must not be erasable by the student; the wrapper's attempt policy governs new attempts). After submitting, work stays editable and "Submit again" sends a new version.

Log format (compact): typing runs `{k:'r', f, t, p, s, g}` (s = keys with `\b` for Backspace, g = per-key gaps in 10 ms units, base-62, `~n~` escapes for long gaps); edits `{k:'e', f, t, p, n, i, c, pv?}` with class c ∈ paste, move, quote, ins, dict, fix, del, undo, redo, ext; refused `{k:'x', f, t, n, why, x}`; away/back `{k:'a'}`/`{k:'b', ms}`; stage `{k:'g', to}`; session `{k:'s', at}`; revise seed `{k:'c', f:'fi', from:'dr'}`; full screen, acknowledgement; structure events (moves and settings, never typing or pasting): note add/delete/move/group/kind/link/source/quote-marker (`na nd nm ng nk nl ns nq`), kinds init/rename/recolour/add (`ki kr kc ka`), my source added (`sa`), outline build/add/delete/move/level/suggest-applied (`ob oi od om ol og`). The replay rebuilds the board and the outline exactly at every step (unit-tested on random sessions). A 5,000-word essay over 4 sessions must stay under 400 KB of state and 600 KB of submission (measured: about 140 KB and 180 KB) (`tests/core.test.js` and the `long-session` path).

## Accessibility

Every action by keyboard (stepper buttons, Tab order, Enter/Space), labels on every box, focus outlines, 15 px+ text, contrast ≥ 4.5:1, `role="status"` for save and paste messages, the disclosure as a real dialog (`aria-modal`, Esc closes, focus returns). No time pressure. Shortcuts are standard editing keys only (Ctrl+Z/Y/C/X/V, which Chrome leaves to the page).

## Update and compatibility

Version 1.0.0; nothing to stay compatible with yet. State `v: 1`, artifacts `format: "writing-studio"`, `formatVersion: 1`, migration table and raw fallback in place from the start. Fixtures for 1.0.0 captured before release.

## Verification plan

`verify/plan.json` (viewports 1366x768 and 1024x680):
- **genuine** (both viewports; the second fails the first submit): real keys through all five stages: eight sticky notes typed (Enter starts the next note) with kinds set from the menu (mouse and keyboard) and sources attached (a teacher source on two notes, a new "My source" reused on a second note), the outline built from the notes with Tab indents, the thesis, the draft typed with a human rhythm (varied gaps, pauses at sentence ends, typos fixed with Backspace, one away period followed by a normal re-read pause), revise edits, reflection. Expect checklist all passing, `flagKinds: []`, typed share 100%; review shows the board, the outline chips, the sources list and the breakdown.
- **board** (first viewport): kinds via menu and keyboard, rename a kind (with markup, injection check), add a kind with a role, recolour, filter by kind, Group by kind (recorded as a move), drag a note with the mouse and with touch (CDP touch events), Alt+arrow moves, delete (two clicks), quote marker, custom source with a `javascript:` URL and markup (nothing injected in the page); outline borders and chips follow the kinds.
- **outline-moves**: drag an item (mouse), Alt+Up/Down, Tab/Shift+Tab, ← → buttons, Enter adds, Backspace deletes an empty item; exact nesting checked (3 levels).
- **suggest**: notes in every role with links; Suggest → preview → Accept; exact nested result and thesis. **suggest-cancel**: Cancel leaves the outline unchanged. **structure**: a statistic without a source gives only that message; then a reason without evidence gives only that message.
- **presets**: the Narrative, Informative and Literary legends (via a saved editor config) for screenshots.
- **transcriber** (first viewport): a normal start, then leaves the page (blur + visibilitychange) for 6 s, returns and steadily types three complete sentences (≥ 46 words) with no corrections. Expect `flagKinds: ["away-burst"]`.
- **paste-block** (`pasteMode: block`): an outside paste event and an outside drop are refused, the message shows, the text is unchanged, both are recorded as attempts, `pastedChars: 0`, no meter.
- **paste-limit** (defaults): a small outside paste accepted, the meter reads exactly right, a large paste refused (over 10%), an in-app copy/paste of own text recorded as a move and not counted, then typing over the pasted text: `pastedChars` unchanged.
- **paste-allow** (`pasteMode: allow`): a 400-character paste accepted and recorded; meter without a limit; `big-insert` flag.
- **long-session** (first viewport): a 5,000-word, four-session state generated by `tests/sim.js` is loaded; the student types and submits; state and payload under 1 MB (plan limit 600 KB).
- **Single faults** (checklist): no brainstorm → `brainstorm`; no reflection → `reflect`; final cut below the range → `words`.
- **Parameter sets**: defaults, `pasteMode: block`, `allow` with the meter off.
- **Screenshots**: student mid-draft with the meter, the What's recorded panel, a refused paste message, review with a flag selected, the oral questions, the revision diff, the final with provenance highlights.
- **Review script**: replay ends exactly on the submitted text, scrubbing to 0 shows the first step, a flag click moves the replay, highlights on; crafted injection; old-format raw fallback.
- **Full screen**, **editor** (change title, paste mode, a stage minimum; save; student launch shows it; reset), **upgrade** script (fixture state loads, text kept, finish and submit).
- Unit tests (`node content/writing-studio/tests/core.test.js`): accounting, replay exactness, diff, oral questions, flag tuning on simulated writers, size of a 5,000-word essay.

Headless cannot prove: real clipboard paste from another app (simulated with a paste event carrying clipboard data), the Chromebook touch keyboard and dictation, real tab switching, Canvas/SpeedGrader. These go on CANVAS-CHECKLIST.md.

## Open questions

- Per-student accommodations need a separate copy of the zest (config is per zest); a per-student setting would need server support.
- Thresholds are tuned on simulated typing; Kyle's pilot classes should confirm the false-positive rate before teachers lean on flags.

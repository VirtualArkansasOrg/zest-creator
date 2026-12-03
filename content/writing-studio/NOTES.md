# Writing Studio: notes for teachers

Not packaged (a development file). Written for teachers using the zest and for whoever updates it.

## What it does

Students write an essay in stages (Brainstorm, Outline, Draft, Revise, Reflect) in a focused writing app inside Canvas. You grade the final essay with your rubric in SpeedGrader. The zest records **how** the essay was written and shows you:

- a replay of the writing, keystroke by keystroke (1x to 64x, long pauses shortened);
- every paste from outside, every refused paste, and every piece of text that arrived without typing;
- a draft-to-final comparison with "how much changed";
- plain-English flags that are **worth a conversation**, each linked to the exact moment in the replay;
- 4-6 oral check-in questions made from the student's own essay, for a 3-minute conference.

The zest checks completion only (each stage done, word range, reflection answered). It never gives a score and never an "AI score".

## Sticky notes, kinds, sources and the outline

- **Brainstorm is a sticky-note board.** Enter starts the next note (Shift+Enter is a new line). Each note has a **kind**, an optional **source**, and an optional **"Goes with"** link (for example a statistic that goes with a reason). Notes can be dragged (mouse or touch) or moved with Alt+arrow keys; "Group by kind" arranges them in columns.
- **Kinds are friendly labels over structure roles.** Students pick kinds such as *Interesting quote*, *Useful statistic*, *Good insight*, *Other side*; each maps to a hidden role (Evidence, Explanation, Counterargument...). You choose the set in the settings editor: Argument (default), Informative/Explanatory, Literary analysis, Narrative, or Plain colours (no roles). Students can rename and recolour kinds and add their own (they pick a role or none) unless you turn that off. Every kind always shows its text label, so colour is never the only cue; colours are light backgrounds under dark text (contrast at least 4.5:1, tested).
- **Structure check** (on the board, never blocking): what is missing for the chosen set, e.g. "Reason 2 has no evidence yet.", "1 statistic has no source yet.", "No “Other side” note yet. Strong argument essays answer the other side." Questions to look up are listed as "still to research".
- **Sources.** A note can cite one of your provided sources or one of the student's own ("My sources": title/author and a web address or page, typed text only; the activity never opens or checks it, and the review shows addresses as plain text). Students can mark a note as an exact quote or in their own words. Quote and statistic kinds ask "Which source?" when chosen.
- **Outline.** The first visit turns the notes into an outline in board order; notes added later are appended with a "new note" badge. Students reorder (drag, Alt+Up/Down, buttons) and nest up to three levels (Tab / Shift+Tab or buttons). Items keep their note's kind colour and chips. **"Suggest an order"** (opt-in, with a preview and Cancel) arranges the items into the set's skeleton, e.g. Introduction → each Reason with its evidence and insights nested → Other side with its answer → Conclusion → Unplaced; the claim note fills an empty thesis. Accepting is recorded once, as a move. You see whether it was used, as context only.
- **Draft** has a collapsible "Your outline" panel with the thesis, the nested outline, role labels and source chips.
- **Pasting and moving.** Typing in notes, outline items and "My sources" is recorded like any other typing, with the same paste rules and flags. Moving notes, building and arranging the outline, and changing kinds are recorded as moves and settings, never as typing or pasting. A paste into a note shows, in the paste log, which note, kind and source it went into. Option (settings editor): "A paste into a note that has a source attached counts toward the limit" (default yes); when off, such cited pastes are still recorded and listed, but not counted in the meter or the limit (block mode still refuses them).
- **Completion options** (all default off): at least N notes with a source; notes of at least N kinds; the outline has the set's structure parts (thesis, 2+ reasons each with evidence nested under it, a conclusion), and separately a counterargument. Always on (with teacher-set numbers): at least 5 notes and 15 words in Brainstorm; a thesis, 20 words and 2 main points with something under them in the Outline.
- **Review** shows the board as submitted (with a breakdown, e.g. "Evidence: 2 Useful statistic, 1 Interesting quote"), the structure check the student saw, the outline with its parts present or missing, and "Sources used" (each source with its notes and outline items; provided sources never attached are marked "not used").

## Be honest about what it can't do

A browser activity **cannot prove or fully prevent AI use**. A student can read AI text from a phone and retype it; a determined student can retype slowly, add fake pauses and typos, and look like anyone else. What the zest does:

- makes copying-in hard (pasting can be blocked or limited) and leaves a record of every attempt;
- makes retyping visible (rhythm, pauses, corrections, leaving the page and coming back);
- gives you questions that are easy for the author of an essay and hard for someone who didn't write it.

It calls no AI and no detector service, and makes no network requests at all beyond saving work to Canvas through Zest.

## What students are told (shown before they start; "What's recorded" reopens it)

**What is saved**
- The timing of your keystrokes (when you type, pause and delete), so your teacher can replay how your essay was written.
- Every paste and its size, and every time text arrives without typing (for example dictation or autocomplete). *(Then one line for your paste setting: block: "Pasting from outside is turned off for this essay. If you try, it is refused and the try is saved." limit: "You can paste a little from outside (up to 10% of your writing). Every paste is saved, and a meter shows how much you have pasted." allow: "You can paste from outside, but every paste is saved and your teacher sees it.")*
- When you leave this page and come back. Leaving is fine: look things up, take a break. It is only shown as part of the timeline.
- All of your stages: brainstorm, outline, draft, revision and reflection.

**Why**
- So your teacher can see your writing process, not just the final essay. Your teacher may ask you a few questions about your essay, like in a short conference.

**What it is not**
- It is not an AI detector and it does not give you an "AI score". It can't tell what you were thinking or prove anything; it shows your teacher how the writing happened.
- Nothing is sent anywhere except to your teacher through Canvas. Moving your own text between stages (copy and paste inside this activity) is fine and is not counted as pasting.

Students can tick "I use dictation or another assistive tool for writing"; you see that in the review.

## Using flags fairly

- **A flag is a reason to talk, not a finding.** Flags never change a grade on their own. "No flags" is not proof either.
- **Talk with the student first.** Open the replay at the flag, then use the oral questions: ask them to explain their thesis, a word they used, why they chose an example, why they changed a sentence. Someone who wrote the essay can usually answer easily, even if they are nervous.
- **Remember who else trips a flag.** Students with dictation or assistive technology (turn on the accommodation, below); English learners who draft in another app or language and bring text in; fast, confident typists and students who plan a sentence in their head while away from the page; students who write a paragraph on paper first and type it up. Leaving the page is never a problem by itself.
- **Look at the whole process.** Brainstorm and outline that match the essay, a draft that grows over time, real revisions and an honest reflection are strong evidence of the student's own work.
- Keep the conversation private and about the writing ("walk me through how you wrote this paragraph"), not an accusation.

### The flags (thresholds are in `src/core.js`, object `T`)

| Flag | When it appears |
|---|---|
| Fast, clean typing right after coming back | After at least 5 s away from the page, a burst that starts within 60 s: at least 15 words up to the next 3 s pause, at least one finished sentence, at least 35 words a minute, at most about one correction per 15 words, and at least one sentence end crossed without a 1.5 s planning pause. Kyle's pattern: "switching and then rapidly typing full sentences". |
| Long stretch of steady typing | Any 60-word window of one typing stretch (no gap over 8 s) with at most 4 pauses of 2 s or more per 100 words, at most 2.5% Backspace, at least 2 finished sentences, at least 20 words a minute, and at least 2 sentence ends crossed without a 1.5 s planning pause. |
| Large paste / large text without typing | One outside paste or one non-typed insertion of 150 characters or more. Dictation-style inserts are not flagged when an accommodation is on file. |
| Big jump with little visible work | The draft gained 100+ words (or revision added 100+ words) while the typing done in that stage covers less than half of them (6 typed characters per word). |
| Final text in place early | The first moment 60% of the final essay's 4-word sequences were in the draft/revise boxes, less than half of the final's length had been typed (essays of 50+ words). |

How they were tuned: `tests/sim.js` simulates writers with realistic timing (log-normal key gaps; hesitations between words; thinking pauses of 2 s or more mid-sentence; planning pauses after sentences; typos noticed a few keys later and fixed with Backspace; rewrites of the last few words; tab switches with re-reading on return). Four genuine profiles (average teen ~35 wpm, fast, slow/ELL with long pauses and many fixes, and a fluent fast composer with short sentence pauses and few typos) and two copying profiles (steady transcriber, fast transcriber). `node tests/tune.js 200` on version 1.0.0:

| Writers (200 essays each) | Flagged |
|---|---|
| Genuine average, fast, slow/ELL, fluent composer (400 words each) | 0, 0, 0, 0 |
| Transcriber / fast transcriber (120 copied words) | 200 / 200 (steady) |
| Away, then transcribes 120 words | 199 / 200 (away-burst) |
| A short copied burst (20-50 words) after being away, inside otherwise genuine writing | 173 (average writer) and 183 (fast writer) of 200 |

What separated them in the simulation was not speed (fast genuine writers are fast too) or an "even rhythm" score (tried and dropped: it did not separate the groups), but **pauses at sentence boundaries**: people composing stop to plan the next sentence; people copying don't. Misses are mostly a single copied sentence (no sentence boundary to cross). These are simulated students; Kyle's pilot classes should confirm the real false-positive rate before anyone leans on flags.

## Paste rules and accounting

- Settings: **block** (refused with "Pasting from outside is turned off for this essay; type your own words."), **limit** (default: 10% of the student's writing, optional character cap; a paste that would go over is refused with a friendly message), **allow** (accepted). Every paste and every refused attempt is recorded in all modes.
- **Pasted share = total characters ever pasted from outside ÷ (that + total characters ever typed).** The pasted total only goes up: deleting or typing over pasted text does not lower it. Typed characters are keystrokes that insert text (including touch-keyboard words); deletions don't count either way.
- Not counted as pasting: moving notes and outline items, and moving the student's own text inside the zest (copy/cut and paste between stages, recognised by an in-app clipboard marker, by the remembered clipboard text, or because the text is already in one of their boxes), and quoting the provided sources or the prompt ("quoted from a source").
- Drag-and-drop from outside follows the paste rules (refused in block mode). Dragging text inside a box is turned off (students use cut and paste).
- Other text that arrives without keystrokes is recorded as "inserted N characters (not typed)": autocomplete, extensions, dictation (labelled "dictation-style" when it arrives as phrases), and changes made to a box with no input event at all (caught by a 1-second check). A spell-check replacement of a word (up to 30 characters) is let through as a spelling fix.

## Settings

- Picker parameters (per placement): `pasteMode` (limit, block, allow; default limit) and `showPasteMeter` (default on).
- Settings editor (per zest copy): the kind set (and whether students may edit kinds), title, instructions (blank line = paragraph, "- " = bullet, `**bold**`), time guidance, up to 6 sources, each stage on/off with its minimum, outline points, the final word range, paste rule and limit, the meter, 1-3 reflection questions, and an accommodation.
- **Precedence:** the editor's paste rule and meter win when they are set to a value; their default "Use each placement's setting" lets the picker parameters decide. (The default config ships with "placement", so the picker works out of the box.)
- **Accommodations:** settings are per zest copy, so duplicate the zest in the picker for students with a dictation or assistive-technology accommodation and turn "Accommodation on file" on there, with a short note. Flags then show "Accommodation on file: <note>", and dictation-style text is labelled as dictation and not flagged as text arriving without typing.

## Data and size

Typing is stored as runs (the keys typed in a row, Backspace as `\b`, with each key's gap in 10 ms units), other changes as single entries. A 5,000-word essay over four sessions saves about 140 KB of state and submits about 180 KB (tested in `tests/core.test.js` and the `long-session` verify path). Saved state and submissions carry format versions; the review page shows unknown formats raw.

## Development

- Source in `src/`; `node build.js` writes `index.html`, `review.html` and `editor.html` (it inlines `src/core.js`, `assessment.json` and the review sample generated by `tests/sample.js`). With acorn on `NODE_PATH` it checks every inline script parses as ES5.
- `node tests/core.test.js`: accounting, exact replay of random editing sessions, diff, checklist, oral questions, flags on constructed logs, tuning on simulated writers, long-essay size.
- `node tests/tune.js [n]`: flag rates per simulated profile.
- `node scripts/zest-verify.js content/writing-studio` from the repository root (about 15 minutes: the genuine-writer path types a whole essay with a human rhythm, twice).

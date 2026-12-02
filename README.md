# Zest Content Creator

Build interactive Canvas content with Claude Code. Quizzes, labs, simulations and other activities that run inside Canvas pages and assignments through [Zest](https://github.com/virtualarkansas/zest-server), with grades in the gradebook, student work in SpeedGrader and progress saved between sessions.

A **Zestable** is one self-contained content package: a `.zest` file (a zip) containing HTML, CSS, JavaScript and a `zest.json` manifest, as defined by the [Zest specification](https://github.com/virtualarkansas/zest-spec).

## Getting started

### 1. Make your own copy

Click **Use this template** on GitHub. Your copy is a private workspace; the content you build stays in it.

### 2. Open it in Claude Code

Open the repository in [Claude Code](https://claude.ai/claude-code) (the web app, the CLI or an IDE extension). The `/zest-new` and `/zest-build` commands and the supporting skills load automatically from the `.claude/` directory; there is nothing to install.

### 3. Describe what you want

> Make me a ten-question multiple choice quiz about the American Revolution for 8th grade history, auto-graded, with hints the teacher can turn off.

Or start with `/zest-new`. Claude first checks whether this is new or an update of something already in use, asks about grading, saving progress and configurable settings, writes a short design (`DESIGN.md`) and a test plan (`verify/plan.json`) together, then builds the activity into `content/<name>/` from a template that already works in preview, saves, submits and shows a review page.

### 4. Verify it

> `/zest-verify`

This opens the activity in a real (headless) Chrome against stand-ins for the Zest pages in Canvas, completes the task with real key presses and clicks at Chromebook screen sizes, checks saving and restoring, submissions, the SpeedGrader page and full screen, and takes screenshots that Claude looks at and fixes. It needs `npm install` once (Playwright). Results go to `dist/verify/<name>/`, with a `CANVAS-CHECKLIST.md` for what only a person in Canvas can check.

### 5. Build the package

> `/zest-build`

This runs `scripts/zest-build.js`, which checks the package (manifest, files, answer key, Canvas rules, bridge include, permissions), compares it with the previous version when there is one, and writes `dist/<name>.zest`. Design notes and tests are left out of the package. Errors block the build; warnings are explained so you can decide. It packages only verified work unless you say otherwise.

### 6. Upload to Canvas

1. Edit a page or assignment in Canvas and open the Rich Content Editor.
2. Click the Zest toolbar button ("Embed Interactive Content").
3. Upload the `.zest` file and choose **Interactive** (graded content, saved work) or **Static** (a plain embed).
4. For a graded assignment, set the submission type to External Tool, choose Zest and pick the content.
5. Test it as a student in a test course, following `dist/verify/<name>/CANVAS-CHECKLIST.md`.

### Updating something students already use

> `/zest-update`

Uploading a new version through the picker replaces the files of the existing copies; students' saved work, their submissions and your settings stay. `/zest-update` keeps them working: it saves test data from the version in use, makes the new version load old saved work and show old submissions, checks that the name stays and the version goes up, and reminds you to use the picker's replace option rather than a new upload.

## What you can build

- **Auto-graded** quizzes, fill-in-the-blank and matching exercises with scores that appear in the gradebook immediately
- **Teacher-graded** lab reports, essays and experiments reviewed in SpeedGrader through a custom `review.html`
- Activities that **save progress** so students can leave and come back on any device
- Content with **teacher-configurable settings** declared in `zest.json`
- Content with a **secure answer key** that students can never load
- Simulations with a **teacher config editor** (`editor.html`) for per-content assessment settings

## Workspace layout

```
zest.config.json        bridgeUrl (default /public/zest-bridge.js), contentDir, outDir
content/<name>/         one directory per activity (DESIGN.md and verify/ are not packaged)
examples/               verified examples (see examples/README.md)
templates/              DESIGN.md and the scaffold every new zest starts from
harness/                stand-ins for the Zest wrapper pages, and a copy of the bridge
dist/                   built .zest files and verify reports
scripts/zest-build.js   validator, release comparison and packager (Node, no dependencies)
scripts/zest-verify.js  browser verification (Playwright)
scripts/zest-serve.js   try a zest by hand: npm run serve, then open the printed URLs
scripts/sync-bridge.js  refresh or check harness/zest-bridge.js
commands/ skills/ agents/   the Claude Code plugin; mirrored into .claude/ by scripts/sync-claude.js
```

`bridgeUrl` is the only setting most people never touch: the root-relative default works on every Zest server. Change it only if your institution serves content from a different origin than the bridge.

## Commands

| Command | Description |
|---------|-------------|
| `/zest-new` | Create a new activity: design and test plan first, then build and verify |
| `/zest-update` | Update an activity that may already be in use, keeping students' work |
| `/zest-verify` | Check an activity in a browser, look at the screenshots, fix |
| `/zest-build` | Validate, compare with the previous version and package as `dist/<name>.zest` |

npm scripts: `npm run build`, `npm run check`, `npm run verify -- content/<name>`, `npm run serve`, `npm run sync`.

The skills (bridge API, content patterns, verification, review viewer, editor, spec file, security review) and agents (security reviewer, visual reviewer) are used by the commands and can be invoked directly by describing the task.

## Using it as an installed plugin

The repository is also laid out as a Claude Code plugin (`.claude-plugin/plugin.json` with `commands/`, `skills/` and `agents/`). Add it to a marketplace of your own or point Claude Code at a checkout to use the commands in another project. The template route above is the simplest.

## Requirements

- A Zest server connected to your Canvas (ask your Canvas administrator, or [run one](https://github.com/virtualarkansas/zest-server))
- Claude Code
- Node.js 18 or later (Claude Code's environments have it)
- For `/zest-verify`: `npm install` (Playwright) and a Chromium (`npx playwright install chromium` if none is installed)

## License

MIT. See [LICENSE](LICENSE). The names "Zest" and "Zestable" are trademarks of Virtual Arkansas (applications pending); see [TRADEMARKS.md](TRADEMARKS.md).

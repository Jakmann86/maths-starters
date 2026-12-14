# CLAUDE.md — Maths Starters

Read this before writing any code in this repo.

## What this is

A single-purpose React app: it generates a four-box maths starter for a UK
secondary classroom, displayed on an interactive whiteboard. Nothing else.

Each box holds a **topic** (e.g. "Pythagoras", "Volume"), drawn at random from
a pool the teacher has selected in the topic panel. The teacher's unit of
choice is the topic, not the individual skill — there are a couple of dozen
topics against well over a hundred skills, and a teacher thinks "we did
Pythagoras this week".

Every box has four buttons, and its eyebrow shows the skill's place in the
topic ("3 of 7"):

| Button | Action |
|--------|--------|
| # | Same skill, fresh numbers |
| ‹ | Previous skill within the same topic, cycling in catalogue order |
| › | Next skill within the same topic, cycling in catalogue order |
| ⇄ | Swap this box to a different topic from the pool |

A fresh draw ("New questions", or ⇄) always opens a topic on its first skill in
catalogue order; the others are reached with › and ‹. That is deliberate: a long
topic such as Sequences takes several presses to reach its later skills,
which is the price of the teacher choosing topics rather than skills.

Difficulty is a single board-wide band — Foundation, Core or Stretch — set by
the header stepper. It applies to all four boxes at once. The stepper also
has a fourth setting, Mixed, which ramps the four boxes from Foundation to
Stretch. Mixed is provisional and will likely be replaced by difficulty set
per question; leave it alone unless asked.

### Superseded: the recency model

Earlier drafts resolved each box from the class's position in an ordered
scheme of work, with the four boxes labelled Last lesson / Last week / Last
topic / Last year. **That model is gone.** Its design (`resolveSlots` and
its fallback chain, shuffle and label switching, the scheme and class
screens) now lives in `FUTURE.md`, kept as a possible future direction, not
as a description of the app. There is no
`resolveSlots`, no class record, no tick list, and no calendar arithmetic
anywhere in the code.

The reason for the change: every class has a different scheme and year group,
and a single ordered scheme cannot represent that. A teacher going room to
room needs to load four questions in seconds without first telling the app
where their class is.

## What this is not

This is a deliberate reduction of a larger five-section teaching app. Do not
add Diagnostic, Learn, Examples or Challenge sections. Do not add a PDF
library (jsPDF and the like), JSXGraph, user accounts, or a backend. If a
feature request would pull any of those back in, say so rather than building
it.

Printing is the one exception, and it is deliberately narrow: the board can
print what is on it as an exit ticket, practice or homework sheet, through
the browser's own Print / Save as PDF (`src/print`, SPEC.md §7.4). No new
dependency, no separate worksheet engine: the same generators, `Figure.jsx`
and `MathDisplay.jsx`, laid out on A4 with print CSS.

## Commands

```bash
npm install      # Node 20+
npm run dev      # Vite dev server
npm run build    # production build
npm run preview  # preview the production build
npm run lint     # oxlint (react/rules-of-hooks, react/only-export-components)
npm test         # vitest run — generator verification tests live beside
                 # each generator file (*.test.js)
```

## Current state

The app is built and running. Roughly:

```
src/
  components/    Board.jsx  Header.jsx  Slot.jsx  TopicPanel.jsx  Figure.jsx
                 MathDisplay.jsx
  curriculum/    skills.js  topicPool.js  schemes/haese-igcse.json
  generators/    algebra/  geometry/  number/  puzzles/  statistics/
  lib/           katexLoader.js  typeSizing.js  tableSize.js  questionView.js
                 topicSearch.js
  print/         PrintSheet.jsx  buildSheets.js  print.css
  dev/           MathTestPage.jsx (math-test.html), PrintTestPage.jsx
                 (print-test.html), SizeSweepPage.jsx (size-sweep.html)
                 — dev only
docs/            calibration.md — how the textbooks escalate, per topic
```

- `Board.jsx` orchestrates: draws four topics from the pool, holds the
  difficulty band, the timer, the reveal state, and the three per-box actions.
- `Slot.jsx` renders one box; `Figure.jsx` maps a `visualization.type` to an
  SVG branch; `MathDisplay.jsx` renders maths in KaTeX.
- The board shows the question and, on reveal, the answer. It does not show
  `workingOut`.
- `topicPool.js` owns the localStorage-backed topic selection.
- `skills.js` is the catalogue and the board's single entry point
  (`generateForSkill`).

`haese-igcse.json` is **not imported by the running app**. It is the build
backlog: an ordered list of textbook sections with the skill ids each needs
and a `status` of `ready` / `todo` / `skip`. It has drifted from `skills.js`
in places (ids that no longer exist, entries still marked `todo` whose
generators are written). Treat a mismatch as drift to be reported, not as a
signal that a generator is missing.

## Key documents

**This file is the authority.** Where any other document disagrees with it,
this file wins — but a disagreement is still a bug: flag it and fix the
other document rather than choosing silently. The others are written not to
disagree with each other either.

| File | Covers |
|------|--------|
| `SPEC.md` | The app as built: data model, question shape (§3), difficulty, board actions, maths rendering (§6), print (§7.4), persistence |
| `DESIGN.md` | Visual system, tokens, layout rules, figure sizing, the student/teacher sizing split, the open type-sizing question |
| `docs/calibration.md` | How Haese and Rayner escalate each topic, used to design the bands. Read before writing a generator. Its examples are textbook values: for calibration only, never for use in a generator (see Working style) |
| `FUTURE.md` | Unbuilt designs (the recency model, scheme and class screens) and parked ideas. Not the app — ask before building from it |
| `README.md` | User-facing overview and repository layout |
| `reference/starter-board.html` | The original design export. Read-only history — nothing builds from it, and the app has moved on from it |

## Non-negotiable conventions

### 1. Generators are pure functions returning data

A generator takes an options object and returns a plain data object. It must
never return JSX, never import React, and never read from React state.

```js
export const generateVolumeCuboid = (options = {}) => {
  const { difficulty = 'core' } = options;
  // ...
  return {
    instruction: 'Find the volume of the cuboid',
    answer: '120',
    answerUnits: '\\text{cm}^3',
    workingOut: `V = l \\times w \\times h${NL}V = 8 \\times 5 \\times 3${NL}V = 120`,
    visualization: { type: 'cuboid', l: '8 cm', d: '3 cm', h: '5 cm' },
    metadata: { topic: 'volume-cuboid', difficulty },
  };
};
```

`visualization` is a **config object**. `Figure.jsx` maps `type` to an SVG
branch. No JSX above the renderer, ever.

`NL` is a real newline (`'\n'`), never the two characters `\n`.

### 2. One question shape

Every generator returns the shape in `SPEC.md` §3. There is no legacy format
in this repo.

A **forward** question carries everything on the figure and returns no
`questionMath` — `instruction` names the task and the labelled edges supply
the numbers. A **reverse** question (given a volume, find a length) returns
`questionMath`, because the given quantity is not a length and cannot sit on
the figure as a dimension label. Follow that split.

### 3. The scheme is data, the catalogue is code

- `src/curriculum/skills.js` — holds generator function references. Code.
- `src/curriculum/schemes/*.json` — ordered lists of skill ids. Pure JSON.
  No functions, ever. Must survive `JSON.parse(JSON.stringify(scheme))`.

Every catalogue entry carries a `topic`. The topic is what the teacher picks
and what › and ‹ cycle within, so entries sharing a topic must be genuinely
interchangeable within a lesson — and must sit in a sensible order, since
that order is the cycle order.

`difficulties` lists only the bands a generator genuinely varies across.
Declaring a band the generator ignores is a lie the board cannot detect.

### 4. Difficulty bands change the shape of a question, not its numbers

Foundation, Core and Stretch must differ structurally. "The same question with
bigger numbers" is not a band. Worked examples of the principle:

- Surface area of a cylinder: curved surface only → both ends → one end with
  the diameter given rather than the radius.
- Surface area of a cone: slant height given → slant height given, total →
  slant height **withheld**, so Pythagoras comes first.
- Volume of a cuboid: three lengths → cross-sectional area × length → volume
  given, find the missing length.

One exception, kept narrow: a **number-type ladder** is allowed where the
kind of number changes the method a class uses — mental, then written or
calculator — and not just its size. Fractions to decimals and percentages,
percentage of an amount, finding a multiplier, and the Foundation → Core step
of the KS3 angle facts are the cases so far. Each says so in its generator,
and the band that follows still changes shape.

Where π appears, every band mixes the two answer forms at random: exact in π
(`45\pi`) or to 3 significant figures, with the instruction always saying
which. A class should not settle into only ever seeing one form, and the
textbook prints both side by side. Rounding is presentation, not structure,
so it never separates one band from another.

### 5. Styling is plain CSS with custom properties

No Tailwind, no CSS-in-JS, no utility framework. Slot colours are passed as a
`--c` custom property and referenced as `var(--c)`; that is how one stylesheet
serves four differently-coloured slots. Tokens live in `:root`. Never hardcode
a hex value in a component — inside `Figure.jsx` that means the `color` prop
and `var(--ink)` only.

### 6. Maths renders in KaTeX, and figures are not part of it

Every line of maths, in the question and the answer, goes through KaTeX, in
every topic. A **worded question** is the exception, at the user's request:
`questionText`, and `questionMath` that is only words and numbers ("departs
at 16:35", "12 and 20", "a 32% decrease"), are set as plain prose in
Archivo, the instruction's face (`worded()` in `questionView.js`). Anything
with a variable, an `=`, a fraction, a power or another symbol stays in
KaTeX, and a question goes all one way, so a box never mixes the two faces.
Answers always go through KaTeX. See `SPEC.md` §6. A KaTeX
console warning (a character it has no metrics for, such as a literal `●`
or `²`) is a generator bug: use KaTeX's own commands and LaTeX exponents.

**Figure labels are different.** They are plain SVG `<text>`, drawn by
`figLabel`, and never touch the renderer. They are set in KaTeX's fonts to
match: a lone letter becomes maths italic and `°` a raised `∘`
(`labelRuns`). So a figure label uses the literal
character: `cm²` not `cm^2`. Passing LaTeX to a figure prints the
backslashes. The one exception is an angle label: generators write
`'35^\circ'`, and `angleMarker` converts it to `35°` through
`plainAngleLabel`. That only holds for labels drawn by `angleMarker`; any
other label must already be plain.

`answerUnits` does go through the renderer. It accepts either a plain string
(`'cm'`, wrapped automatically) or LaTeX (`'\\text{cm}^3'`, passed through).
Units never belong in the `answer` string.

### 7. Figures are schematic

A figure's geometry is fixed and does not reflect its label values — the same
convention `parallel-transversal` established. A 20 × 3 × 2 cuboid drawn to
scale is an unreadable sliver; drawn fixed it stays legible and the labels
still tell the truth. Labels change; shapes do not.

Established conventions:

- **3D solids with flat faces** (cuboid, prism, pyramid) use **cabinet
  oblique**: front face true, depth receding up-right at 45° at half scale.
  Not isometric — `figLabel` only draws horizontal text, and isometric puts
  every edge on a slant with nothing to align against. Occluded edges dashed.
- **Curved solids** (cylinder, cone, sphere) draw each circular face as an
  ellipse with the far half dashed. For an arc from the left point to the
  right point, `sweep = 1` passes over the top and `sweep = 0` under the
  bottom, so the near half is `sweep = 0`.
- An `unknown` field names which label takes the slot colour; everything else
  is `var(--ink)`. Default to `null` where the unknown is usually not a
  labelled edge (an area or a volume).
- **Angle figures where acute vs obtuse matters** (`angle-rays`,
  `parallel-chain`) are drawn to the true angles, within a range the
  generator keeps legible, so an obtuse answer never looks acute. Angles
  under 30° in `angle-rays` are drawn at 30° and still labelled true.
  `parallel-transversal` keeps fixed geometry, so its generator puts each
  angle in a wedge of its own kind. The circle-theorem figures are drawn to
  the true angles too, from a `drawn` field, each held to a range with room
  for its labels (a cyclic quadrilateral's angles to 60°–120°, so acute
  stays acute).
- **The compound L-shape (`l-shape`) is drawn roughly to scale** from a
  `dims` field, at the user's request: a missing side drawn shorter than a
  labelled one it exceeds misleads. Each side is drawn its length plus a
  constant, then the shape scaled to fit, so every pair of sides keeps its
  order without a short side shrinking to a sliver. The generator keeps the
  sides within four times each other and the shape no taller than wide.
- **Data displays are the exception.** `coordinate-grid`, `transform-grid`,
  `stem-leaf`, `pie-chart`, `scatter`, `travel-graph` and `number-line` are
  drawn to the data, because there the geometry *is* the data: a pie
  chart's sectors are in proportion, a stem-and-leaf's leaves line up into
  columns, a shape on a grid sits on the coordinates the question reads off
  it, a journey's corners sit on the gridlines it is read from, and a
  number line's circles sit on the numbers they mark. `growing-pattern`
  and `dot-grid-pattern` are drawn to the pattern too: every stick, dot and
  tile is one to count.

### 8. Generators are verified by substituting the answer back

Before a generator is done, run it several thousand times per band and
recompute the answer **from the figure config and question text**, never from
the generator's own variables. That catches the failure a spot-check misses:
a figure and a generator that quietly disagree about which edge is which.

Also count distinct questions per band. A band that produces a few dozen
distinct questions has a real ceiling — document it honestly rather than
inflating the range to hide it. A cube has one parameter; no amount of
widening changes that, and a cube of side 60 cm is not a better question.

No hardcoded question banks. Pythagorean triples are generated with Euclid's
formula over a range and filtered, not listed.

## UK conventions

Maths (not math), brackets, indices, standard form, factorise, centre.
Metric units. IGCSE/GCSE grade descriptors.

## Interactive whiteboard constraints

- Everything fits one screen at 1920×1080. No vertical scrolling on the
  starter view, ever.
- High contrast — these screens are viewed in daylight with the blinds open.
- **The size minimums are for what students read**: instruction, question,
  figure and answer. Minimum body text 18px; question text larger.
- **Teacher-facing parts keep their current sizes**: the header, each box's
  eyebrow (topic, skill name and its place in the topic) and the `#` `‹`
  `›` `⇄` buttons. The teacher
  stands at the board and the class doesn't need to read them. Buttons are
  34px, not 44px, and that is deliberate — don't enlarge them. Assume a
  finger, not a mouse: controls are always visible, never hover-revealed.
- Sizes follow the sizing standard in `DESIGN.md` (Board paper 3): four
  question steps, a table standard, one figure box, a 22px label floor
  (20px for tables).
  Prove any sizing change with the sizing sweep (`size-sweep.html`) at
  1920 × 1080 and 1366 × 768, and report the counts it gives.

## Stack

React 19 + Vite, plain CSS with custom properties, KaTeX (own chunk,
preloaded on mount; renders every line of maths — SPEC.md §6), lodash. **No Tailwind.** No other dependencies
without asking.

## Working style

- Ask before inventing a convention. Consistency across generators matters
  more than any individual generator being clever.
- One thing at a time, verified on a board before the next thing starts. New
  figure types land as their own commit, before any generator depends on them.
- The textbook is inspiration for question shape and scaffolding only. Never
  copy a value out of it.
- Prefer deleting code from the old app over porting it "just in case".

## Porting from the old app

This repo started as a reduction of `maths-teaching-app`, which lives in the
`hexagon-maths` repo at `hexagon-maths/maths-teaching-app/src/`. Most of
what was wanted has come across; what's left is listed in `FUTURE.md` §3.
If you port anything else, copy one file at a time and normalise it on
arrival. Never add the old repo as a remote, and keep the working directory
as `maths-starters`.

Left behind on purpose: `ExamplesSectionBase`, `DiagnosticSectionBase`,
`ChallengeSection`, all `LearnSection` files, `LessonContentProvider.jsx`,
`curriculum.js`, the `src/worksheets/` tree (jsPDF), `angleMarkers.js`,
JSXGraph and everything depending on it, `indicesExamplesGenerator.js`.

### Known defects in the old app — fix on arrival, never reproduce

1. **Missing exports called by name.** Old StarterSection files call
   `generateFindMissingAngleTrig`, which does not exist. Check every
   imported name actually exists before relying on it.
2. **Two competing question formats.** Older generators return
   `{ question, answer }`, with `question` sometimes a string, sometimes
   LaTeX, sometimes a React element. Normalise everything to the `SPEC.md`
   §3 shape.
3. **JSX leaking into generator wrappers.** Old wrappers inject
   `<RightTriangle {...viz} />`. Here, generators return a config object and
   `Figure.jsx` alone maps `type` to a drawing.
4. **Inconsistent file naming.** Singular and plural duplicates
   (`magicSquareGenerator.js` / `magicSquareGenerators.js`) were both
   imported. Generator filenames are plural. Where the old app has a
   duplicate pair, diff them, keep the better one, port one.
5. **`difficulty` honoured inconsistently.** Some old generators accept it
   and ignore it. Every generator here must genuinely vary across each band
   it declares, or declare fewer (convention 3 and 4 above).
6. **`sectionType: 'starter'` passed everywhere.** Drop it — there is one
   section type.

### Checklist for a new or ported generator

- [ ] No React imports; returns the `SPEC.md` §3 shape; `visualization` is a
      config object; `metadata` has `topic` and `difficulty`
- [ ] Varies structurally across every declared band (convention 4)
- [ ] Registered in `skills.js` with a `topic`, in a sensible cycle position
- [ ] Every LaTeX string renders without a KaTeX console warning; a `\frac`
      nested only because of how the string was built is flattened
- [ ] Verified by substituting the answer back, thousands of runs per band,
      and distinct questions counted (convention 8)
- [ ] Checked on the board at Foundation and Stretch, before and after
      reveal, without overflow
- [ ] Its skill ids added to the matching `haese-igcse.json` entry, and that
      entry flipped to `ready`
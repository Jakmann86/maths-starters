# Maths Starters

A maths starter board for the classroom. Generates four questions for the
start of a lesson, sized for an interactive whiteboard, with answers the
teacher reveals when ready.

Built for UK secondary teachers on the Cambridge IGCSE 0607 syllabus.
No login, no backend, no student accounts.

## Running it

```bash
npm install
npm run dev      # Vite dev server
npm test         # vitest
npm run lint     # oxlint
npm run build
```

Node 20 or later.

## How it works

The teacher picks a pool of topics in the topic panel (Pythagoras, Volume,
Sequences, ...), and can search it by topic or skill name ("cone" finds
Surface area and Volume). The pool is saved in the browser. Each of the four boxes
draws a topic at random from the pool and asks a question from it.

Questions are generated, not stored, so every board is fresh. Each box has
four buttons, and its skill's place in the topic ("3 of 7"):

| Button | Action |
|--------|--------|
| # | Same skill, fresh numbers |
| ‹ | Previous skill within the same topic |
| › | Next skill within the same topic |
| ⇄ | Swap this box to a different topic from the pool |

The header sets the difficulty for the whole board: Foundation, Core or
Stretch, plus Mixed, which ramps the four boxes from Foundation to Stretch.
Bands change the shape of a question, not just the size of its numbers.

Space reveals the answers, `r` draws four new questions, and there is a
countdown timer.

## Repository layout

```
src/
  components/              board, slots, figures, maths renderer
  curriculum/
    skills.js              catalogue: skill ids → generator functions, by topic
    topicPool.js           the teacher's topic selection
    schemes/*.json         textbook backlog; pure data, not used by the app
  generators/              pure functions returning question data, with tests
  lib/                     KaTeX loader, type sizing, question → view mapping
  print/                   printable exit ticket / practice / homework sheets
  dev/                     dev-only test pages (math-test.html, print-test.html,
                           size-sweep.html)
docs/calibration.md        how the textbooks escalate each topic
reference/                 original design export; read-only history
```

## Documents

Read these before changing anything structural. `CLAUDE.md` is the
authority; the others are written not to disagree with it or each other, and
if they ever do, that's a bug.

| File | What it covers |
|------|----------------|
| `CLAUDE.md` | Conventions and non-negotiables, and porting from the old app. Read first. |
| `SPEC.md` | The app as built: data model, question shape, difficulty, actions, rendering, print |
| `DESIGN.md` | Visual system, tokens, layout rules, sizing |
| `docs/calibration.md` | How difficulty bands were derived from the textbooks |
| `FUTURE.md` | Unbuilt designs and parked ideas — not the app |

## Conventions worth knowing before you touch anything

**Generators return data, never JSX.** A generator takes an options object and
returns `{ instruction, questionMath, answer, workingOut, visualization,
metadata }`. It doesn't import React and doesn't read state. The board shows
the question and the answer; `workingOut` is not displayed.

**Schemes are pure JSON.** They must survive `JSON.parse(JSON.stringify(x))`
unchanged. Function references live in the catalogue, never the scheme.

**Type sizing is computed, not scaled.** Slots are `container-type: size` and
question sizes are `clamp()` values built from line count and line length in
`cqh`/`cqi` units. That's why the board never scrolls at any resolution. Don't
replace it with a fixed scale.

**Maths renders in KaTeX.** Every line of maths is set in KaTeX's serif, and
figure labels in the same face; the interface, the instruction and worded
questions stay in Archivo. KaTeX is its own chunk, preloaded on mount.

**No Tailwind.** Plain CSS with custom properties.

## Out of scope

Accounts, a backend, sharing between teachers, student-facing mode, answer
capture, analytics, a PDF library. (The board itself can be printed as an
exit ticket, practice or homework sheet, through the browser.)

## Questions come from generators, not textbooks

Generators are calibrated against textbook exercises — matching notation,
number ranges and difficulty progression — and produce fresh parameterised
questions. Textbook questions are not copied into this repository.

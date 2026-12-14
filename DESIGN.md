# Design system — Maths Starters

The visual system as built. `reference/starter-board.html` is the original
design export the board was extracted from. It is read-only history: the app
has moved on from it (KaTeX maths, header layout, figure set), so where it
and this document disagree, this document wins. `CLAUDE.md` wins over both.

The direction is Modernist: flat, hard-edged, high contrast, no ornament.

## Tokens

```css
--ground:   #f3f2f2   /* page */
--surface:  #eae9e9   /* hover fill */
--ink:      #201e1d   /* text, rules, borders */
--ink-instr: #2e2b2a  /* instruction text: dark enough to read on a
                        whiteboard in daylight */
--muted:    #605d5d   /* eyebrow labels, secondary */
--hairline: #d7d3d3   /* secondary button borders */

--slot-1: #ec3013                /* also the global accent */
--slot-2: oklch(0.45 0.115 250)
--slot-3: oklch(0.46 0.1 155)
--slot-4: oklch(0.52 0.11 68)

--sp-1: 4px   --sp-2: 8px   --sp-3: 12px   /* the spacing scale */
--sp-4: 16px  --sp-5: 24px  --sp-6: 32px
```

Every gap and padding in new CSS is a step of the spacing scale, not a
one-off value (Board paper 2's size contract, Dec 2026). The topic panel is
built on it. The board's slot and header CSS predate it and keep their
values until they are moved over with a check on a real board, since their
spacing feeds the type fit.

Slot 1's vermilion doubles as the accent for focus rings, the primary button,
and the expired-timer state. That overload is deliberate — do not introduce a
fifth colour to separate them.

## Rules

**Radius is zero.** `--radius-sm`, `-md` and `-lg` are all `0px`. Nothing in
this app has a rounded corner.

**No shadows, no gradients.** Structure comes from 2px `--ink` rules. The
design system defines shadow tokens; the board uses none of them. Keep it that
way.

**Two border weights.** 2px solid `--ink` for structure (grid gutters, header
divisions, primary buttons, the answer rule). 2px solid `--hairline` for
secondary controls. 1px `--hairline` for list separators inside the panel.

**Archivo for the interface, KaTeX's serif for the maths.** Archivo at three
weights: 400 body and instructions, 600 semantic emphasis, 800 display
(eyebrow labels, primary buttons, the timer). Maths, answers and figure
labels are set in KaTeX_Main at regular weight, with variables in KaTeX_Math
italic: heavy Archivo closed up 6, 8 and 9 from the back of the room. A
worded question (a sentence, or words and numbers only) is set in Archivo
400 in full ink, like the instruction but larger (SPEC.md §6).
Letter-spacing `-0.02em` on large display text, `+0.16em` to `+0.18em` on
uppercase eyebrow labels.

**Sentence case** everywhere except eyebrow labels, which are uppercase.

## Type sizing

Slots are `container-type: size`, so sizes are built in `cqh` / `cqi` of the
slot and scale with the screen. The instruction is computed (`iSize()`, a
`clamp()` from its length). The question is set at one of four fixed steps
(the sizing standard below), not computed continuously from its content.
Never hardcode a pixel size for student text.

Fixed sizes that are safe: eyebrow 12px, topic name 14px, header labels
10px.

## Two audiences, two sizing rules

The board has two readers, and the size rules apply to them differently.

- **Students read the question**: the instruction, the maths, the figure and,
  on reveal, the answer. This is what has to read from the back of a room in
  daylight. Body text 18px minimum, question text larger, high contrast.
- **The teacher reads the controls**: the header (difficulty, timer, buttons),
  each box's eyebrow (topic, skill name and "n of N") and its `#` `‹` `›` `⇄`
  buttons. The
  teacher is standing at the board. These stay at their current sizes —
  34px buttons, 12–14px eyebrow text, 10px header labels — and are not to be
  enlarged to the student minimums. The user has confirmed these sizes.

`CLAUDE.md` "Interactive whiteboard constraints" states the same split.

## Instruction or question

The instruction is smaller and greyer, and the teacher can read it out. The
question is what students read from the back of the room. So:

- **Any number a student needs to do the question goes in the question**
  (`questionMath` or `questionText`) or on the figure. "Enlarge by scale factor
  3", "There are 49 houses altogether", "Find the 10th term": all question.
- **What they can infer stays in the instruction**: the context ("the table
  shows the times people took to finish a race"), the task with no number in
  it ("Find x"), and the form of the answer ("to 3 significant figures").
- A count the figure already shows is not a needed number. "The marks of 11
  students" beside the 11 marks can stay in the instruction.

## Sizing standard

Board paper 3 (December 2026), approved by the user. Before it nothing fixed
a size: each question and table was sized from its own content, so one board
could show a 76px expression beside a 30px sentence (the biggest question on
a random four-box board was 2.5 times the smallest), and a wide table or a
transformation grid could land at 12–13px. All sizes below are at 1920 × 1080,
for the 959 × 497px slot, built in `cqh` of the slot so they scale with the
screen. The status line under each rule says whether the code follows it yet;
until it does, the old behaviour stands and is not to be tuned in passing.

1. **Question steps.** A question is set at one of four sizes, by visible
   characters on its longest line (`visualLength` in `typeSizing.js`):
   Short, 12 or fewer on one line, 56px; Medium, 13–24 on one line, 50px;
   Long, 25 or more on one line or exactly two lines, 44px; Worded, an
   Archivo sentence or three or more lines, 38px. Never size a question
   continuously from its content. *Status: built* (`questionStep`,
   `stepSize` in `typeSizing.js`).
2. **When a question does not fit**, it drops one whole step. If it does not
   fit at Worded, that is a defect to report, not a reason to shrink it
   further. *Status: built* (`useStepFit` in `Slot.jsx`). A defect is marked
   `data-defect` for the sweep, and on a live board scaled down rather than
   cut off. At the steps' landing (December 2026) the sweep found 22 of
   2,259 renders at 1920 × 1080 and 39 at 1366 × 768, every one a question
   beside a big figure (a scatter graph, a coordinate or transformation
   grid, a vector diagram). The figure box (rule 5) took that to 13 at
   1920 × 1080, in four skills whose question was long beside a 696px graph
   or a wide table. Rewording cleared them (December 2026): what a question
   says beyond its ask goes in the instruction, which runs the full width,
   so the ask beside the figure stays short (line of best fit, travel
   graphs at Stretch, where the second traveller's start is on the graph
   too); the variation models are set one to a line; and a single box
   plot takes the band layout of rule 4, its question keeping the group's
   size, a number the student needs. The sweep then found 0
   defects at either size; scatter-correlation at Stretch, the one ask left
   with two sentences, still drops a step now and then.
3. **Table size.** Text 24px, rows 42px, every column the same width: 56px
   if the longest entry is 2 characters or fewer, 100px for 3–5, 160px for
   6–10. A table is never scaled to a width cap. *Status: built*
   (`tableLayout` in `tableSize.js`), with one reading the paper left open:
   a column of row names (a table headed down its side) takes the width its
   own longest name needs, and the data columns share one width. Read
   literally, "Temperature (°C)" beside six two-digit readings set every
   column 238px wide and the table at 1,666px. Past 10 characters a column
   grows by 13px a character. Only a box too short for the table (a narrow
   screen, a revealed answer) holds it in. A cell of words over 10
   characters ("Cumulative frequency", "Number of people at the station")
   is set on two lines, broken at the space nearest its middle, and its
   column takes the width of the longer line; the row is then 70px, two
   lines of 24px 28px apart (`cellLines`, at the user's request, December
   2026). A cell with a digit in it ("20 ≤ t < 30") is never broken. With
   that, at 1920 × 1080, 2 of 143 table renders have text under 20px with
   the answer hidden (from 4): data types at Stretch, three columns of
   two-line rows, at 19px. With the answer shown, 31 of 143 (from 34).
4. **Table placement.** Up to 580px wide it sits beside the question. Wider,
   it takes the full width of the box and the question sits under it.
   *Status: built* (`.slot-row--band`). Under a band the question keeps its
   own height and the table gives way, never the question. A single box
   plot with a worded question takes the band too: wide and short, it
   leaves too narrow a column beside it for a sentence.
5. **Figure box.** Every labelled shape is drawn in 580 × 309px. Graphs, bar
   charts and number lines use 696 × 309px. No figure sets its own box or
   scale. *Status: built* (`Figure`, the default export of `Figure.jsx`,
   sizes every drawing to its box; `WIDE_FIGURES` lists the 696px types:
   the coordinate, transformation and vector grids, scatter and travel
   graphs, bar charts, box plots and number lines). The box hugs the
   drawing: a tall shape is as wide as its height allows, not 580px. Only a
   row too short for the box (an answer showing) holds a figure in. A
   branch gives `svgWrap` its viewBox and nothing else; the old per-figure
   flags (`big`, `hug`, `beside`) are gone from the generators.
6. **Label floor.** Text inside any figure is at least 22px at 1920 ×
   1080, and text in a table at least 20px. (The figure floor was 20px
   until December 2026, when the user asked for shape labels a touch
   bigger; tables keep their own 24px standard, rule 3.) Figures with
   few labels and room round them (simple shapes and solids, triangles,
   `LABEL_SIZE` in Figure.jsx) draw them at 27px, and the puzzles size
   their numbers to the cell: about 42px in a 3 × 3 magic square, 32px in
   a 4 × 4 and in a number wall, 30px in an arithmagon. A figure that
   cannot meet it is redrawn with fewer labels, not shrunk. *Status:
   built*, in one place: `Figure` draws a figure once to learn its size,
   works out from its box how big a label must be in the drawing's own
   units to show at 22px, and draws it again with every label
   at least that (`floorNow`, read by `figLabel`, `vecLabel` and
   `fitAngleLabel`, so a label is placed for the size it shows at). A label
   drawn bigger keeps its size; `liftLabels` lifts any text a branch draws
   for itself. Where lifted numbers would crowd, the figure draws fewer: the
   coordinate and transformation grids number every other square once a
   square is under 34px on screen. An angle whose arm is a tangent or an
   extended chord keeps its label off the circle (`ring` in
   `fitAngleLabel`).
7. **Unchanged.** Instruction text keeps its 18px floor. The teacher
   controls (34px buttons, 12–14px eyebrows, 10px header labels) stay as
   confirmed.
8. **Mixed boards.** With these steps the biggest question on a four-box
   board is at most about 1.5 times the smallest. Check it by sweep, not by
   eye.
9. **Topic panel.** Search dims non-matching tiles in place and never
   reflows the grid. Strand colour appears only in 6px bars, on the strand
   heading rule and each tile's left edge, and only after search ships. A
   chosen tile still fills ink. Seven even columns stay on a board; at the
   user's request (December 2026) they stay side by side down to 1100px,
   with compact one-line tiles under 1800px, and only under 1100px are
   strands packed into fewer columns. *Status: search built*
   (`TopicPanel.jsx`, `topicSearch.js`; SPEC.md §7.2): the search box sits
   in the sheet's header, a non-matching tile drops to 25% opacity, and a
   lit tile takes an ink edge. *Strand colour built* (December 2026, the
   user's pick of three mocked-up palettes, the brightest): `--strand-1` to
   `--strand-8` in `index.css`, hues spaced round the wheel, in STRANDS
   order. A strand's colour is the 6px rule under its
   heading and the 6px left edge of each of its tiles, chosen or not, and
   it follows the strand to whatever column the panel puts it in.
10. **Proof.** After any change, run the sizing sweep (`size-sweep.html`, a
    dev page) at 1920 × 1080 and at 1366 × 768, and report how many renders
    are under a floor, over 85% of the box, or shrunk below their step. It
    renders every skill and band pair three times in a real board and
    measures what lands on screen: question size and step, the smallest
    text in each figure and table, box use (from the top of the box's body
    to the lowest of instruction, drawing and question, as a share of the
    body), spills, and the biggest-over-smallest question on 5,000 random
    four-box boards.

Earlier calibration that the steps replace: a lone fraction (`\frac{15}{9y}`)
had a 54px ceiling against everyone else's 76px (`isSimpleFraction`); a
`compact` given line was kept below display size; and a skill could set
`questionScale` to shrink its question (the two pair-of-equations skills
used 0.75). The sizer counts a log by what it shows (`\log_{2}` is about as
wide as "log2") and a symbol puzzle's shapes as one character each, and
those counts carry over to choosing a step.

The sweep at 1920 × 1080 before the standard (December 2026): questions
25–76px, median 61px; 120 of 804 figure renders and 42 of 139 table renders
with text under 20px; the biggest question on a random board a median 2.5
times the smallest, 15% of boards within 1.5 times and 68% past 2 times.
At 1366 × 768: questions 10–76px, 706 of 807 figure renders and 107 of 142
table renders under 20px.

With the question steps (rules 1 and 2): at 1920 × 1080 the biggest
question on a random board is a median 1.3 times the smallest, 96% of
boards within 1.5 times and 1% past 2 times; 27 renders drop a step. At
1366 × 768 the steps scale to 38, 34, 30 and 26px, so a Worded question
sits under the 28–30px floors the continuous sizing had; 94% of boards
within 1.5 times.

With the table standard (rules 3 and 4): at 1920 × 1080, 4 of 143 table
renders have text under 20px (from 40), the tallest cumulative-frequency
and data-types tables, which give way a little; nothing spills. At
1366 × 768 table text is 24px scaled to about 16.5px, so every table is
under 20px there, as the standard's sizes are set at 1920 × 1080. With
answers shown at 1920 × 1080, 34 of 142 table renders are under 20px: the
answer band takes height a tall table needs.

With the figure box and the label floor (rules 5 and 6): at 1920 × 1080, 0
of 802 figure renders have text under 20px (from 120 before the standard),
3 of 143 table renders (the cumulative-frequency and data-types tables
above), 13 defects, nothing spills, and the biggest question on a random
board a median 1.3 times the smallest, 98% within 1.5 times. At 1366 × 768
the box scales with the screen, so 599 of 803 figure renders are under
20px there, as the standard sets its sizes at 1920 × 1080; 14 defects. The
floor is met with the answer hidden: an answer showing takes height from
the row, and the figure gives way.

After the rewording (rule 2): at 1920 × 1080, 0 defects, no question under
38px, 0 of 809 figure renders and 4 of 144 table renders under 20px,
nothing spills, and every random board within 1.5 times. At 1366 × 768, 0
defects, and 773 of 807 figure renders under 20px.

With the figure floor raised to 22px (December 2026), a sweep of 1,522
renders at 1920 × 1080: 0 of 557 figure renders under 22px, 0 of 95 table
renders under 20px, 0 defects, and every random board within 1.5× (median
1.3). At 1366 × 768, 0 defects; labels there scale below the floor, as the
standard sets its sizes at 1920 × 1080. The same three questions stepped
down a size at both floors (a Stretch cuboid volume, a worded Stretch
simultaneous problem, a worded reciprocal graph), so the bigger labels
moved nothing.

## Slot anatomy

Top to bottom, as a 4-row grid (`auto auto minmax(0,1fr) auto`):

1. A 10px full-bleed colour bar in the slot's hue.
2. Eyebrow (the box's topic, uppercase, slot hue) · skill label (muted) ·
   its place in the topic, "n of N" (muted) · spacer · new numbers `#`,
   previous skill `‹`, next skill `›` and swap topic `⇄` buttons, 34px,
   `--hairline` border, 8px apart. The chevrons are lucide's ChevronLeft
   and ChevronRight drawn inline (no dependency), chosen to look nothing
   like `⇄`. The row never wraps and stays 34px tall: when it is tight the
   skill label alone gives way, to an ellipsis (its full name in the
   tooltip), and the count and buttons keep their places.
3. Instruction, then figure and question side by side. The figure is
   `flex: 0 0 auto`; the question takes the rest.
4. The answer band — hidden at `opacity: 0` with no border, no padding and
   `max-height: 0`, so a hidden answer holds back no space from the figure;
   revealed at `opacity: 1` with a 2px `--ink` top rule. 180ms transition.
   Answer in KaTeX, in the slot hue. Working is not shown on the board.

Figures shrink when the answer is showing so the slot never overflows on
reveal: a figure's box (sizing standard, rule 5) is held to the height of
its row, and the answer band takes height from the row. 3D solids drop
clear of the instruction (`solidWrap`), and the drop comes out of the box.
That is accepted — once the answer is up, the question matters less.

## Header

A single row of segments divided by 2px `--ink` rules, each a label/value
pair. Left half: the Hexagon Maths logo, topics in play, difficulty stepper,
New questions (kept on the left, away from the timer and Show answers, so a
stray tap cannot throw the board away). Right half: timer, show answers,
print, fullscreen. The right half sizes to its controls and never wraps; the
left half takes the remaining width and the topics summary truncates.

Every segment is either a labelled value or a button that looks like one.
The only toolbar iconography is the two square 56px icon buttons at the right
end: print (an inline SVG printer in `currentColor`) and the fullscreen glyph.

## Maths rendering

KaTeX for every line of maths, Archivo for the instruction and for a worded
question — see SPEC.md §6.

## Figures

Inline SVG, no library. 3px `--ink` strokes, square linecaps, round linejoins,
labels in KaTeX_Main 400 at 22px, never under 22px on screen at
1920 × 1080 (sizing standard, rule 6), a lone variable letter in KaTeX_Math
italic. The unknown side is labelled in the slot hue;
everything else in ink. There are about fifty figure types; the list is the
`type` branches in `Figure.jsx`. `CLAUDE.md` §7 covers the schematic-vs-to-
scale rule and the 3D conventions.

A `table` is drawn to the table standard (rules 3 and 4 above): its size
comes from its grid, not from a width cap.

New figures follow the same construction — a branch of `drawFigure` returning
`svgWrap(nodes, w, h, key)`, a viewBox and nothing else, since the box
sizes it. Never introduce a charting or geometry
library for these.

## Interaction

Space toggles answers. `r` draws four new questions. Both ignored while an
input has focus. Teacher controls are 34px (see "Two audiences" above), and
the slot buttons are always visible, never hover-revealed: a whiteboard has
no hover.

## New screens

None are planned. Designs for a scheme editor and class management, with
guidance on building them from the board's parts, are in `FUTURE.md` §2.

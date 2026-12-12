import { useLayoutEffect, useRef } from 'react';
import MathDisplay, { Prose } from './MathDisplay.jsx';
import Figure from './Figure.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import { iSize, questionStep, stepSize, STEPS } from '../lib/typeSizing.js';
import { tableLayout } from '../lib/tableSize.js';

// A question is set at its step (typeSizing.js, DESIGN.md "Sizing
// standard"), and its rendered size is measured: KaTeX's serif runs wider
// than any estimate, and the space beside a figure varies. If it is wider or
// taller than its space it drops a whole step at a time, down to Worded.
// One that still does not fit at Worded is a defect (rule 2): it is marked
// for the sizing sweep to report, and on a live board scaled down rather
// than cut off. The size is set on the element directly, so fitting never
// re-renders.
function useStepFit(innerRef, rowRef, base, content, revealed) {
  useLayoutEffect(() => {
    const inner = innerRef.current;
    const row = rowRef.current;
    if (!inner || !row) return undefined;
    const fit = () => {
      const box = inner.parentElement;
      // Beside a figure the question has the row's height. Under a wide
      // table (a band) it keeps its own, and the table gives way instead,
      // down to half the row; past that the question is what is too big.
      const tall = () => (row.classList.contains('slot-row--band') ? row.clientHeight / 2 : row.clientHeight);
      const over = () => inner.scrollWidth > box.clientWidth + 1 || inner.scrollHeight > tall() + 1;
      const set = (i, f = 1) => { inner.style.fontSize = `calc(${stepSize(i)} * ${f})`; };
      let i = base;
      set(i);
      while (over() && i < STEPS.length - 1) set(i += 1);
      inner.dataset.step = STEPS[i].name;
      inner.dataset.held = String(i === base);
      if (over()) {
        const f = Math.min(1, box.clientWidth / Math.max(inner.scrollWidth, 1), tall() / Math.max(inner.scrollHeight, 1));
        set(i, Math.floor(f * 98) / 100);
        inner.dataset.defect = 'true';
      } else {
        delete inner.dataset.defect;
      }
    };
    fit();
    // The row resizes with the screen and on reveal; the content changes
    // when KaTeX arrives after the first paint, and widths change again when
    // its fonts load.
    const ro = new ResizeObserver(fit);
    ro.observe(row);
    const mo = new MutationObserver(fit);
    mo.observe(inner, { childList: true, subtree: true, characterData: true });
    document.fonts?.addEventListener?.('loadingdone', fit);
    return () => { ro.disconnect(); mo.disconnect(); document.fonts?.removeEventListener?.('loadingdone', fit); };
  }, [innerRef, rowRef, base, content, revealed]);
}

// What a box shows when its question could not be made or drawn: the
// eyebrow and buttons stay, so # brings another. The empty answer band keeps
// the box's grid rows as they are.
function Failed() {
  return (
    <>
      <div className="slot-body">
        <div className="slot-failed">This question didn’t load. Press # for another.</div>
      </div>
      <div className="slot-answer" />
    </>
  );
}

// ‹ and ›, drawn to lucide's ChevronLeft and ChevronRight (24-unit box,
// 2-unit round stroke), inline so as not to add a dependency for two icons:
// a chevron, unlike the ⇄ topic swap, points one way along the topic.
const Chevron = ({ back }) => (
  <svg className="slot-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={back ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
  </svg>
);

export default function Slot({ label, colorVar, data, revealed, place, onRegenSame, onPrev, onNext, onSwap }) {
  const { topic } = data;

  return (
    <section className="slot" style={{ '--c': colorVar }}>
      <div className="slot-bar" />

      <div className="slot-eyebrow-row">
        <span className="slot-eyebrow">{label}</span>
        {/* The skill's name gives way first, with an ellipsis: its place in
            the topic and the buttons never wrap or move off the row. */}
        <span className="slot-topic" title={topic}>{topic}</span>
        {place && <span className="slot-place">{place.n} of {place.of}</span>}
        <span className="slot-spacer" />
        <span className="slot-actions">
          <button
            type="button"
            className="slot-action-btn"
            title="New numbers, same question"
            aria-label="New numbers, same question"
            onClick={onRegenSame}
          >
            #
          </button>
          <button
            type="button"
            className="slot-action-btn"
            title="Previous skill"
            aria-label="Previous skill"
            onClick={onPrev}
          >
            <Chevron back />
          </button>
          <button
            type="button"
            className="slot-action-btn"
            title="Next skill"
            aria-label="Next skill"
            onClick={onNext}
          >
            <Chevron />
          </button>
          <button
            type="button"
            className="slot-action-btn"
            title="Different topic"
            aria-label="Different topic"
            onClick={onSwap}
          >
            ⇄
          </button>
        </span>
      </div>

      {/* A question that throws while drawing (a figure or KaTeX string the
          renderer cannot handle) is caught here, so it empties this box
          only. A new question in the box (`data`) tries again. */}
      {data.failed ? <Failed /> : (
        <ErrorBoundary name={`box: ${topic}`} resetKey={data} fallback={<Failed />}>
          <SlotContent data={data} colorVar={colorVar} revealed={revealed} />
        </ErrorBoundary>
      )}
    </section>
  );
}

function SlotContent({ data, colorVar, revealed }) {
  const { instr, q, qProse, qWorded, a, fig, parts } = data;
  const rowRef = useRef(null);
  const qRef = useRef(null);
  const step = questionStep(q, qProse);
  // A table wider than 580px takes the full width of the box, with the
  // question under it (DESIGN.md "Sizing standard", rule 4). So does a
  // single box plot with a worded question: wide and short, it leaves too
  // narrow a column beside it for a sentence at the Worded step.
  const band = (fig?.type === 'table' && tableLayout(fig).band) || (fig?.type === 'box-plot' && fig.plots?.length === 1 && Boolean(qProse));
  useStepFit(qRef, rowRef, step, parts ? null : q, revealed);

  return (
    <>
      <div className="slot-body">
        <div className="slot-instr" style={{ fontSize: iSize(instr) }}>{instr}</div>
        <div className={`slot-row${band ? ' slot-row--band' : ''}`} ref={rowRef}>
          <div className="slot-figure-wrap">
            <Figure fig={fig} color={colorVar} shown={revealed} />
          </div>
          {/* Parts take the instruction's size, set here on the container
              so cqi measures the slot, as it does for the instruction. */}
          <div className="slot-question" style={parts ? { fontSize: iSize(instr) } : undefined}>
            {parts ? (
              <div className="slot-parts">
                {parts.map((p) => <div key={p}>{p}</div>)}
              </div>
            ) : (
              <div ref={qRef} style={{ fontSize: stepSize(step) }}>
                {/* A worded questionMath takes its step from its characters,
                    like any line, but is set as prose, like questionText. */}
                {qProse || qWorded
                  ? <Prose text={qProse ? q : qWorded} />
                  : <MathDisplay math={q} />}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Always mounted, never conditionally rendered — DESIGN.md's answer
          band is a pure opacity/padding transition on `.slot-answer`, and
          `.slot`'s grid rows are sized by content that has to already be in
          the DOM for a fixed-height, overflow:hidden container to measure
          correctly. Mounting `.answer-value` only on reveal left the "auto"
          answer row's height uncomputed until that first keypress — Chromium
          happened to recover, but WebKit did not, and kept the row's
          pre-reveal (empty) height, clipping most of a tall KaTeX answer
          (a fraction with a surd numerator, e.g. rationalise-denominator)
          against `.slot`'s overflow:hidden. */}
      <div className={`slot-answer${revealed ? ' is-revealed' : ''}`}>
        <div className="answer-value"><MathDisplay math={a} /></div>
      </div>
    </>
  );
}

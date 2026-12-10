// Instruction sizes as clamp() built from their length, and question sizes
// as one of four fixed steps — DESIGN.md "Sizing standard". Both are in
// cqh/cqi of the slot, so they scale with the screen.

// The floor is 18px for every instruction, the student minimum in
// CLAUDE.md (Board paper 2's size contract); a long one used to drop to 17.
export function iSize(instr) {
  return String(instr || '').length > 44
    ? 'clamp(18px,min(6cqh,3cqi),27px)'
    : 'clamp(19px,min(7cqh,3.6cqi),32px)';
}

export function visualLength(str) {
  const s = str
    .replace(/\\ldots/g, '…')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\cap/g, '∩').replace(/\\cup/g, '∪')
    .replace(/\\[{}]/g, '{')
    .replace(/\\le/g, '≤').replace(/\\ge/g, '≥').replace(/\\ne/g, '≠')
    .replace(/\\approx/g, '≈').replace(/\\quad/g, '  ')
    .replace(/\\circ/g, '°')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\,|\\;|\\!/g, ' ')
    .replace(/\\ /g, ' ')
    // A log's base is a small subscript: \log_{2} is about four characters
    // wide on screen (log₂), not the eight it takes to write.
    .replace(/\\log_\{([^{}]*(?:\{[^{}]*\})?[^{}]*)\}/g, 'log$1')
    .replace(/\\log/g, 'log')
    // A symbol puzzle's shapes are one glyph each on screen, however long
    // their command names are to write.
    .replace(/\\(?:bigstar|blacktriangle|blacksquare)/g, '*')
    // An index sits small and raised; its braces take no room. Dropped
    // before the \frac rule below, which can't see past nested braces —
    // \frac{2^{8}}{2^{7}} otherwise counted as its full source length.
    .replace(/\^\{([^{}]*)\}/g, '^$1')
    // A recurring-decimal dot sits over its digit, and a number card's box
    // is one character wide however long `\boxed{\phantom{0}}` is to write.
    .replace(/\\dot\{([^{}]*)\}/g, '$1')
    .replace(/\\phantom\{([^{}]*)\}/g, '$1')
    .replace(/\\boxed\{([^{}]*)\}/g, '$1 ')
    // A \frac{a}{b} stacks its numerator and denominator instead of laying
    // them side by side, so its on-screen width is close to the wider of
    // the two, not the length of the whole `\frac{a}{b}` source — counting
    // the source literally (as the algebraic-fractions topic, chapter 16,
    // does almost every question) makes a fraction-only line look far
    // longer than it renders and sizes the question needlessly small.
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, num, den) => (
      'x'.repeat(Math.max(num.length, den.length) + 1)
    ));
  return s.length;
}

// The four question steps (DESIGN.md "Sizing standard", rules 1 and 2): px
// at 1920 × 1080, set in cqh of the slot so they scale with the screen.
// `.slot-question` is an inline-size container only, so cqh resolves
// against the slot, and against its content box: 483px of the 497px slot at
// 1920 × 1080, once its 14px bottom padding is taken off.
export const SLOT_HEIGHT = 483;
export const STEPS = [
  { name: 'short', px: 56 },
  { name: 'medium', px: 50 },
  { name: 'long', px: 44 },
  { name: 'worded', px: 38 },
];
export const stepSize = (i) => `${+((100 * STEPS[i].px) / SLOT_HEIGHT).toFixed(3)}cqh`;

/**
 * A question's step, by what is on screen: a sentence (questionText, set in
 * Archivo) or three or more lines is Worded; exactly two lines, or 25 or
 * more visible characters on one, is Long; 13 to 24 is Medium; 12 or fewer
 * is Short. Returns an index into STEPS.
 */
export function questionStep(q, sentence = false) {
  const lines = String(q || '').split('\n');
  if (sentence || lines.length >= 3) return 3;
  if (lines.length === 2) return 2;
  const n = visualLength(lines[0]);
  return n <= 12 ? 0 : n <= 24 ? 1 : 2;
}

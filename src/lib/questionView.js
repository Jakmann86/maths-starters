// What a generated question looks like to a renderer: the shape SPEC.md §3
// returns, flattened to the fields a box or a printed question draws. Shared by
// the board (Slot.jsx) and the printout (src/print), so the two can never
// disagree about how an answer and its units are put together.

import { getSkill } from '../curriculum/skills.js';

// answerUnits is either LaTeX ('\\text{cm}^3', passed through) or a plain
// word ('cm'), which is wrapped in \text{} so it does not render as the
// italic product c·m.
const unitsTex = (u) => (u.includes('\\') ? u : `\\text{${u}}`);

// A question line that is words and numbers only — "departs at 16:35",
// "12 and 20", "through (3, -4)" — is set as prose in Archivo, the
// instruction's face, rather than in KaTeX's serif (SPEC.md §6). A line
// qualifies when, with its \text{} words taken out, nothing is left but
// digits, spaces, brackets and plain punctuation: no letter used as a
// variable, no =, no fraction, power or other symbol. The whole question
// goes one way or the other, so a box never mixes the two faces.
const TEXT = /\\text\{([^{}]*)\}/g;
function wordedLine(tex) {
  const words = [...tex.matchAll(TEXT)].map((m) => m[1]).join(' ');
  if (!/[A-Za-z]{3,}/.test(words)) return null;
  const pieces = [];
  let last = 0;
  // Outside \text{}: spaces and {:} made plain, \to an arrow, a minus sign
  // a true minus. Anything else left over means it is maths after all.
  const outside = (str) => {
    const t = str.replace(/\{:\}/g, ':').replace(/\\[ ,;]|\\quad|\\qquad/g, ' ').replace(/\\to\b/g, ' → ').replace(/\\%/g, '%');
    if (!/^[\d\s.,:;()%£→\-+]*$/.test(t)) return null;
    return t.replace(/-(?=[\d(])/g, '−');
  };
  for (const m of tex.matchAll(TEXT)) {
    const o = outside(tex.slice(last, m.index));
    if (o === null) return null;
    pieces.push(o, m[1]);
    last = m.index + m[0].length;
  }
  const end = outside(tex.slice(last));
  if (end === null) return null;
  pieces.push(end);
  return pieces.join('').replace(/\s+/g, ' ').trim();
}
export function worded(tex) {
  if (tex == null) return null;
  const lines = String(tex).split('\n').map(wordedLine);
  return lines.every((l) => l !== null) ? lines.join('\n') : null;
}

export function questionView(q, skillId) {
  if (!q) return { topic: '—', instr: '', q: '', a: '' };
  return {
    topic: getSkill(skillId)?.label ?? skillId,
    instr: q.instruction,
    q: q.questionMath != null ? q.questionMath : (q.questionText ?? ''),
    qProse: q.questionMath == null && q.questionText != null,
    // questionMath that is words and numbers only, as plain text (or null).
    qWorded: worded(q.questionMath),
    parts: q.questionParts ?? null,
    qCompact: q.questionMathCompact === true,
    qScale: getSkill(skillId)?.questionScale ?? 1,
    a: q.answerUnits ? `${q.answer}\\text{ }${unitsTex(q.answerUnits)}` : q.answer,
    fig: q.visualization,
  };
}

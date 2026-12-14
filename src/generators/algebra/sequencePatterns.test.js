import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Figure from '../../components/Figure.jsx';
import {
  generateSequencePatternQuadratic,
  generateSequencePatternArithmetic,
  generateSequencePatternGeometric,
} from './sequencesGenerators';

const RUNS = 3000;
const BANDS = ['foundation', 'core', 'stretch'];

describe('quadratic dot pattern', () => {
  it.each(BANDS)('%s: the answer is counted from the drawn blocks', (difficulty) => {
    const seen = new Set();
    for (let i = 0; i < RUNS; i += 1) {
      const q = generateSequencePatternQuadratic({ difficulty });
      const { terms } = q.visualization;
      expect(terms).toHaveLength(3);
      // Solid blocks: term n is n wide and a fixed amount taller than wide.
      terms.forEach(([cols], n) => expect(cols).toBe(n + 1));
      const k = terms[0][1] - terms[0][0];
      terms.forEach(([cols, rows]) => expect(rows - cols).toBe(k));
      // Quadratic in n, as a second difference of 2 confirms.
      const counts = terms.map(([cols, rows]) => cols * rows);
      expect(counts[2] - 2 * counts[1] + counts[0]).toBe(2);
      const countAt = (n) => n * (n + k);
      const text = q.questionText;
      seen.add(text + k);
      if (difficulty === 'foundation') {
        const n = Number(text.match(/term (\d+)\?/)[1]);
        expect(q.answer).toBe(String(countAt(n)));
      } else if (difficulty === 'core') {
        const count = Number(text.match(/has (\d+) dots/)[1]);
        const n = Number(q.answer.match(/(\d+)$/)[1]);
        expect(countAt(n)).toBe(count);
      } else {
        const n = Number(text.match(/term number (\d+)/)[1]);
        const value = Number(q.answer.split('\n')[1].split('= ')[1]);
        expect(value).toBe(countAt(n));
        expect(k).toBeGreaterThan(0);
      }
    }
    // A documented ceiling, not a target: see the generator's comment.
    expect(seen.size).toBe({ foundation: 12, core: 16, stretch: 18 }[difficulty]);
  });
});

describe('the other pattern questions', () => {
  it('ask in the big text, not the instruction', () => {
    for (const difficulty of BANDS) {
      for (const gen of [generateSequencePatternArithmetic, generateSequencePatternGeometric, generateSequencePatternQuadratic]) {
        const q = gen({ difficulty });
        expect(q.instruction).toBe('Study the pattern');
        expect(q.questionText).toMatch(/\d/);
      }
    }
  });

});

// The arithmetic pattern, checked against the drawing itself: the figure is
// rendered and its marks counted term by term, so a figure and a generator
// that disagree about how many sticks or dots a term has cannot pass.
const marksPerTerm = (fig) => {
  const html = renderToStaticMarkup(createElement(Figure, { fig, color: 'red', shown: false }));
  const groups = [...html.matchAll(/<g transform="translate\([^)]*\)">(.*?)<\/g>/g)].map((m) => m[1]);
  return groups.map((g) => (g.match(/<(line|circle|rect)\b/g) ?? []).length);
};

describe('arithmetic growing pattern', () => {
  it.each(BANDS)('%s: the answer follows from the marks drawn', (difficulty) => {
    const seen = new Set();
    const motifs = new Set();
    for (let i = 0; i < RUNS; i += 1) {
      const q = generateSequencePatternArithmetic({ difficulty });
      const f = q.visualization;
      expect(f.type).toBe('growing-pattern');
      motifs.add(f.motif);
      const drawn = marksPerTerm(f);
      expect(drawn).toHaveLength(3);
      const step = drawn[1] - drawn[0];
      expect(drawn[2] - drawn[1]).toBe(step);
      const c = drawn[0] - step;
      // The bands' steps: 2 to 5, then 4 to 9.
      expect(step).toBeGreaterThanOrEqual(difficulty === 'foundation' ? 2 : 4);
      expect(step).toBeLessThanOrEqual(difficulty === 'foundation' ? 5 : 9);
      expect(c).toBeGreaterThanOrEqual(0);
      const countAt = (n) => step * n + c;
      // The unit named is what is drawn.
      const unit = { matchsticks: 'matchsticks', arms: 'dots', columns: f.mark === 'tile' ? 'tiles' : 'dots' }[f.motif];
      if (difficulty !== 'stretch') expect(q.questionText).toContain(` ${unit}`);
      const t = q.questionText;
      seen.add(t + JSON.stringify(f));
      if (difficulty === 'foundation') {
        const n = Number(t.match(/term (\d+)\?/)[1]);
        expect(q.answer).toBe(String(countAt(n)));
      } else if (difficulty === 'core') {
        const count = Number(t.match(/uses (\d+) /)[1]);
        const n = Number(q.answer.match(/(\d+)$/)[1]);
        expect(countAt(n)).toBe(count);
      } else {
        const n = Number(t.match(/term number (\d+)/)[1]);
        const [rule, value] = q.answer.split('\n');
        expect(rule).toBe(c === 0 ? `a_n = ${step}n` : `a_n = ${step}n + ${c}`);
        expect(value).toBe(`a_{${n}} = ${countAt(n)}`);
      }
      expect(q.workingOut.split('\n')[0]).toBe(`\\text{terms shown: } ${drawn.join(', ')}`);
    }
    // Every motif a band's steps allow is seen.
    expect([...motifs].sort()).toEqual(['arms', 'columns', 'matchsticks']);
    // Foundation's term 4 to 6 of a pattern with a step of 2 to 5 is a small
    // pool, and the ask is the same kind each time; Core and Stretch range
    // over more steps and terms.
    expect(seen.size).toBeGreaterThanOrEqual({ foundation: 150, core: 500, stretch: 500 }[difficulty]);
  // Each run renders the figure (Figure draws it twice, for the label
  // floor) and counts its marks: 3,000 runs take 28-47s a band on a slow
  // runner, too near the 60s default, so these three get 180s of their own.
  }, 180000);
});

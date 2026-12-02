// Substitute-the-answer-back harness for perimeter-compound and
// area-compound (the L-shaped hexagon), with its mutation test. The checker
// (compoundShapeGenerators.check.js) recomputes every answer from the
// figure's labels and the given total, and holds the drawing to the labels.
//
// Run: npx vitest run src/generators/geometry/compoundShapeGenerators.test.js

import _ from 'lodash';
import { describe, expect, it } from 'vitest';
import { sample, report, mutants, generic, figureNudge, bandMove } from '../harness.check';
import { checkCompoundShape } from './compoundShapeGenerators.check';

const N = 6000;
const SKILLS = ['perimeter-compound', 'area-compound'];
// Both skills declare Foundation and Core. Four lengths from 2 to 18 within
// four times each other, in three units: thousands of shapes, so the floors
// sit well under what 6,000 draws see.
const FLOOR = 4000;

describe('compound shapes', () => {
  SKILLS.forEach((id) => ['foundation', 'core'].forEach((band) => {
    it(`${id} ${band}: the answer fits the labels and the drawing fits the answer`, () => {
      const r = sample(id, band, (q, b) => checkCompoundShape(q, b, id), N);
      report(id, band, r, N);
      expect(r.distinct).toBeGreaterThanOrEqual(FLOOR);
      if (band === 'core') expect(Object.keys(r.mix).length).toBe(4);
    });
  }));

  it('rejects every broken copy', () => {
    const tally = {};
    SKILLS.forEach((id) => {
      const t = mutants({
        skills: [id],
        // mutants() draws Stretch too; the board serves Core for it.
        check: (q, b) => checkCompoundShape(q, b === 'stretch' ? 'core' : b, id),
        perBand: 100,
        ops: {
          ...generic('answer nudged', 'a working number nudged', 'units changed', 'metadata changed'),
          'a label nudged': figureNudge(['given', 'type', 'unknown']),
          'the given total nudged': figureNudge(['a', 'b', 'c', 'd', 'type', 'unknown']),
          'a side drawn longer': (q) => { const k = _.sample(['a', 'b', 'c', 'd']); q.visualization.dims[k] += 1; },
          'two sides swapped in the drawing': (q) => {
            const dm = q.visualization.dims;
            const [p, r] = _.sample([['a', 'c'], ['b', 'd'], ['a', 'b'], ['c', 'd']]);
            if (dm[p] === dm[r]) return false;
            [dm[p], dm[r]] = [dm[r], dm[p]];
          },
          'the drawing dropped': (q) => { delete q.visualization.dims; },
          'the wrong side coloured': (q) => {
            if (!q.visualization.unknown) return false;
            q.visualization.unknown = _.sample(['a', 'b', 'c', 'd'].filter((k) => k !== q.visualization.unknown));
          },
          'moved to the other band': bandMove({ foundation: 'core', core: 'foundation' }),
        },
      });
      Object.entries(t).forEach(([k, r]) => { (tally[k] ??= []).push(r); });
    });
    Object.entries(tally).forEach(([name, rs]) => {
      rs.forEach((r) => expect(r.survivors.map((s) => JSON.stringify(s.q)).slice(0, 1), name).toEqual([]));
    });
  });
});

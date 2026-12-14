// Substitute-the-answer-back harness for the sequence skills in
// sequencesGenerators.js, checked by sequencesGenerators.check.js from what
// is printed, with a mutation test for each.
//
// Pools after the difficulty band audit (December 2026). The branching
// pattern is a real ceiling: four trees and a handful of generations give
// 12, 16 and 16 questions (documented in the generator). Geometric find the
// nth term has 48 at Foundation and 64 at Stretch, as many as a whole ratio
// and a first term that a class can read off allow.
//
// Run: npx vitest run src/generators/algebra/sequencesGenerators.test.js

import { describe, expect, it } from 'vitest';
import { BANDS, bandMove, generic, mutants, report, sample } from '../harness.check';
import {
  checkUseNthTerm, checkArithmeticNthTerm, checkArithmeticIsTerm,
  checkGeometricNthTerm, checkGeometricUseNthTerm, checkGeometricIsTerm, checkGeometricPattern,
} from './sequencesGenerators.check';

const SAMPLES = 6000;

const SKILLS = {
  'sequences-arithmetic-use-nth-term': {
    check: checkUseNthTerm,
    kinds: { foundation: ['first five'], core: ['decreasing', 'increasing'], stretch: ['rule from two terms', 'which term'] },
    floor: { foundation: 120, core: 5000, stretch: 4000 },
  },
  'sequences-arithmetic-nth-term': {
    check: checkArithmeticNthTerm,
    kinds: { foundation: ['a_1 and d', 'increasing terms'], core: ['decreasing terms'], stretch: ['halves'] },
    floor: { foundation: 180, core: 200, stretch: 300 },
  },
  'sequences-arithmetic-is-term': {
    check: checkArithmeticIsTerm,
    kinds: { foundation: ['no', 'yes'], core: ['no', 'yes'], stretch: ['no', 'yes'] },
    floor: { foundation: 1500, core: 1500, stretch: 2500 },
  },
  'sequences-geometric-nth-term': {
    check: checkGeometricNthTerm,
    kinds: { foundation: ['whole ratio'], core: ['fractional ratio'], stretch: ['negative ratio'] },
    floor: { foundation: 48, core: 230, stretch: 64 },
  },
  'sequences-geometric-use-nth-term': {
    check: checkGeometricUseNthTerm,
    kinds: { foundation: ['whole further term'], core: ['fractional further term', 'whole further term'], stretch: ['whole further term'] },
    floor: { foundation: 50, core: 100, stretch: 120 },
  },
  'sequences-geometric-is-term': {
    check: checkGeometricIsTerm,
    kinds: { foundation: ['no', 'yes'], core: ['no', 'yes'], stretch: ['no', 'yes'] },
    floor: { foundation: 60, core: 200, stretch: 150 },
  },
  'sequences-geometric-pattern': {
    check: checkGeometricPattern,
    kinds: { foundation: ['1 root, ratio 2', '1 root, ratio 3', '2 roots, ratio 2', '3 roots, ratio 2'] },
    floor: { foundation: 12, core: 16, stretch: 16 },
  },
};
SKILLS['sequences-geometric-pattern'].kinds.core = SKILLS['sequences-geometric-pattern'].kinds.foundation;
SKILLS['sequences-geometric-pattern'].kinds.stretch = SKILLS['sequences-geometric-pattern'].kinds.foundation;

const check = (q, band) => SKILLS[q.metadata?.topic].check(q, band);

describe('Sequences', () => {
  Object.entries(SKILLS).forEach(([id, { kinds, floor }]) => {
    BANDS.forEach((band) => {
      it(`${id} ${band}: every answer follows from what is printed`, () => {
        const result = sample(id, band, check, SAMPLES);
        report(id, band, result, SAMPLES);
        expect(Object.keys(result.mix).sort()).toEqual(kinds[band]);
        expect(result.distinct).toBeGreaterThanOrEqual(floor[band]);
        // Yes and No about equally in every band.
        if (result.mix.yes) expect(Math.abs(result.mix.yes - SAMPLES / 2)).toBeLessThan(SAMPLES / 10);
      });
    });
  });

  it('rejects every broken copy', () => {
    const ops = {
      ...generic('answer nudged', 'question line nudged', 'a working number nudged', 'the working stops short', 'metadata changed'),
      'moved to another band': bandMove({ foundation: 'core', core: 'stretch', stretch: 'foundation' }),
    };
    const tally = mutants({ skills: Object.keys(SKILLS), check, ops });
    Object.entries(tally).forEach(([name, r]) => expect(r.survivors.slice(0, 2), name).toEqual([]));
  }, 300000);
});

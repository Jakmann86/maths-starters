// The shape of the topic panel (Board paper 2, Dec 2026): seven strands of
// six to eight tiles, so the panel's columns end on one line, and each tile
// holds three to nine skills, enough for › and ‹ to step through and few enough
// that a teacher can see what is in it. Problem solving is the exception: a
// strip of one tile under the grid, ready to grow into a strand.
//
// The order within a strand is the teaching order, set in STRANDS. It no
// longer follows the textbook, whose material is being retired.
//
// Run: npx vitest run src/curriculum/topicOrder.test.js

import { describe, expect, it } from 'vitest';
import { STRANDS, skillsInTopic, topicGroups } from './skills';

const STRIP = 'Problem solving';

describe('topic panel shape', () => {
  it('has seven strands of six to eight tiles, and the puzzle strip', () => {
    const grid = STRANDS.filter((s) => s.name !== STRIP);
    expect(grid).toHaveLength(7);
    grid.forEach((s) => {
      expect(s.topics.length, `${s.name}: ${s.topics.length} tiles`).toBeGreaterThanOrEqual(6);
      expect(s.topics.length, `${s.name}: ${s.topics.length} tiles`).toBeLessThanOrEqual(8);
    });
    expect(STRANDS.at(-1).name).toBe(STRIP);
  });

  it('gives every tile three to nine skills', () => {
    STRANDS.flatMap((s) => s.topics).forEach((t) => {
      const n = skillsInTopic(t).length;
      expect(n, `${t}: ${n} skills`).toBeGreaterThanOrEqual(3);
      expect(n, `${t}: ${n} skills`).toBeLessThanOrEqual(9);
    });
  });

  it('lists every catalogue topic in a strand', () => {
    expect(topicGroups().map((g) => g.name)).not.toContain('Other');
  });
});

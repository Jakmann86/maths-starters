import { describe, expect, it } from 'vitest';
import { skillIds, generateForSkill, skills, nearestBand, topics, skillsInTopic, nextSkillInTopic, prevSkillInTopic, stepThrough } from './skills';

describe('skill catalogue', () => {
  it('resolves every declared skill at every declared band', () => {
    skillIds.forEach((id) => {
      skills[id].difficulties.forEach((band) => {
        const q = generateForSkill(id, band);
        expect(q, `${id} at ${band}`).not.toBeNull();
        expect(q.instruction).toBeTruthy();
        expect(q.answer).toBeTruthy();
        // A forward or reverse question can carry its numbers on the figure
        // instead of in text (CLAUDE.md convention #2/#7) — every geometry
        // generator does this, so a visualization satisfies the requirement
        // just as questionMath/questionText would.
        expect(q.questionMath || q.questionText || q.visualization).toBeTruthy();
        expect(q.metadata.topic).toBe(id);
      });
    });
  });

  it('serves something for any band on any skill', () => {
    skillIds.forEach((id) => {
      ['foundation', 'core', 'stretch'].forEach((band) => {
        expect(nearestBand(id, band), `${id} at ${band}`).not.toBeNull();
        expect(generateForSkill(id, band)).not.toBeNull();
      });
    });
  });

  it('returns null rather than throwing for an unknown id', () => {
    expect(generateForSkill('not-a-skill', 'core')).toBeNull();
  });

  it('never returns JSX from a generator', () => {
    skillIds.forEach((id) => {
      const q = generateForSkill(id, 'core');
      expect(q.$$typeof).toBeUndefined();
      if (q.visualization) expect(q.visualization.$$typeof).toBeUndefined();
    });
  });
});

describe('topic grouping', () => {
  it('cycles through a multi-skill topic and wraps back to the first', () => {
    const ids = skillsInTopic('Equations');
    expect(ids.length).toBeGreaterThan(1);

    let current = null;
    ids.forEach((expected) => {
      current = nextSkillInTopic('Equations', current);
      expect(current).toBe(expected);
    });
    // one more step wraps back to the first
    expect(nextSkillInTopic('Equations', current)).toBe(ids[0]);
  });

  it('cycles backwards through a multi-skill topic and wraps from the first to the last', () => {
    const ids = skillsInTopic('Equations');
    let current = ids[ids.length - 1];
    [...ids].reverse().slice(1).forEach((expected) => {
      current = prevSkillInTopic('Equations', current);
      expect(current).toBe(expected);
    });
    // from the first, one step back wraps to the last
    expect(current).toBe(ids[0]);
    expect(prevSkillInTopic('Equations', ids[0])).toBe(ids[ids.length - 1]);
  });

  it('previous undoes next, and next undoes previous, everywhere', () => {
    topics().forEach((t) => skillsInTopic(t).forEach((id) => {
      expect(prevSkillInTopic(t, nextSkillInTopic(t, id))).toBe(id);
      expect(nextSkillInTopic(t, prevSkillInTopic(t, id))).toBe(id);
    }));
  });

  it('previous returns the first skill for a null or unknown currentSkillId, as next does', () => {
    const ids = skillsInTopic('Pythagoras and trigonometry');
    expect(prevSkillInTopic('Pythagoras and trigonometry', null)).toBe(ids[0]);
    expect(prevSkillInTopic('Pythagoras and trigonometry', undefined)).toBe(ids[0]);
    expect(prevSkillInTopic('Pythagoras and trigonometry', 'not-a-skill')).toBe(ids[0]);
  });

  // The catalogue has no one-skill topic (see below), so the one-skill and
  // empty cases are tested on the shared step itself.
  it('a single-skill list steps to itself either way; an empty one to null', () => {
    expect(stepThrough(['only'], 'only', 1)).toBe('only');
    expect(stepThrough(['only'], 'only', -1)).toBe('only');
    expect(stepThrough(['only'], null, -1)).toBe('only');
    expect(stepThrough([], 'x', 1)).toBeNull();
    expect(stepThrough([], 'x', -1)).toBeNull();
    expect(prevSkillInTopic('No such topic', 'x')).toBeNull();
  });

  // A single-skill topic makes › a no-op — that was the Indices topic's
  // defect before indices-zero-negative joined index-laws there. Assert the
  // property directly rather than hunting for an example: every topic must
  // hold at least two skills, so this can't silently reappear.
  it('never leaves a topic with only one skill', () => {
    topics().forEach((t) => {
      expect(skillsInTopic(t).length, t).toBeGreaterThan(1);
    });
  });

  it('returns the first skill for a null or unknown currentSkillId', () => {
    const ids = skillsInTopic('Pythagoras and trigonometry');
    expect(nextSkillInTopic('Pythagoras and trigonometry', null)).toBe(ids[0]);
    expect(nextSkillInTopic('Pythagoras and trigonometry', undefined)).toBe(ids[0]);
    expect(nextSkillInTopic('Pythagoras and trigonometry', 'not-a-skill')).toBe(ids[0]);
  });
});
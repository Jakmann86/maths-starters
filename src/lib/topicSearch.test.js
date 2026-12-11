import { describe, expect, test } from 'vitest';
import { fold, searchTopics } from './topicSearch.js';
import { topics, skillsInTopic, getSkill } from '../curriculum/skills.js';

const labels = (t) => skillsInTopic(t).map((id) => getSkill(id).label);
const lit = (r) => Object.keys(r).filter((t) => r[t].hit);

describe('topic search', () => {
  test('an empty query dims nothing', () => {
    expect(searchTopics('', topics(), labels)).toBeNull();
    expect(searchTopics('  ', topics(), labels)).toBeNull();
  });

  test('folds case, accents and punctuation', () => {
    expect(fold("Pythagoras' Théorème")).toBe('pythagoras theoreme');
    expect(fold('nth-term')).toBe('nth term');
  });

  test('a topic name lights its tile without naming a skill', () => {
    const r = searchTopics('pyth', topics(), labels);
    const hits = lit(r);
    expect(hits.length).toBeGreaterThan(0);
    hits.filter((t) => /pythagoras/i.test(t)).forEach((t) => expect(r[t].skills).toEqual([]));
  });

  test('every topic is found by its own name, and every skill by its label', () => {
    topics().forEach((t) => expect(searchTopics(t, topics(), labels)[t].hit).toBe(true));
    topics().forEach((t) => labels(t).forEach((label) => {
      expect(searchTopics(label, topics(), labels)[t].hit).toBe(true);
    }));
  });

  test('a skill lights a tile whose name does not match, and says which', () => {
    const r = searchTopics('cone', topics(), labels);
    const bySkill = lit(r).filter((t) => r[t].skills.length);
    expect(bySkill.length).toBeGreaterThan(0);
    bySkill.forEach((t) => r[t].skills.forEach((s) => expect(fold(s)).toMatch(/(^| )cone/)));
  });

  test('words match the start of a word, in any order', () => {
    expect(lit(searchTopics('zzzz', topics(), labels))).toEqual([]);
    const a = lit(searchTopics('circle area', topics(), labels));
    const b = lit(searchTopics('area circle', topics(), labels));
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(0);
  });
});

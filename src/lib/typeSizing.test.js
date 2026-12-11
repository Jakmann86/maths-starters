import { describe, expect, it } from 'vitest';
import { questionStep, stepSize, STEPS, visualLength } from './typeSizing';

// The four steps of DESIGN.md "Sizing standard", rule 1.
const step = (q, sentence) => STEPS[questionStep(q, sentence)].name;

describe('questionStep', () => {
  it('sets a line by its visible characters', () => {
    expect(step('3x + 2')).toBe('short');
    expect(step('x^2 + 7x + 12')).toBe('medium');
    expect(step('2(3x - 4) + 5(x + 1) - 3(2x - 7)')).toBe('long');
  });

  it('counts the boundaries: 12 short, 13 medium, 24 medium, 25 long', () => {
    expect(step('a'.repeat(12))).toBe('short');
    expect(step('a'.repeat(13))).toBe('medium');
    expect(step('a'.repeat(24))).toBe('medium');
    expect(step('a'.repeat(25))).toBe('long');
  });

  it('sets two lines Long and three or more Worded', () => {
    expect(step('x + y = 5\nx - y = 1')).toBe('long');
    expect(step('a\nb\nc')).toBe('worded');
  });

  it('sets a sentence Worded however short', () => {
    expect(step('How many?', true)).toBe('worded');
  });

  it('counts a fraction by its wider half, and a log by what it shows', () => {
    expect(step('\\frac{15}{9y}')).toBe('short');
    expect(visualLength('\\log_{2} x + \\log_{2}(x + 6) = 4')).toBe(visualLength('logabc x + logabc(x + 6) = 4') - 4);
  });
});

describe('stepSize', () => {
  it('is the step in cqh of the 483px slot content box', () => {
    expect(stepSize(0)).toBe(`${+(5600 / 483).toFixed(3)}cqh`);
    expect(STEPS.map((s) => s.px)).toEqual([56, 50, 44, 38]);
  });
});

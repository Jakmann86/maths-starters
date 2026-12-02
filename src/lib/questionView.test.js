// worded(): which question lines are set as prose in Archivo rather than
// in KaTeX (SPEC.md §6).
import { describe, expect, it } from 'vitest';
import { worded } from './questionView.js';

describe('worded', () => {
  it('takes words and numbers', () => {
    expect(worded('12 \\text{ and } 20')).toBe('12 and 20');
    expect(worded('\\text{departs at } 16{:}35')).toBe('departs at 16:35');
    expect(worded('5.47\\text{ tonnes} \\to \\text{kg}')).toBe('5.47 tonnes → kg');
    expect(worded('10\\% \\text{ of the original amount is } 46')).toBe('10% of the original amount is 46');
  });

  it('sets a minus sign as a true minus, and leaves a hyphen in a word', () => {
    expect(worded('\\text{through } (-3, 6)')).toBe('through (−3, 6)');
    expect(worded('10{:}57 \\text{ pm} \\ \\to \\ \\text{24-hour clock}')).toBe('10:57 pm → 24-hour clock');
  });

  it('keeps each line', () => {
    expect(worded('\\text{gradient } 4\n\\text{through } (1, 2)')).toBe('gradient 4\nthrough (1, 2)');
  });

  it('leaves maths to KaTeX', () => {
    expect(worded('\\text{mean} = 20')).toBeNull();
    expect(worded('A(5, -4) \\text{ and } B(3, 1)')).toBeNull();
    expect(worded('\\text{gradient } \\frac{4}{3}')).toBeNull();
    expect(worded('\\text{Volume} = 288\\text{ m}^3')).toBeNull();
    expect(worded('3x + 2')).toBeNull();
    expect(worded('16{:}35')).toBeNull();
  });

  it('takes a whole question or none of it, so a box never mixes faces', () => {
    expect(worded('\\text{vertex } (5, 0)\nx\\text{-intercepts } -2 \\text{ and } 6')).toBeNull();
  });
});

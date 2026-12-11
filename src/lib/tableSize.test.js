import { describe, expect, test } from 'vitest';
import { cellLines, tableLayout, TABLE_ROW, TABLE_ROW_2 } from './tableSize.js';

describe('table standard', () => {
  test('a cell of words over 10 characters goes on two lines, at the space nearest its middle', () => {
    expect(cellLines('Cumulative frequency')).toEqual(['Cumulative', 'frequency']);
    expect(cellLines('Number of people at the station')).toEqual(['Number of people', 'at the station']);
    expect(cellLines('Frequency')).toEqual(['Frequency']);
  });

  test('a cell with a digit, or without a space, stays whole', () => {
    expect(cellLines('20 ≤ t < 30')).toEqual(['20 ≤ t < 30']);
    expect(cellLines('quantitative')).toEqual(['quantitative']);
  });

  test('a wrapped cell sets its column by its longer line, and its row is two lines tall', () => {
    const L = tableLayout({ header: 'row', rows: [['Time (t min)', 'Frequency', 'Cumulative frequency'], ['20 ≤ t < 30', '6', '']] });
    expect(L.widths).toEqual([173, 173, 173]);
    expect(L.rowHeights).toEqual([TABLE_ROW_2, TABLE_ROW]);
    expect(L.band).toBe(false);
  });

  test('a solution cell that wraps makes its row tall before the reveal', () => {
    const L = tableLayout({ header: 'row', rows: [['Variable', 'Reason'], ['Mass', '']], solution: [['', ''], ['', 'a name, not an amount']] });
    expect(L.rowHeights[1]).toBe(TABLE_ROW_2);
  });
});

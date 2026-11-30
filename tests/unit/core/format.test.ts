import { describe, expect, it } from 'vitest';
import {
  formatDuration,
  formatFixed,
  formatLiters,
  formatNumber,
  formatPace,
  formatSigned,
  formatSmart,
  pad2,
  parseNumber,
  toInputValue,
} from '../../../src/core/format';

describe('parseNumber', () => {
  it.each([
    ['1,5', 1.5],
    ['1.5', 1.5],
    ['2.200', 2200],
    ['1.234.567', 1234567],
    ['1.234,5', 1234.5],
    [' 12 ', 12],
    ['1 000', 1000],
    [42, 42],
    ['-3,25', -3.25],
    ['-2.500', -2500],
    ['0.114', 0.114],
    [0.114, 0.114],
    [1.234, 1.234],
  ])('parses %j as %d', (input, expected) => {
    expect(parseNumber(input)).toBe(expected);
  });

  it.each([[''], ['abc'], [null], [undefined], [NaN], [Infinity], [{}]])('returns 0 for %j', (input) => {
    expect(parseNumber(input)).toBe(0);
  });
});

describe('number formatting (German locale)', () => {
  it('formats with thousands separator and decimal comma', () => {
    expect(formatNumber(2200)).toBe('2.200');
    expect(formatNumber(1.25, 1)).toBe('1,3');
    expect(formatNumber(NaN)).toBe('0');
  });

  it('formats with a fixed number of decimals', () => {
    expect(formatFixed(77)).toBe('77,0');
    expect(formatFixed(1.005, 2)).toBe('1,01');
  });

  it('formats values for input fields without thousands separator', () => {
    expect(toInputValue(2200)).toBe('2200');
    expect(toInputValue(82.456)).toBe('82,46');
    expect(toInputValue('x')).toBe('');
  });

  it('uses one decimal only for small values', () => {
    expect(formatSmart(3.44)).toBe('3,4');
    expect(formatSmart(12.6)).toBe('13');
  });

  it('formats millilitres as litres', () => {
    expect(formatLiters(1500)).toBe('1,5');
    expect(formatLiters(250)).toBe('0,25');
  });

  it('formats signed differences with a real minus sign', () => {
    expect(formatSigned(1.25)).toBe('+1,3');
    expect(formatSigned(-0.4)).toBe('−0,4');
    expect(formatSigned(0)).toBe('±0,0');
  });

  it('formats pace and duration', () => {
    expect(formatPace(5.5)).toBe('5:30');
    expect(formatPace(4.999)).toBe('5:00');
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(65)).toBe('1 h 05 min');
    expect(pad2(7)).toBe('07');
  });
});

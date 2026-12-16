import { evaluate } from './condition';

describe('evaluate', () => {
  it('equals / not_equals compare text exactly', () => {
    expect(evaluate('bug', 'equals', 'bug')).toBe(true);
    expect(evaluate('bug', 'equals', 'Bug')).toBe(false);
    expect(evaluate('bug', 'not_equals', 'feature')).toBe(true);
    expect(evaluate('bug', 'not_equals', 'bug')).toBe(false);
  });

  it('contains looks for the right side inside the left side', () => {
    expect(evaluate('Login bug', 'contains', 'bug')).toBe(true);
    expect(evaluate('Login bug', 'contains', 'crash')).toBe(false);
  });

  it('greater_than / less_than compare numbers, not text', () => {
    // As text, "10" < "9" (it compares "1" with "9"): as numbers it is the opposite
    expect(evaluate('10', 'greater_than', '9')).toBe(true);
    expect(evaluate('5', 'greater_than', '10')).toBe(false);
    expect(evaluate('2.5', 'less_than', '3')).toBe(true);
    expect(evaluate('3', 'less_than', '3')).toBe(false);
  });

  it('throws when a number comparison gets something else', () => {
    expect(() => evaluate('abc', 'greater_than', '3')).toThrow(
      '"abc" is not a number',
    );
    expect(() => evaluate('3', 'less_than', '')).toThrow('is not a number');
  });
});

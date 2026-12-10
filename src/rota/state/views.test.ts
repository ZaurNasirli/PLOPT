import { describe, expect, it } from 'vitest';
import { stepChoice } from './views';

describe('stepChoice (‹ › buttons of a filter)', () => {
  const regions = ['Bakı', 'Gəncə', 'Sumqayıt'];

  it('steps from "all" to the first or the last value', () => {
    expect(stepChoice(regions, [], 1)).toEqual(['Bakı']);
    expect(stepChoice(regions, [], -1)).toEqual(['Sumqayıt']);
  });

  it('steps to the neighbour and back to "all" past either end', () => {
    expect(stepChoice(regions, ['Bakı'], 1)).toEqual(['Gəncə']);
    expect(stepChoice(regions, ['Gəncə'], -1)).toEqual(['Bakı']);
    expect(stepChoice(regions, ['Sumqayıt'], 1)).toEqual([]);
    expect(stepChoice(regions, ['Bakı'], -1)).toEqual([]);
  });

  it('with several values picked, steps from the last one forward and from the first one back', () => {
    expect(stepChoice(regions, ['Bakı', 'Gəncə'], 1)).toEqual(['Sumqayıt']);
    expect(stepChoice(regions, ['Gəncə', 'Sumqayıt'], -1)).toEqual(['Bakı']);
  });

  it('ignores picked values that are no longer among the options', () => {
    expect(stepChoice(regions, ['Şəki'], 1)).toEqual(['Bakı']);
    expect(stepChoice([], ['Şəki'], 1)).toEqual(['Şəki']);
  });
});

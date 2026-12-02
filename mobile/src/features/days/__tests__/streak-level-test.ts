import { getStreakLevel } from '../utils';

describe('getStreakLevel', () => {
  it('starts at level 1 with the first milestone (3 days) ahead', () => {
    expect(getStreakLevel(0)).toEqual({ level: 1, next: 3, progress: 0, toNext: 3 });
  });

  it('fills toward the next milestone from the last one reached', () => {
    // 3 and 7 reached → level 3; next is 14, and 10 is 3/7 of the way from 7.
    expect(getStreakLevel(10)).toEqual({ level: 3, next: 14, progress: 3 / 7, toNext: 4 });
  });

  it('levels up exactly on a milestone', () => {
    expect(getStreakLevel(7)).toMatchObject({ level: 3, next: 14, progress: 0, toNext: 7 });
  });

  it('caps at the last milestone: max level, full bar, nothing next', () => {
    expect(getStreakLevel(365)).toEqual({ level: 9, next: null, progress: 1, toNext: 0 });
    expect(getStreakLevel(1000)).toEqual({ level: 9, next: null, progress: 1, toNext: 0 });
  });
});

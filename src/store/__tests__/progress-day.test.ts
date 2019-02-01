// Day-bucketing is LOCAL calendar day. This pins the UTC/local mismatch behind
// a real bug: on a UTC+5:30 morning, `setHours(0,0,0,0)` + toISOString() put
// local midnight on yesterday's UTC stamp, so the streak walk started at
// yesterday and never counted today (hero said "best 3 · current 2").
import { describe, expect, it } from 'vitest';
import { currentStreak, localDateKey } from '../progress';

describe('localDateKey', () => {
  it('buckets a date by its local calendar day', () => {
    expect(localDateKey(new Date(2026, 9, 19, 10, 30))).toBe('2026-10-19');
    expect(localDateKey(new Date(2026, 0, 2, 0, 5))).toBe('2026-01-02');
  });
});

describe('currentStreak', () => {
  const today = new Date(2026, 9, 19, 10, 30); // Mon Oct 19 2026, local

  it('counts today and its contiguous past', () => {
    const goals = { '2026-10-19': 5, '2026-10-18': 7, '2026-10-17': 4 };
    expect(currentStreak(goals, today)).toBe(3);
  });

  it('survives a cold today until bedtime', () => {
    const goals = { '2026-10-18': 7, '2026-10-17': 4 };
    expect(currentStreak(goals, today)).toBe(2);
  });

  it('starts at one after a gap', () => {
    const goals = { '2026-10-19': 5, '2026-10-15': 9 };
    expect(currentStreak(goals, today)).toBe(1);
  });

  it('is zero with nothing behind today', () => {
    expect(currentStreak({}, today)).toBe(0);
  });
});

// commit-69: test(store): progress day bucketing tests

// commit-66: test(store): progress day bucketing tests

// c65: test(store): progress day bucketing tests

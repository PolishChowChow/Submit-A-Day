import type { Day } from '../types';
import { buildCompletionSeries } from '../completion-series';

const TODAY = '2026-12-02'; // a Wednesday

function day(date: string, completed: number, total = 5): Day {
  return {
    id: `d-${date}`,
    date,
    createdAt: `${date}T20:00:00.000Z`,
    tasks: Array.from({ length: total }, (_, i) => ({
      taskId: `t${i}`,
      title: `Task ${i}`,
      completed: i < completed,
    })),
  };
}

describe('buildCompletionSeries', () => {
  const days = [
    day('2026-12-02', 3),
    day('2026-12-01', 5),
    day('2026-11-28', 1),
    day('2026-11-03', 2),
    day('2026-06-15', 4),
    day('2025-11-30', 9, 9), // older than a year: outside every range
  ];

  it('week: one bar per day for the last 7 days, oldest first, 0 for days not submitted', () => {
    const series = buildCompletionSeries(days, 'week', TODAY);

    expect(series.buckets.map((b) => b.key)).toEqual([
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
    expect(series.buckets.map((b) => b.value)).toEqual([0, 0, 1, 0, 0, 5, 3]);
    expect(series.buckets.at(-1)).toMatchObject({ submitted: 1, possible: 5 });
    expect(series.total).toBe(9);
    expect(series.unit).toBe('day');
  });

  it('month: 30 daily bars, only some labelled so they stay readable', () => {
    const series = buildCompletionSeries(days, 'month', TODAY);

    expect(series.buckets).toHaveLength(30);
    expect(series.buckets[0]!.key).toBe('2026-11-03');
    expect(series.buckets[0]!.value).toBe(2);
    expect(series.total).toBe(2 + 1 + 5 + 3);
    const labelled = series.buckets.filter((b) => b.label !== '');
    expect(labelled.length).toBeGreaterThan(3);
    expect(labelled.length).toBeLessThan(10);
    // Every bar still has its full description for the tooltip and the table.
    expect(series.buckets.every((b) => b.description.length > 0)).toBe(true);
  });

  it('year: 12 monthly totals ending with this month', () => {
    const series = buildCompletionSeries(days, 'year', TODAY);

    expect(series.buckets.map((b) => b.key)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    const byKey = Object.fromEntries(series.buckets.map((b) => [b.key, b.value]));
    expect(byKey['2026-12']).toBe(8);
    expect(byKey['2026-11']).toBe(1 + 2);
    expect(byKey['2026-06']).toBe(4);
    expect(byKey['2026-01']).toBe(0);
    expect(series.buckets.find((b) => b.key === '2026-11')).toMatchObject({ submitted: 2 });
    expect(series.unit).toBe('month');
  });

  it('averages per day across the whole range, submitted or not', () => {
    // 9 tasks over 7 days.
    expect(buildCompletionSeries(days, 'week', TODAY).averagePerDay).toBeCloseTo(9 / 7);
  });

  it('handles no submissions at all', () => {
    const series = buildCompletionSeries([], 'month', TODAY);
    expect(series.total).toBe(0);
    expect(series.buckets.every((b) => b.value === 0)).toBe(true);
    expect(series.max).toBe(0);
  });
});

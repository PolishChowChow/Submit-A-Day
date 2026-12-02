import type { Day } from './types';
import { addDays, parseIsoDate, toIsoDate } from './utils';

/** The chart's time scales. */
export type ChartRange = 'week' | 'month' | 'year';

export const CHART_RANGES: { value: ChartRange; label: string; span: string }[] = [
  { value: 'week', label: 'Week', span: 'the last 7 days' },
  { value: 'month', label: 'Month', span: 'the last 30 days' },
  { value: 'year', label: 'Year', span: 'the last 12 months' },
];

export type CompletionBucket = {
  /** `YYYY-MM-DD` (daily bars) or `YYYY-MM` (monthly bars). */
  key: string;
  /** Axis label; '' for bars left unlabelled so the axis stays readable. */
  label: string;
  /** Tasks completed in this bucket. */
  value: number;
  /** Days submitted in this bucket (0 or 1 for a daily bar). */
  submitted: number;
  /** Tasks on the checklists of those submitted days. */
  possible: number;
  /** Full sentence for the tooltip and the table, e.g. "Tue, Dec 1: 5 of 5 tasks". */
  description: string;
};

export type CompletionSeries = {
  range: ChartRange;
  unit: 'day' | 'month';
  buckets: CompletionBucket[];
  total: number;
  max: number;
  /** Total divided by every day in the range, submitted or not. */
  averagePerDay: number;
};

const shortDate = (iso: string) =>
  parseIsoDate(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function dailyBuckets(byDate: Map<string, Day>, today: string, count: number, range: ChartRange) {
  const buckets: CompletionBucket[] = [];
  for (let back = count - 1; back >= 0; back--) {
    const iso = addDays(today, -back);
    const submission = byDate.get(iso);
    const value = submission?.tasks.filter((task) => task.completed).length ?? 0;
    const possible = submission?.tasks.length ?? 0;
    const date = parseIsoDate(iso);
    const label =
      range === 'week'
        ? date.toLocaleDateString(undefined, { weekday: 'short' })
        : // Month view: label every 5th day, counting back from today, so today is labelled.
          back % 5 === 0
          ? String(date.getDate())
          : '';
    buckets.push({
      key: iso,
      label,
      value,
      submitted: submission ? 1 : 0,
      possible,
      description: submission
        ? `${shortDate(iso)}: ${value} of ${plural(possible, 'task')}`
        : `${shortDate(iso)}: not submitted`,
    });
  }
  return buckets;
}

function monthlyBuckets(days: readonly Day[], today: string) {
  const end = parseIsoDate(today);
  const buckets: CompletionBucket[] = [];
  for (let back = 11; back >= 0; back--) {
    const first = new Date(end.getFullYear(), end.getMonth() - back, 1);
    const key = toIsoDate(first).slice(0, 7);
    const inMonth = days.filter((day) => day.date.slice(0, 7) === key && day.date <= today);
    const value = inMonth.reduce(
      (sum, day) => sum + day.tasks.filter((t) => t.completed).length,
      0
    );
    const possible = inMonth.reduce((sum, day) => sum + day.tasks.length, 0);
    const name = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    buckets.push({
      key,
      label: first.toLocaleDateString(undefined, { month: 'narrow' }),
      value,
      submitted: inMonth.length,
      possible,
      description: `${name}: ${plural(value, 'task')} on ${plural(inMonth.length, 'submitted day')}`,
    });
  }
  return buckets;
}

/**
 * Tasks completed over time, for the History chart. Days without a submission count as 0, so
 * gaps show. Week and month: one bar per day; year: one bar per calendar month (its total),
 * ending with the current month. Oldest first.
 */
export function buildCompletionSeries(
  days: readonly Day[],
  range: ChartRange,
  today: string
): CompletionSeries {
  const byDate = new Map(days.map((day) => [day.date.slice(0, 10), day]));

  let buckets: CompletionBucket[];
  let spanDays: number;
  if (range === 'year') {
    buckets = monthlyBuckets(days, today);
    const end = parseIsoDate(today);
    const start = new Date(end.getFullYear(), end.getMonth() - 11, 1);
    spanDays = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  } else {
    spanDays = range === 'week' ? 7 : 30;
    buckets = dailyBuckets(byDate, today, spanDays, range);
  }

  const total = buckets.reduce((sum, bucket) => sum + bucket.value, 0);
  return {
    range,
    unit: range === 'year' ? 'month' : 'day',
    buckets,
    total,
    max: Math.max(0, ...buckets.map((bucket) => bucket.value)),
    averagePerDay: total / spanDays,
  };
}

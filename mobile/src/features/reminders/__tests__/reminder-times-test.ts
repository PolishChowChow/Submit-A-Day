import { planReminderTimes } from '../reminder-times';

/** Local time, like the phone's clock. */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute);
const days = (times: Date[]) =>
  times.map((t) => `${t.getDate()} ${t.getHours()}:${t.getMinutes()}`);

describe('planReminderTimes', () => {
  it('plans 18:00 today and on each of the next days', () => {
    expect(days(planReminderTimes({ now: at(10, 9), todaySubmitted: false, count: 3 }))).toEqual([
      '10 18:0',
      '11 18:0',
      '12 18:0',
    ]);
  });

  it('skips today once it is submitted', () => {
    expect(days(planReminderTimes({ now: at(10, 9), todaySubmitted: true, count: 3 }))).toEqual([
      '11 18:0',
      '12 18:0',
    ]);
  });

  it("skips today when it's already past 18:00 (no reminder in the past)", () => {
    expect(
      days(planReminderTimes({ now: at(10, 18, 1), todaySubmitted: false, count: 2 }))
    ).toEqual(['11 18:0']);
  });

  it('crosses month ends correctly', () => {
    expect(days(planReminderTimes({ now: at(30, 9), todaySubmitted: true, count: 2 }))).toEqual([
      '1 18:0',
    ]);
  });
});

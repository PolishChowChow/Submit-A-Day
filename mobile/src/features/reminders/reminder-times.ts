/** Hour (local time) of the "time to submit your day" reminder. */
export const REMINDER_HOUR = 18;

/** How many evenings ahead are scheduled. Opening the app tops the list up again. */
export const REMINDER_DAYS = 7;

type PlanOptions = {
  now: Date;
  /** Today already submitted: no reminder today. */
  todaySubmitted: boolean;
  /** Evenings to cover, starting today. */
  count?: number;
  hour?: number;
};

/**
 * The reminder times to schedule: `hour`:00 local time today and on the following days. Today is
 * left out once it's submitted or its reminder time has passed.
 */
export function planReminderTimes({
  now,
  todaySubmitted,
  count = REMINDER_DAYS,
  hour = REMINDER_HOUR,
}: PlanOptions): Date[] {
  const times: Date[] = [];
  for (let offset = 0; offset < count; offset++) {
    // new Date(y, m, d + offset) rolls over month and year ends.
    const time = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, 0, 0);
    if (offset === 0 && (todaySubmitted || time <= now)) continue;
    times.push(time);
  }
  return times;
}

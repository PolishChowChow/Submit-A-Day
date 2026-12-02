/** Keys for non-secret app data kept on the device (see local-store). */
export const LocalKeys = {
  /** Today's ticked habits, before the day is submitted: `{ date, taskIds }`. */
  checklist: 'checklist.today',
} as const;

export type LocalKey = (typeof LocalKeys)[keyof typeof LocalKeys];

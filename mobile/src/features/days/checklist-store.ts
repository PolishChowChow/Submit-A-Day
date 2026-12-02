import { LocalKeys, localStore } from '@/lib/local-store';

/**
 * Today's ticked habits, kept on the device while the day isn't submitted yet: leave the app and
 * come back later, and the ticks are still there. One record only (`{ date, taskIds }`): a new day
 * starts fresh, and submitting (or signing out) forgets it.
 *
 * Storage errors are ignored: the checklist still works, it just won't remember.
 */
type SavedChecklist = { date: string; taskIds: string[] };

function parse(raw: string | null): SavedChecklist | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<SavedChecklist>;
    if (typeof value.date !== 'string' || !Array.isArray(value.taskIds)) return null;
    return { date: value.date, taskIds: value.taskIds.filter((id) => typeof id === 'string') };
  } catch {
    return null;
  }
}

/** The ticks saved for `date`. Anything saved for another day is dropped. */
export async function loadChecklist(date: string): Promise<string[]> {
  try {
    const saved = parse(await localStore.get(LocalKeys.checklist));
    if (saved?.date === date) return saved.taskIds;
    if (saved) await localStore.remove(LocalKeys.checklist);
  } catch {
    // Unreadable store: start with nothing ticked.
  }
  return [];
}

export async function saveChecklist(date: string, taskIds: readonly string[]): Promise<void> {
  try {
    await localStore.set(LocalKeys.checklist, JSON.stringify({ date, taskIds: [...taskIds] }));
  } catch {
    // Not remembered this time; the next tick tries again.
  }
}

export async function clearChecklist(): Promise<void> {
  try {
    await localStore.remove(LocalKeys.checklist);
  } catch {
    // Nothing to do: a stale record is dropped on the next load anyway (other date).
  }
}

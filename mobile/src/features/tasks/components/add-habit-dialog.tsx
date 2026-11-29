import { Dialog } from '@/components/ui';

import type { Task } from '../types';
import { HabitForm, useHabitForm } from './habit-form';

type AddHabitDialogProps = {
  open: boolean;
  onClose: () => void;
  /** After a successful save (the dialog then closes), e.g. to confirm it on screen. */
  onAdded?: (task: Task) => void;
};

/**
 * "Add a habit" in a modal dialog.
 * - Save: creates the habit and closes. On failure (validation, server message, no connection)
 *   it stays open with the error and the text, so Save again retries.
 * - Cancel / backdrop / Android back / Escape on web: closes and keeps the text as a draft on
 *   the device, filled in next time (see useHabitForm).
 */
export function AddHabitDialog({ open, onClose, onAdded }: AddHabitDialogProps) {
  const form = useHabitForm({
    active: open,
    onSaved: (task) => {
      onClose();
      onAdded?.(task);
    },
    onCancelled: onClose,
  });

  return (
    <Dialog open={open} onClose={form.cancel} title="Add a habit">
      <HabitForm form={form} />
    </Dialog>
  );
}

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Button, XStack } from 'tamagui';

import { FormError, TextField } from '@/components/form';
import { PrimaryButton } from '@/components/ui';
import { storage, StorageKeys } from '@/lib/storage';

import { useCreateTask } from '../queries';
import type { CreateTaskInput, Task } from '../types';

/** Same limits as the server's CreateTaskDto. */
const titleRules = {
  validate: (value: string) => value.trim().length > 0 || 'Name your habit',
  maxLength: { value: 200, message: 'Keep it under 200 characters' },
};

/*
 * The draft is a convenience: if the device storage fails, the form still works, it just won't
 * remember the text. So storage errors are swallowed (and logged in development).
 */
const logStorageError = (error: unknown) => {
  if (__DEV__) console.warn('Habit draft storage failed', error);
};

const loadDraft = () => storage.get(StorageKeys.habitDraft).catch(logStorageError);

const saveDraft = (title: string) =>
  (title.trim()
    ? storage.set(StorageKeys.habitDraft, title)
    : storage.remove(StorageKeys.habitDraft)
  ).catch(logStorageError);

const clearDraft = () => storage.remove(StorageKeys.habitDraft).catch(logStorageError);

type UseHabitFormOptions = {
  /** True while the form is on screen: each time it turns on, the saved draft is filled in. */
  active: boolean;
  /** After a successful save. */
  onSaved: (task: Task) => void;
  /** After Cancel (the text is already stored as a draft). */
  onCancelled: () => void;
};

/**
 * State and actions for "Add a habit", shared by the Add habit dialog and the Edit habits
 * dialog's add view.
 * - save: validates, creates, clears the draft. On failure the error and the text stay, so
 *   saving again retries.
 * - cancel: keeps the text on the device (SecureStore on iOS/Android, localStorage on web),
 *   filled in next time, even after a restart. Ignored while a save is running (the habit may
 *   already exist; keeping it as a draft too would invite a duplicate).
 */
export function useHabitForm({ active, onSaved, onCancelled }: UseHabitFormOptions) {
  const createTask = useCreateTask();
  const { reset: resetMutation, isPending } = createTask;
  const { control, handleSubmit, reset, getValues, setValue, clearErrors } =
    useForm<CreateTaskInput>({ defaultValues: { title: '' } });

  // Each time it shows: the saved draft filled in (unless something is already typed, e.g. the
  // user started before storage answered).
  useEffect(() => {
    if (!active) return;
    let current = true;
    void loadDraft().then((saved) => {
      if (current && saved && !getValues('title')) setValue('title', saved);
    });
    return () => {
      current = false;
    };
  }, [active, getValues, setValue]);

  // Leaving (either way) clears the error, so the next time starts clean.
  const leave = () => {
    resetMutation();
    clearErrors();
  };

  const cancel = () => {
    if (isPending) return;
    void saveDraft(getValues('title'));
    leave();
    onCancelled();
  };

  const save = () =>
    void handleSubmit((values) =>
      createTask.mutate(
        { title: values.title.trim() },
        {
          onSuccess: (task) => {
            reset({ title: '' });
            void clearDraft();
            leave();
            onSaved(task);
          },
        }
      )
    )();

  return { control, save, cancel, isPending, error: createTask.error?.message };
}

type HabitFormProps = {
  form: ReturnType<typeof useHabitForm>;
};

/** The field, error and Cancel / Save buttons for a `useHabitForm`. */
export function HabitForm({ form }: HabitFormProps) {
  return (
    <>
      <TextField
        control={form.control}
        name="title"
        label="New habit"
        rules={titleRules}
        placeholder="e.g. Drink 2L of water"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={form.save}
      />
      <FormError message={form.error} />
      <XStack gap="3" justifyContent="flex-end">
        <Button
          variant="outlined"
          onPress={form.cancel}
          disabled={form.isPending}
          aria-label="Cancel"
        >
          Cancel
        </Button>
        <PrimaryButton size="md" onPress={form.save} loading={form.isPending} aria-label="Save">
          Save
        </PrimaryButton>
      </XStack>
    </>
  );
}

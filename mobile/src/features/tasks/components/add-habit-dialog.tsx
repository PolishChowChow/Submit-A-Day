import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet } from 'react-native';
import { Button, H4, XStack, YStack } from 'tamagui';

import { FormError, TextField } from '@/components/form';
import { PrimaryButton } from '@/components/ui';
import { storage, StorageKeys } from '@/lib/storage';

import { useCreateTask } from '../queries';
import type { CreateTaskInput } from '../types';

/** Same limits as the server's CreateTaskDto. */
const titleRules = {
  validate: (value: string) => value.trim().length > 0 || 'Name your habit',
  maxLength: { value: 200, message: 'Keep it under 200 characters' },
};

/*
 * The draft is a convenience: if the device storage fails, the dialog still works, it just won't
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

type AddHabitDialogProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * "Add a habit" in a modal dialog.
 * - Save: creates the habit and closes. On failure (validation, server message, no connection)
 *   it stays open with the error and the text, so Save again retries.
 * - Cancel / backdrop / Android back / Escape on web: closes and keeps the text on the device
 *   (SecureStore on iOS/Android, localStorage on web), filled in next time, even after a restart.
 */
export function AddHabitDialog({ open, onClose }: AddHabitDialogProps) {
  const createTask = useCreateTask();
  const { reset: resetMutation, isPending } = createTask;
  const { control, handleSubmit, reset, getValues, setValue, clearErrors } =
    useForm<CreateTaskInput>({ defaultValues: { title: '' } });

  // Each time it opens: no leftover error from last time, and the saved draft filled in
  // (unless something is already typed, e.g. the user started before storage answered).
  useEffect(() => {
    if (!open) return;
    resetMutation();
    clearErrors();
    let active = true;
    void loadDraft().then((saved) => {
      if (active && saved && !getValues('title')) setValue('title', saved);
    });
    return () => {
      active = false;
    };
  }, [open, resetMutation, clearErrors, getValues, setValue]);

  const cancel = () => {
    // Mid-request the habit may already be created; closing now could leave a duplicate draft.
    if (isPending) return;
    void saveDraft(getValues('title'));
    onClose();
  };

  const save = () =>
    void handleSubmit((values) =>
      createTask.mutate(
        { title: values.title.trim() },
        {
          onSuccess: () => {
            reset({ title: '' });
            void clearDraft();
            onClose();
          },
        }
      )
    )();

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={cancel}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Tapping outside the card = Cancel. Hidden from screen readers: they use Cancel. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={cancel}
          accessible={false}
          importantForAccessibility="no"
        />
        <YStack
          role="dialog"
          aria-modal
          aria-label="Add a habit"
          width="100%"
          maxWidth={480}
          alignSelf="center"
          gap="3"
          padding="4"
          borderRadius="4"
          backgroundColor="background"
        >
          <H4>Add a habit</H4>
          <TextField
            control={control}
            name="title"
            label="New habit"
            rules={titleRules}
            placeholder="e.g. Drink 2L of water"
            autoFocus
            returnKeyType="done"
            onSubmitEditing={save}
          />
          <FormError message={createTask.error?.message} />
          <XStack gap="3" justifyContent="flex-end">
            <Button variant="outlined" onPress={cancel} disabled={isPending} aria-label="Cancel">
              Cancel
            </Button>
            <PrimaryButton size="md" onPress={save} loading={isPending} aria-label="Save">
              Save
            </PrimaryButton>
          </XStack>
        </YStack>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
});

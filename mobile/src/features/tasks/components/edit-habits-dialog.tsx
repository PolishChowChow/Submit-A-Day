import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Platform, ScrollView } from 'react-native';
import { Button, Paragraph, Separator, Spinner, XStack, YStack } from 'tamagui';

import { FormError } from '@/components/form';
import { Dialog, PrimaryButton, QueryState } from '@/components/ui';

import { useDeleteTask, useReorderTasks, useTasks } from '../queries';
import type { Task } from '../types';
import { AddHabitDialog } from './add-habit-dialog';

/**
 * The editor has two views, the list and "Delete habit?". Back / backdrop / Escape on the
 * confirmation step back to the list; on the list they close the editor.
 */
type View = { name: 'list' } | { name: 'delete'; task: Task };

const TITLES: Record<View['name'], string> = {
  list: 'Edit habits',
  delete: 'Delete habit?',
};

type EditHabitsDialogProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * "Edit habits": reorder (↑ / ↓), delete (after confirming) and add, without leaving the screen.
 *
 * "Add habit" is a step out and back: the editor closes, the regular Add habit dialog opens, and
 * leaving it either way (Save, Cancel, back, tapping outside) brings the editor back, with the
 * new habit at the end. Only one dialog is on screen at a time (no dialog over a dialog).
 */
export function EditHabitsDialog({ open, onClose }: EditHabitsDialogProps) {
  const [view, setView] = useState<View>({ name: 'list' });
  const [adding, setAdding] = useState(false);
  const toList = () => setView({ name: 'list' });

  const tasks = useTasks();
  const reorder = useReorderTasks();
  const deleteTask = useDeleteTask();

  const closeDialog = () => {
    reorder.reset();
    setAdding(false);
    toList();
    onClose();
  };

  // Leaves the confirmation; blocked while the delete runs (the answer decides where to go).
  const leaveDelete = () => {
    if (deleteTask.isPending) return;
    deleteTask.reset();
    toList();
  };

  const confirmDelete = (task: Task) =>
    deleteTask.mutate(task.id, {
      onSuccess: () => {
        deleteTask.reset();
        toList();
      },
      // Already deleted (e.g. on another device): the list refetches, nothing left to confirm.
      onError: (error) => {
        if (error.status === 404) {
          deleteTask.reset();
          toList();
        }
      },
    });

  const move = (list: Task[], index: number, by: -1 | 1) => {
    const ids = list.map((task) => task.id);
    [ids[index], ids[index + by]] = [ids[index + by]!, ids[index]!];
    reorder.mutate(ids);
  };

  const back = view.name === 'list' ? closeDialog : leaveDelete;

  return (
    <>
      <Dialog open={open && !adding} onClose={back} title={TITLES[view.name]}>
        {view.name === 'delete' ? (
          <>
            <Paragraph color="placeholder-color">
              &quot;{view.task.title}&quot; will be removed from your daily checklist. Days you
              already submitted keep it.
            </Paragraph>
            <FormError message={deleteTask.error?.message} />
            <XStack gap="3" justifyContent="flex-end">
              <Button
                variant="outlined"
                onPress={leaveDelete}
                disabled={deleteTask.isPending}
                aria-label="Cancel"
              >
                Cancel
              </Button>
              <Button
                variant="outlined"
                borderColor="danger"
                color="danger"
                fontWeight="700"
                onPress={() => confirmDelete(view.task)}
                disabled={deleteTask.isPending}
                icon={deleteTask.isPending ? <Spinner color="danger" /> : undefined}
                aria-label="Delete"
                aria-busy={deleteTask.isPending}
              >
                Delete
              </Button>
            </XStack>
          </>
        ) : (
          <>
            <QueryState
              query={tasks}
              isEmpty={(list) => list.length === 0}
              emptyMessage="No habits yet. Add one below."
            >
              {(list) => (
                <ScrollView style={{ maxHeight: 360 }}>
                  {list.map((task, index) => (
                    <YStack key={task.id}>
                      {index > 0 ? <Separator borderColor="border-color" /> : null}
                      <XStack alignItems="center" gap="1" paddingVertical="1">
                        <Paragraph flex={1} color="color">
                          {task.title}
                        </Paragraph>
                        <IconButton
                          icon={<ChevronUp size={18} />}
                          label={`Move ${task.title} up`}
                          onPress={() => move(list, index, -1)}
                          disabled={index === 0 || reorder.isPending}
                        />
                        <IconButton
                          icon={<ChevronDown size={18} />}
                          label={`Move ${task.title} down`}
                          onPress={() => move(list, index, 1)}
                          disabled={index === list.length - 1 || reorder.isPending}
                        />
                        <IconButton
                          icon={<Trash2 size={18} />}
                          label={`Delete ${task.title}`}
                          onPress={() => setView({ name: 'delete', task })}
                        />
                      </XStack>
                    </YStack>
                  ))}
                </ScrollView>
              )}
            </QueryState>
            <FormError message={reorder.error?.message} />
            <XStack gap="3" justifyContent="space-between">
              <Button
                variant="outlined"
                icon={<Plus size={16} />}
                onPress={() => setAdding(true)}
                aria-label="Add habit"
              >
                Add habit
              </Button>
              <PrimaryButton size="md" onPress={closeDialog} aria-label="Done">
                Done
              </PrimaryButton>
            </XStack>
          </>
        )}
      </Dialog>
      {/* Leaving it, saved or not, hands back to the editor (still open underneath in state). */}
      <AddHabitDialog open={open && adding} onClose={() => setAdding(false)} />
    </>
  );
}

type IconButtonProps = {
  icon: ReactElement;
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

function IconButton({ icon, label, onPress, disabled = false }: IconButtonProps) {
  return (
    <Button
      size="sm"
      circular
      backgroundColor="transparent"
      borderWidth={0}
      icon={icon}
      onPress={onPress}
      disabled={disabled}
      opacity={disabled ? 0.35 : 1}
      // Disabled, Tamagui renders a plain View; keep it one element so screen readers still
      // announce it ("Move Walk up, button, dimmed"). Native only: unknown attribute on web.
      accessible={Platform.OS === 'web' ? undefined : true}
      aria-label={label}
    />
  );
}

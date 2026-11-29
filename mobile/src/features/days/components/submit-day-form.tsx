import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Button, Card, Paragraph, Separator, XStack, YStack } from 'tamagui';

import { FormError } from '@/components/form';
import { PrimaryButton, ProgressBar } from '@/components/ui';
import { AddHabitDialog, EditHabitsDialog, type Task } from '@/features/tasks';

import { useCreateDay } from '../queries';
import { TaskRow } from './task-row';

type SubmitDayFormProps = {
  /** `YYYY-MM-DD` being submitted. */
  date: string;
  tasks: Task[];
};

/**
 * The day's checklist: tick what you completed, then "Submit a Day" sends it to the backend.
 * "Add habit" opens the add dialog right here; a new habit joins the list without losing ticks.
 */
export function SubmitDayForm({ date, tasks }: SubmitDayFormProps) {
  const createDay = useCreateDay();
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set());
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Checks stay as they are on failure, so pressing the button again simply retries.
  const submit = () => createDay.mutate({ date, completedTaskIds: [...checked] });

  // 409 (already submitted) isn't shown: the Today screen switches to "Already done" instead.
  const errorMessage = createDay.error?.status === 409 ? undefined : createDay.error?.message;

  return (
    <>
      {tasks.length === 0 ? (
        // Nothing to tick, so nothing to submit: add a habit first.
        <Card
          padding="4"
          gap="3"
          alignItems="center"
          borderRadius="4"
          borderWidth={1}
          borderColor="border-color"
          backgroundColor="background"
        >
          <Paragraph color="placeholder-color" textAlign="center">
            No habits yet. Add the things you want to do every day, then tick them off here.
          </Paragraph>
          <PrimaryButton icon={<Plus />} onPress={() => setAdding(true)} aria-label="Add habit">
            Add habit
          </PrimaryButton>
        </Card>
      ) : (
        <YStack gap="4">
          <XStack justifyContent="space-between" alignItems="center">
            <Button
              size="sm"
              variant="outlined"
              icon={<Plus size={16} />}
              onPress={() => setAdding(true)}
              aria-label="Add habit"
            >
              Add habit
            </Button>
            <Button
              size="sm"
              variant="outlined"
              onPress={() => setEditing(true)}
              aria-label="Edit habits"
            >
              Edit habits
            </Button>
          </XStack>
          <ProgressBar
            value={checked.size / tasks.length}
            label={`${checked.size} of ${tasks.length} tasks done`}
          />
          <Card backgroundColor="surface" paddingHorizontal="4" borderRadius="4">
            {tasks.map((task, index) => (
              <YStack key={task.id}>
                {index > 0 ? <Separator borderColor="border-color" /> : null}
                <TaskRow
                  title={task.title}
                  completed={checked.has(task.id)}
                  onToggle={createDay.isPending ? undefined : () => toggle(task.id)}
                />
              </YStack>
            ))}
          </Card>

          <FormError message={errorMessage} />

          <PrimaryButton onPress={submit} loading={createDay.isPending}>
            {createDay.isError && errorMessage ? 'Try again' : 'Submit a Day'}
          </PrimaryButton>
        </YStack>
      )}
      {/* Same spot in the tree in both branches, so adding the first habit doesn't remount it. */}
      <AddHabitDialog open={adding} onClose={() => setAdding(false)} />
      <EditHabitsDialog open={editing} onClose={() => setEditing(false)} />
    </>
  );
}

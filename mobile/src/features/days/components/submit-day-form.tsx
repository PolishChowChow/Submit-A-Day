import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { H4, Paragraph, Separator, SizableText, XStack, YStack } from 'tamagui';

import { FormError } from '@/components/form';
import { ChunkyButton, ChunkyCard, Mascot, PrimaryButton, ProgressBar } from '@/components/ui';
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
  const allDone = tasks.length > 0 && checked.size === tasks.length;

  return (
    <>
      {tasks.length === 0 ? (
        // Nothing to tick, so nothing to submit: add a habit first.
        <ChunkyCard alignItems="center">
          <Mascot />
          <H4 textAlign="center">Your adventure starts here</H4>
          <Paragraph color="placeholder-color" textAlign="center">
            No habits yet. Add the things you want to do every day, then tick them off here.
          </Paragraph>
          <PrimaryButton icon={<Plus />} onPress={() => setAdding(true)} aria-label="Add habit">
            Add habit
          </PrimaryButton>
        </ChunkyCard>
      ) : (
        <YStack gap="4">
          <XStack justifyContent="space-between" alignItems="center">
            <ChunkyButton
              size="sm"
              icon={<Plus size={16} />}
              onPress={() => setAdding(true)}
              aria-label="Add habit"
            >
              Add habit
            </ChunkyButton>
            <ChunkyButton size="sm" onPress={() => setEditing(true)} aria-label="Edit habits">
              Edit habits
            </ChunkyButton>
          </XStack>
          <ChunkyCard paddingVertical="3" gap="2">
            <XStack alignItems="center" justifyContent="space-between">
              <H4>Today&apos;s quests</H4>
              <SizableText fontFamily="heading" size="5" fontWeight="700">
                {checked.size}/{tasks.length}
              </SizableText>
            </XStack>
            <ProgressBar
              value={checked.size / tasks.length}
              label={`${checked.size} of ${tasks.length} tasks done`}
            />
            {allDone ? (
              <Paragraph size="2" color="success" fontWeight="700">
                All cleared! Submit to claim today.
              </Paragraph>
            ) : null}
          </ChunkyCard>
          <ChunkyCard paddingVertical="1" gap="0">
            {tasks.map((task, index) => (
              <YStack key={task.id}>
                {index > 0 ? <Separator borderColor="divider" /> : null}
                <TaskRow
                  id={task.id}
                  title={task.title}
                  completed={checked.has(task.id)}
                  onToggle={createDay.isPending ? undefined : () => toggle(task.id)}
                />
              </YStack>
            ))}
          </ChunkyCard>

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

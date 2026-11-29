import { Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Button, Card, Paragraph, Separator, Spinner, XStack, YStack } from 'tamagui';

import { FormError } from '@/components/form';
import { PrimaryButton, QueryState, Screen } from '@/components/ui';

import { AddHabitDialog } from '../components/add-habit-dialog';
import { useDeleteTask, useTasks } from '../queries';
import type { Task } from '../types';

/**
 * `/habits`: the recurring tasks that make up each day's checklist. "Add habit" opens a dialog;
 * the bin button deletes. Deleting doesn't touch submitted days (they keep their own copy).
 */
export function HabitsScreen() {
  const tasks = useTasks();
  const [adding, setAdding] = useState(false);

  return (
    <Screen scroll>
      <Paragraph color="placeholder-color">
        Habits you want to do every day. Each day&apos;s checklist is built from this list.
      </Paragraph>
      <PrimaryButton icon={<Plus />} onPress={() => setAdding(true)} aria-label="Add habit">
        Add habit
      </PrimaryButton>
      <QueryState
        query={tasks}
        isEmpty={(list) => list.length === 0}
        emptyMessage="No habits yet. Add the first one above."
      >
        {(list) => <HabitList tasks={list} />}
      </QueryState>
      <AddHabitDialog open={adding} onClose={() => setAdding(false)} />
    </Screen>
  );
}

function HabitList({ tasks }: { tasks: Task[] }) {
  const deleteTask = useDeleteTask();

  return (
    <YStack gap="2">
      <FormError message={deleteTask.error?.message} />
      <Card backgroundColor="surface" paddingHorizontal="4" borderRadius="4">
        {tasks.map((task, index) => {
          const deleting = deleteTask.isPending && deleteTask.variables === task.id;
          return (
            <YStack key={task.id}>
              {index > 0 ? <Separator borderColor="border-color" /> : null}
              <XStack alignItems="center" gap="3" paddingVertical="2">
                <Paragraph flex={1} color="color">
                  {task.title}
                </Paragraph>
                <Button
                  size="sm"
                  backgroundColor="transparent"
                  borderWidth={0}
                  circular
                  icon={deleting ? <Spinner /> : <Trash2 size={18} />}
                  onPress={() => deleteTask.mutate(task.id)}
                  disabled={deleteTask.isPending}
                  aria-label={`Delete ${task.title}`}
                />
              </XStack>
            </YStack>
          );
        })}
      </Card>
    </YStack>
  );
}

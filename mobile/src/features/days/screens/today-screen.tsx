import { Link } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { H2, H4, Paragraph, Separator, Spinner, XStack, YStack } from 'tamagui';

import { ChunkyButton, ChunkyCard, ErrorState, Mascot, ProgressBar, Screen } from '@/components/ui';
import { AddHabitDialog, EditHabitsDialog, useTasks } from '@/features/tasks';

import { StreakCard } from '../components/streak-card';
import { SubmitDayForm } from '../components/submit-day-form';
import { TaskRow } from '../components/task-row';
import { useToday } from '../hooks/use-today';
import { useDaySubmission, useStreak } from '../queries';
import type { Day } from '../types';
import { formatDayDate, getDayProgress } from '../utils';

/**
 * `/`: the main screen after sign-in.
 * Streak on top, then today's checklist:
 * - Not submitted yet: tick tasks, press "Submit a Day".
 * - Already submitted (a record with the same year, month and day): "Already done".
 * - Server unreachable / failing: an error with "Try again".
 */
export function TodayScreen() {
  const today = useToday();
  const submission = useDaySubmission(today);
  const streak = useStreak(today);
  const tasks = useTasks();

  const isPending = submission.isPending || tasks.isPending;
  const error = submission.error ?? tasks.error;

  const retry = () => {
    if (submission.isError) void submission.refetch();
    if (tasks.isError) void tasks.refetch();
  };

  return (
    <Screen scroll>
      <H2>{formatDayDate(today)}</H2>

      {isPending ? (
        <Spinner size="large" marginTop="6" />
      ) : error ? (
        <ErrorState
          error={error}
          onRetry={retry}
          retrying={submission.isFetching || tasks.isFetching}
        />
      ) : (
        <>
          {streak.data ? <StreakCard streak={streak.data} /> : null}
          {submission.data ? (
            <AlreadyDone day={submission.data} />
          ) : (
            // key: a fresh, empty checklist when the date rolls over.
            <SubmitDayForm key={today} date={today} tasks={tasks.data ?? []} />
          )}
        </>
      )}
    </Screen>
  );
}

function AlreadyDone({ day }: { day: Day }) {
  const { completed, total, ratio } = getDayProgress(day);

  return (
    <YStack gap="4">
      <ChunkyCard alignItems="center" backgroundColor="success-muted">
        <Mascot mood="cheer" />
        <H4>Already done</H4>
        <Paragraph color="placeholder-color" textAlign="center">
          You submitted today with {completed} / {total} tasks. Come back tomorrow!
        </Paragraph>
        <YStack alignSelf="stretch">
          <ProgressBar value={ratio} label={`${completed} of ${total} tasks done`} />
        </YStack>
      </ChunkyCard>

      <ChunkyCard paddingVertical="1" gap="0">
        {day.tasks.map((task, index) => (
          <YStack key={task.taskId}>
            {index > 0 ? <Separator borderColor="divider" /> : null}
            <TaskRow id={task.taskId} title={task.title} completed={task.completed} />
          </YStack>
        ))}
      </ChunkyCard>

      <Link href={{ pathname: '/days/[id]', params: { id: day.id } }} asChild>
        <ChunkyButton>View details</ChunkyButton>
      </Link>

      <PlanTomorrow />
    </YStack>
  );
}

/**
 * Today is submitted (its checklist is fixed), but habits can still be added, as many as you
 * like, without leaving the screen. They show up from tomorrow's checklist on.
 */
function PlanTomorrow() {
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  return (
    <YStack gap="2">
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
      {added ? (
        <Paragraph size="2" color="placeholder-color" role="status">
          Added &quot;{added}&quot;. It&apos;s on your checklist from tomorrow.
        </Paragraph>
      ) : null}
      <AddHabitDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={(task) => setAdded(task.title)}
      />
      <EditHabitsDialog open={editing} onClose={() => setEditing(false)} />
    </YStack>
  );
}

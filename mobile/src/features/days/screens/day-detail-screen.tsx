import { Stack } from 'expo-router';
import { H3, Paragraph, Separator, SizableText, YStack } from 'tamagui';

import { ChunkyCard, ProgressBar, QueryState, Screen } from '@/components/ui';

import { TaskRow } from '../components/task-row';
import { useDay } from '../queries';
import { formatDayDate, getDayProgress } from '../utils';

/** /days/:id: one submission with every recurring task and whether it was completed. */
export function DayDetailScreen({ id }: { id: string }) {
  const day = useDay(id);

  return (
    <Screen scroll>
      <QueryState query={day}>
        {(data) => {
          const { completed, total, ratio } = getDayProgress(data);
          return (
            <>
              <Stack.Screen options={{ title: formatDayDate(data.date) }} />
              <YStack gap="2">
                <H3>
                  {completed} / {total} tasks completed
                </H3>
                <ProgressBar value={ratio} label={`${completed} of ${total} tasks done`} />
              </YStack>
              <ChunkyCard paddingVertical="1" gap="0">
                {data.tasks.map((task, index) => (
                  <YStack key={task.taskId}>
                    {index > 0 ? <Separator borderColor="divider" /> : null}
                    <TaskRow id={task.taskId} title={task.title} completed={task.completed} />
                  </YStack>
                ))}
              </ChunkyCard>
              {data.note ? (
                <ChunkyCard backgroundColor="xp-muted" gap="1">
                  <SizableText fontFamily="heading" size="4" fontWeight="700">
                    Note
                  </SizableText>
                  <Paragraph>{data.note}</Paragraph>
                </ChunkyCard>
              ) : null}
            </>
          );
        }}
      </QueryState>
    </Screen>
  );
}

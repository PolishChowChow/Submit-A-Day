import { Flame } from 'lucide-react-native';
import { Paragraph, SizableText, useTheme, XStack, YStack } from 'tamagui';

import { ChunkyCard, ProgressBar } from '@/components/ui';

import { getStreakLevel, type Streak } from '../utils';

/**
 * The streak as a game-style level card: flame badge, "7-day streak", the level it earns and an
 * XP bar toward the next milestone (3, 7, 14, 30… days). Shown above the checklist on Today.
 */
export function StreakCard({ streak }: { streak: Streak }) {
  const theme = useTheme();
  const { current, longest, submittedToday } = streak;
  const active = current > 0;
  const { level, next, progress, toNext } = getStreakLevel(current);

  const hint = !active
    ? 'Submit today to start a streak.'
    : submittedToday
      ? 'Done for today. See you tomorrow!'
      : 'Submit today to keep it going.';

  const goal =
    next === null
      ? 'Max level reached. Legendary!'
      : `${toNext} more ${toNext === 1 ? 'day' : 'days'} to level ${level + 1}`;

  return (
    <ChunkyCard
      backgroundColor={active ? 'xp-muted' : 'surface'}
      aria-label={`${current}-day streak. ${hint}`}
      testID="streak-card"
    >
      <XStack alignItems="center" gap="3">
        <YStack
          width={56}
          height={56}
          borderRadius={28}
          borderWidth={3}
          borderColor="ink"
          backgroundColor={active ? 'xp' : 'background-press'}
          alignItems="center"
          justifyContent="center"
        >
          <Flame
            size={30}
            color={active ? theme.streak?.val : theme['placeholder-color']?.val}
            fill={active ? theme.streak?.val : 'transparent'}
          />
        </YStack>
        <YStack flex={1}>
          <SizableText fontFamily="heading" size="7" fontWeight="700">
            {current}-day streak
          </SizableText>
          <Paragraph size="2" color="placeholder-color">
            {hint}
          </Paragraph>
        </YStack>
        <YStack
          alignItems="center"
          borderWidth={2.5}
          borderColor="ink"
          borderRadius={12}
          backgroundColor="surface"
          paddingHorizontal="2"
          paddingVertical="1"
        >
          <SizableText size="1" fontWeight="700" color="placeholder-color">
            LV
          </SizableText>
          <SizableText fontFamily="heading" size="6" fontWeight="700">
            {level}
          </SizableText>
        </YStack>
      </XStack>

      <YStack gap="1">
        <ProgressBar tone="xp" value={progress} label={goal} />
        <XStack justifyContent="space-between">
          <SizableText size="2" color="placeholder-color">
            {goal}
          </SizableText>
          {longest > 0 ? (
            <SizableText size="2" color="placeholder-color">
              Best{' '}
              <SizableText size="2" fontWeight="700">
                {longest}
              </SizableText>
            </SizableText>
          ) : null}
        </XStack>
      </YStack>
    </ChunkyCard>
  );
}

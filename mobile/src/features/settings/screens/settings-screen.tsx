import { Paragraph, SizableText, XStack, YStack } from 'tamagui';

import { ChunkyButton, ChunkyCard, Mascot, Screen } from '@/components/ui';
import { useAuth, useCurrentUser } from '@/features/auth';
import { ReminderToggle } from '@/features/reminders';

import { GitHubConnection } from '../components/github-connection';
import { ThemePicker } from '../components/theme-picker';

export function SettingsScreen() {
  const { signOut } = useAuth();
  const user = useCurrentUser();

  return (
    <Screen scroll>
      {user.data ? (
        <ChunkyCard backgroundColor="xp-muted">
          <XStack alignItems="center" gap="3">
            <YStack
              borderWidth={3}
              borderColor="ink"
              borderRadius={999}
              backgroundColor="surface"
              padding="1"
            >
              <Mascot size={56} />
            </YStack>
            <YStack flex={1}>
              <SizableText fontFamily="heading" size="6" fontWeight="700">
                {user.data.name}
              </SizableText>
              <Paragraph color="placeholder-color">{user.data.email}</Paragraph>
            </YStack>
          </XStack>
        </ChunkyCard>
      ) : null}
      <ChunkyCard>
        <ThemePicker />
      </ChunkyCard>
      <ReminderToggle />
      <GitHubConnection />
      <ChunkyButton tone="danger" onPress={() => signOut()}>
        Sign out
      </ChunkyButton>
    </Screen>
  );
}

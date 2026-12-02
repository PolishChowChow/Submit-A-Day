import { Link } from 'expo-router';
import { H2, Paragraph, XStack, YStack } from 'tamagui';

import { ChunkyCard, Mascot, Screen } from '@/components/ui';

import { DevSkipSignIn } from '../components/dev-skip-sign-in';
import { GitHubSignInButton } from '../components/github-sign-in-button';
import { SignInForm } from '../components/sign-in-form';

export function SignInScreen() {
  return (
    <Screen scroll safeTop centered>
      <YStack alignItems="center" gap="2">
        <Mascot size={110} />
        <H2 textAlign="center">Welcome back</H2>
        <Paragraph color="placeholder-color" textAlign="center">
          Sign in to keep your streak going.
        </Paragraph>
      </YStack>
      <ChunkyCard>
        <SignInForm />
        <GitHubSignInButton />
      </ChunkyCard>
      <XStack justifyContent="center" gap="2">
        <Paragraph>No account?</Paragraph>
        <Link href="/sign-up" replace>
          <Paragraph fontWeight="700" color="primary">
            Sign up
          </Paragraph>
        </Link>
      </XStack>
      {/* TEMP: remove with src/dev/ */}
      <DevSkipSignIn />
    </Screen>
  );
}

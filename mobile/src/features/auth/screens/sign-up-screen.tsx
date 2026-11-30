import { Link } from 'expo-router';
import { H2, Paragraph, XStack, YStack } from 'tamagui';

import { ChunkyCard, Mascot, Screen } from '@/components/ui';

import { GitHubSignInButton } from '../components/github-sign-in-button';
import { SignUpForm } from '../components/sign-up-form';

export function SignUpScreen() {
  return (
    <Screen scroll safeTop centered>
      <YStack alignItems="center" gap="2">
        <Mascot size={110} />
        <H2 textAlign="center">Create your account</H2>
        <Paragraph color="placeholder-color" textAlign="center">
          One entry a day. That&apos;s it.
        </Paragraph>
      </YStack>
      <ChunkyCard>
        <SignUpForm />
        <GitHubSignInButton />
      </ChunkyCard>
      <XStack justifyContent="center" gap="2">
        <Paragraph>Already have an account?</Paragraph>
        <Link href="/sign-in" replace>
          <Paragraph fontWeight="700" color="primary">
            Sign in
          </Paragraph>
        </Link>
      </XStack>
    </Screen>
  );
}

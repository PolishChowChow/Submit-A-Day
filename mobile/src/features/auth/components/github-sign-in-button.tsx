import { Platform } from 'react-native';
import { Paragraph, Separator, Spinner, XStack, YStack } from 'tamagui';

import { FormError } from '@/components/form';
import { ChunkyButton } from '@/components/ui';

import { useGitHubFlow } from '../github';
import { useGitHubSignIn } from '../queries';

const NOT_CONFIGURED = "GitHub sign-in isn't set up in this build.";
// Development builds say how to fix it; release builds don't show env-var names to users.
const INSECURE_HINT =
  'GitHub sign-in needs a secure connection. Open this app at its https:// address.';

const NOT_CONFIGURED_HINT = __DEV__
  ? `${NOT_CONFIGURED} Set EXPO_PUBLIC_GITHUB_CLIENT_ID in mobile/.env and restart Expo.`
  : NOT_CONFIGURED;

/**
 * "Continue with GitHub" on the sign-in and sign-up screens: signs in, or creates the account on
 * first use. Always shown; disabled with a hint until EXPO_PUBLIC_GITHUB_CLIENT_ID is set.
 */
export function GitHubSignInButton() {
  const github = useGitHubFlow(useGitHubSignIn());

  return (
    <YStack gap="3">
      <XStack alignItems="center" gap="3">
        <Separator borderColor="divider" />
        <Paragraph size="2" color="placeholder-color">
          or
        </Paragraph>
        <Separator borderColor="divider" />
      </XStack>
      <ChunkyButton
        onPress={github.start}
        disabled={!github.enabled || github.disabled}
        opacity={github.enabled ? 1 : 0.6}
        icon={github.busy ? <Spinner /> : undefined}
        // Disabled, Tamagui renders a plain View; keep it one element so screen readers still
        // announce "Continue with GitHub, button, dimmed". Native only: on web it would reach the
        // DOM as an unknown `accessible` attribute (React warning in the console).
        accessible={Platform.OS === 'web' ? undefined : true}
        aria-label="Continue with GitHub"
        aria-busy={github.busy}
      >
        Continue with GitHub
      </ChunkyButton>
      {github.enabled ? null : (
        <Paragraph size="2" color="placeholder-color" textAlign="center">
          {github.insecure ? INSECURE_HINT : NOT_CONFIGURED_HINT}
        </Paragraph>
      )}
      <FormError message={github.error} />
    </YStack>
  );
}

import { useForm } from 'react-hook-form';
import { YStack } from 'tamagui';

import { FormError, TextField } from '@/components/form';
import { PrimaryButton } from '@/components/ui';

import { useSignIn } from '../queries';
import type { SignInInput } from '../types';
import { authRules } from '../validation';

export function SignInForm() {
  const signIn = useSignIn();
  const { control, handleSubmit } = useForm<SignInInput>({
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = () => void handleSubmit((values) => signIn.mutate(values))();

  return (
    <YStack gap="3">
      <TextField
        control={control}
        name="email"
        label="Email"
        rules={authRules.email}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <TextField
        control={control}
        name="password"
        label="Password"
        rules={authRules.password}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={onSubmit}
      />
      <FormError message={signIn.error?.message} />
      <PrimaryButton onPress={onSubmit} loading={signIn.isPending}>
        Sign in
      </PrimaryButton>
    </YStack>
  );
}

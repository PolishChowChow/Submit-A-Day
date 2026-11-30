import { useState } from 'react';
import { Button, Spinner, type ButtonProps } from 'tamagui';

import { useHardShadow } from './chunky';

type ChunkyButtonProps = ButtonProps & {
  /** primary: coral, the screen's main action. neutral: white, everything else. danger: red text. */
  tone?: 'primary' | 'neutral' | 'danger';
  /** Shows a spinner and disables the button. */
  loading?: boolean;
};

const TONES = {
  primary: { backgroundColor: 'primary', color: 'primary-color', pressColor: 'primary-press' },
  neutral: { backgroundColor: 'surface', color: 'color', pressColor: 'surface-press' },
  danger: { backgroundColor: 'surface', color: 'danger', pressColor: 'surface-press' },
} as const;

/**
 * Chunky game-style button: ink outline, hard shadow, and it sinks into the shadow while
 * pressed. Disabled or loading buttons sit flat and dimmed.
 */
export function ChunkyButton({
  tone = 'neutral',
  loading = false,
  disabled,
  children,
  ...props
}: ChunkyButtonProps) {
  const [pressed, setPressed] = useState(false);
  const isDisabled = disabled || loading;
  const depth = isDisabled ? 0 : pressed ? 1 : 4;
  const shadow = useHardShadow(depth);
  const colors = TONES[tone];

  return (
    <Button
      backgroundColor={!isDisabled && pressed ? colors.pressColor : colors.backgroundColor}
      color={colors.color}
      borderWidth={3}
      borderColor="ink"
      borderRadius={16}
      fontFamily="heading"
      fontWeight="700"
      y={!isDisabled && pressed ? 3 : 0}
      disabled={isDisabled}
      opacity={isDisabled ? 0.6 : 1}
      icon={loading ? <Spinner color={colors.color} /> : undefined}
      aria-busy={loading}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      boxShadow={shadow}
      {...props}
    >
      {children}
    </Button>
  );
}

/** The screen's main action in coral. Use at most one per screen; elsewhere ChunkyButton. */
export function PrimaryButton(props: Omit<ChunkyButtonProps, 'tone'>) {
  return <ChunkyButton size="lg" tone="primary" {...props} />;
}

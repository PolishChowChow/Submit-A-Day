import { Check } from 'lucide-react-native';
import { useState } from 'react';
import Animated, { css, useReducedMotion } from 'react-native-reanimated';
import { Paragraph, useTheme, XStack, YStack } from 'tamagui';

import { HabitBadge } from '@/components/ui';

type TaskRowProps = {
  /** The task's id: picks its badge color, the same on every screen. */
  id: string;
  title: string;
  completed: boolean;
  /** Makes the row a checkbox (Today screen). Omit for read-only rows. */
  onToggle?: () => void;
};

/** Checkbox "pop" played when the box is toggled. */
const pop = css.keyframes({
  from: { transform: [{ scale: 0.6 }] },
  '60%': { transform: [{ scale: 1.15 }] },
  to: { transform: [{ scale: 1 }] },
});

/**
 * One recurring task: its colored badge, the title, and a round check on the right. A done task
 * is struck through (it's crossed off the list) and its check fills green.
 * With `onToggle` it's a checkbox; without, a read-only done / not-done line.
 * Toggling pops the box and fades the title; nothing animates on first render or
 * with the system "reduce motion" setting on.
 */
export function TaskRow({ id, title, completed, onToggle }: TaskRowProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  // Only animate after the user toggled this row, not when the list first appears.
  const [toggled, setToggled] = useState(false);
  const animate = toggled && !reduceMotion;

  const handlePress = onToggle
    ? () => {
        setToggled(true);
        onToggle();
      }
    : undefined;

  return (
    <XStack
      alignItems="center"
      gap="3"
      paddingVertical="3"
      onPress={handlePress}
      // One focusable element for screen readers: "Drink water, checkbox, checked".
      accessible={!!onToggle}
      role={onToggle ? 'checkbox' : undefined}
      aria-checked={onToggle ? completed : undefined}
      aria-label={title}
      cursor={onToggle ? 'pointer' : undefined}
    >
      <HabitBadge id={id} title={title} />
      <Animated.View
        style={{
          flex: 1,
          opacity: completed ? 0.55 : 1,
          transitionProperty: 'opacity',
          transitionDuration: animate ? 200 : 0,
        }}
      >
        <Paragraph
          color="color"
          fontWeight="600"
          textDecorationLine={completed ? 'line-through' : 'none'}
        >
          {title}
        </Paragraph>
      </Animated.View>
      {/* key: remount on change so the pop keyframes replay on every toggle. */}
      <Animated.View
        key={String(completed)}
        style={
          animate
            ? { animationName: pop, animationDuration: 250, animationTimingFunction: 'ease-out' }
            : undefined
        }
      >
        <YStack
          width={32}
          height={32}
          borderRadius={16}
          borderWidth={3}
          borderColor={completed ? 'ink' : onToggle ? 'ink' : 'divider'}
          backgroundColor={completed ? 'success' : 'surface'}
          alignItems="center"
          justifyContent="center"
        >
          {completed ? (
            <Check size={18} strokeWidth={4} color={theme['primary-color']?.val} />
          ) : null}
        </YStack>
      </Animated.View>
    </XStack>
  );
}

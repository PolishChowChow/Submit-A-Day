import { SizableText, useTheme, YStack, type YStackProps } from 'tamagui';

/**
 * The "chunky" look: thick dark outline (`ink`) plus a hard, unblurred shadow offset downwards,
 * like a sticker or a game card. Shared by cards, buttons, dialogs and badges.
 */

/**
 * A hard drop shadow in the theme's `ink` color, as a `boxShadow` value for Tamagui's prop of
 * that name. `depth` 0 = none (e.g. while pressed).
 */
export function useHardShadow(depth = 4): string {
  const theme = useTheme();
  if (depth <= 0) return 'none';
  return `0px ${depth}px 0px ${theme.ink?.val ?? '#23264a'}`;
}

type ChunkyCardProps = YStackProps & {
  /** Shadow depth in px (default 4). */
  depth?: number;
};

/** White (or `backgroundColor`) card with the ink outline and hard shadow. */
export function ChunkyCard({ depth = 4, ...props }: ChunkyCardProps) {
  const shadow = useHardShadow(depth);
  return (
    <YStack
      backgroundColor="surface"
      borderWidth={3}
      borderColor="ink"
      borderRadius={20}
      padding="4"
      gap="3"
      boxShadow={shadow}
      {...props}
    />
  );
}

/** Badge colors for habits, in theme order. */
const HABIT_COLORS = ['habit-1', 'habit-2', 'habit-3', 'habit-4', 'habit-5', 'habit-6'] as const;
export type HabitColor = (typeof HABIT_COLORS)[number];

/** A stable color per habit (same id → same color on every screen and every day). */
export function habitColor(id: string): HabitColor {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return HABIT_COLORS[Math.abs(hash) % HABIT_COLORS.length]!;
}

type HabitBadgeProps = {
  /** The habit's id (picks the color) and title (first letter). */
  id: string;
  title: string;
  size?: number;
};

/** Round colored badge with the habit's initial: a habit's "emblem". Decorative. */
export function HabitBadge({ id, title, size = 36 }: HabitBadgeProps) {
  return (
    <YStack
      width={size}
      height={size}
      borderRadius={size / 2}
      borderWidth={2.5}
      borderColor="ink"
      backgroundColor={habitColor(id)}
      alignItems="center"
      justifyContent="center"
      aria-hidden
    >
      <SizableText fontFamily="heading" size="4" color="ink" fontWeight="700">
        {title.trim().charAt(0).toUpperCase() || '?'}
      </SizableText>
    </YStack>
  );
}

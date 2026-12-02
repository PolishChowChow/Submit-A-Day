import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useTheme, YStack } from 'tamagui';

type ProgressBarProps = {
  /** 0–1. Values outside the range are clamped. */
  value: number;
  /** Accessible label, e.g. "2 of 5 tasks done". */
  label?: string;
  /** Fill color (theme key). Default `success` on `success-muted`; `xp` for level bars. */
  tone?: 'success' | 'xp';
};

/**
 * Game-style meter: thick ink outline, rounded, with a light stripe across the fill.
 * The fill glides to its new width (Reanimated CSS transition); instant with "reduce motion" on.
 */
export function ProgressBar({ value, label, tone = 'success' }: ProgressBarProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const ratio = Math.min(1, Math.max(0, value));
  const percent = Math.round(ratio * 100);
  const fill = tone === 'xp' ? theme.xp?.val : theme.success?.val;

  return (
    <YStack
      height={18}
      borderRadius={999}
      borderWidth={3}
      borderColor="ink"
      overflow="hidden"
      backgroundColor={tone === 'xp' ? 'xp-muted' : 'success-muted'}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      testID="progress-bar"
    >
      <Animated.View
        style={{
          height: '100%',
          width: `${percent}%`,
          borderRadius: 999,
          backgroundColor: fill,
          transitionProperty: 'width',
          transitionDuration: reduceMotion ? 0 : 400,
          transitionTimingFunction: 'ease-out',
        }}
      >
        {/* Shine: a lighter band along the top of the fill. */}
        <Animated.View
          style={{
            position: 'absolute',
            top: 2,
            left: 6,
            right: 6,
            height: 3,
            borderRadius: 999,
            backgroundColor: 'rgba(255, 255, 255, 0.55)',
          }}
        />
      </Animated.View>
    </YStack>
  );
}

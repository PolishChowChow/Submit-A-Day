import Animated, { css, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { useTheme } from 'tamagui';

type MascotProps = {
  /** happy: resting smile. cheer: arms up and open mouth (a day done, a habit added). */
  mood?: 'happy' | 'cheer';
  size?: number;
};

const bounce = css.keyframes({
  '0%': { transform: [{ translateY: 0 }] },
  '50%': { transform: [{ translateY: -6 }] },
  '100%': { transform: [{ translateY: 0 }] },
});

/**
 * "Sprout", the app's own mascot: a round little critter with a leaf on its head. Drawn here in
 * SVG (no image assets), colored from the theme, and decorative (hidden from screen readers).
 * Bobs gently; still with "reduce motion" on.
 */
export function Mascot({ mood = 'happy', size = 96 }: MascotProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const ink = theme.ink?.val ?? '#23264a';
  const body = theme.primary?.val ?? '#ff4f5e';
  const leaf = theme.success?.val ?? '#2fb36b';
  const cheek = theme['habit-6']?.val ?? '#ffad7a';
  const cheering = mood === 'cheer';

  return (
    <Animated.View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={
        reduceMotion
          ? undefined
          : {
              animationName: bounce,
              animationDuration: cheering ? 700 : 1800,
              animationIterationCount: 'infinite',
              animationTimingFunction: 'ease-in-out',
            }
      }
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {/* Leaf sprout */}
        <Path d="M50 22 C50 14 50 10 50 8" stroke={ink} strokeWidth={3} strokeLinecap="round" />
        <Path
          d="M50 12 C58 2 72 4 74 10 C66 16 56 16 50 12 Z"
          fill={leaf}
          stroke={ink}
          strokeWidth={3}
          strokeLinejoin="round"
        />
        {/* Arms: down when happy, up when cheering */}
        {cheering ? (
          <>
            <Path d="M22 52 L10 34" stroke={ink} strokeWidth={6} strokeLinecap="round" />
            <Path d="M78 52 L90 34" stroke={ink} strokeWidth={6} strokeLinecap="round" />
            <Path d="M22 52 L10 34" stroke={body} strokeWidth={2.5} strokeLinecap="round" />
            <Path d="M78 52 L90 34" stroke={body} strokeWidth={2.5} strokeLinecap="round" />
          </>
        ) : (
          <>
            <Path d="M20 62 L12 72" stroke={ink} strokeWidth={6} strokeLinecap="round" />
            <Path d="M80 62 L88 72" stroke={ink} strokeWidth={6} strokeLinecap="round" />
          </>
        )}
        {/* Feet */}
        <Ellipse cx={38} cy={90} rx={9} ry={5} fill={ink} />
        <Ellipse cx={62} cy={90} rx={9} ry={5} fill={ink} />
        {/* Body */}
        <Circle cx={50} cy={56} r={33} fill={body} stroke={ink} strokeWidth={3.5} />
        {/* Belly */}
        <Ellipse cx={50} cy={66} rx={19} ry={14} fill="#ffffff" opacity={0.85} />
        {/* Eyes with highlights */}
        <Ellipse cx={39} cy={50} rx={5.5} ry={7} fill={ink} />
        <Ellipse cx={61} cy={50} rx={5.5} ry={7} fill={ink} />
        <Circle cx={41} cy={47} r={2} fill="#ffffff" />
        <Circle cx={63} cy={47} r={2} fill="#ffffff" />
        {/* Cheeks */}
        <Ellipse cx={30} cy={60} rx={5} ry={3.5} fill={cheek} opacity={0.9} />
        <Ellipse cx={70} cy={60} rx={5} ry={3.5} fill={cheek} opacity={0.9} />
        {/* Mouth */}
        {cheering ? (
          <Path d="M43 60 Q50 72 57 60 Z" fill={ink} />
        ) : (
          <Path
            d="M44 60 Q50 66 56 60"
            stroke={ink}
            strokeWidth={3}
            fill="none"
            strokeLinecap="round"
          />
        )}
      </Svg>
    </Animated.View>
  );
}

// Runs before every test file (jest.config.js → setupFilesAfterEnv).

// The real config throws when EXPO_PUBLIC_API_URL is missing; tests never hit a real server.
jest.mock('@/constants/config', () => ({ API_URL: 'http://api.test' }));

// Tests use the real HTTP code paths (or mock feature api modules themselves), never src/dev mocks.
jest.mock('@/dev/flags', () => ({ USE_MOCKS: false }));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default
);

// Reanimated's native/CSS runtime doesn't load in Jest (and its bundled mock pulls it in).
// The app only uses CSS transitions/keyframes, so render Animated.View as a plain View.
// Extend this if you start using shared values / useAnimatedStyle.
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View },
    css: { keyframes: (keyframes: unknown) => keyframes, create: (styles: unknown) => styles },
    useReducedMotion: () => false,
  };
});

// Device key-value store (expo-sqlite/kv-store on native): an in-memory map, emptied before
// every test. Tests can seed or read it through the real `localStore` API.
jest.mock('@/lib/local-store', () => {
  const values = new Map<string, string>();
  return {
    LocalKeys: jest.requireActual('@/lib/local-store/keys').LocalKeys,
    localStore: {
      get: jest.fn(async (key: string) => values.get(key) ?? null),
      set: jest.fn(async (key: string, value: string) => void values.set(key, value)),
      remove: jest.fn(async (key: string) => void values.delete(key)),
      __clear: () => values.clear(),
    },
  };
});
beforeEach(() => {
  (
    jest.requireMock('@/lib/local-store') as { localStore: { __clear: () => void } }
  ).localStore.__clear();
});

// Local notifications are native-only; tests that check scheduling mock it themselves.
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
  AndroidImportance: { DEFAULT: 5 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
}));

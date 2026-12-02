import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { ApiError } from '@/lib/api/errors';
import { renderWithProviders } from '@/test-utils/render';

import { authApi } from '../api';
import { GitHubSignInButton } from '../components/github-sign-in-button';

jest.mock('@/constants/config', () => ({
  API_URL: 'http://api.test',
  GITHUB_CLIENT_ID: 'test-client-id' as string | null,
}));
// The mocked module itself: imports read GITHUB_CLIENT_ID from it at render time.
const mockConfig = jest.requireMock<{ GITHUB_CLIENT_ID: string | null }>('@/constants/config');

const mockPromptAsync = jest.fn();
const mockRequest = {
  codeVerifier: 'v'.repeat(43),
  redirectUri: 'mobile://oauth/github',
  state: 'state-123',
};
jest.mock('expo-auth-session', () => ({
  makeRedirectUri: () => 'mobile://oauth/github',
  useAuthRequest: () => [mockRequest, null, mockPromptAsync],
}));

jest.mock('../api', () => ({
  authApi: { signInWithGitHub: jest.fn() },
}));

const mockSignIn = jest.fn();
jest.mock('../auth-provider', () => ({
  useAuth: () => ({ status: 'signedOut', token: null, signIn: mockSignIn, signOut: jest.fn() }),
}));

const signInWithGitHub = jest.mocked(authApi.signInWithGitHub);
const USER = {
  id: 'u1',
  email: 'octo@example.com',
  name: 'Octo',
  hasPassword: false,
  github: { login: 'octocat' },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockConfig.GITHUB_CLIENT_ID = 'test-client-id';
});

async function pressGitHub() {
  await fireEvent.press(await screen.findByText('Continue with GitHub'));
}

describe('GitHubSignInButton', () => {
  it('is always offered, but disabled with a setup hint when no client ID is configured', async () => {
    mockConfig.GITHUB_CLIENT_ID = null;
    await renderWithProviders(<GitHubSignInButton />);

    const button = screen.getByRole('button', { name: 'Continue with GitHub' });
    expect(button).toBeDisabled();
    // Jest runs as a development build (__DEV__), which names the variable to set.
    expect(
      screen.getByText(
        "GitHub sign-in isn't set up in this build. Set EXPO_PUBLIC_GITHUB_CLIENT_ID in mobile/.env and restart Expo."
      )
    ).toBeOnTheScreen();

    await fireEvent.press(button);
    expect(mockPromptAsync).not.toHaveBeenCalled();
  });

  describe('on a web page that is not secure (plain http, not localhost)', () => {
    // Browsers hide crypto.subtle there, which PKCE needs: the request would never get ready.
    let restorePlatform: () => void;
    beforeEach(() => {
      restorePlatform = jest.replaceProperty(Platform, 'OS', 'web').restore;
      Object.defineProperty(globalThis, 'isSecureContext', { value: false, configurable: true });
    });
    afterEach(() => {
      restorePlatform();
      delete (globalThis as { isSecureContext?: boolean }).isSecureContext;
    });

    it('is disabled and says to open the app over https', async () => {
      await renderWithProviders(<GitHubSignInButton />);

      // By label: faking "web" here leaves the disabled button without its native accessibility
      // role in the test renderer (in a browser it's a real <button>).
      const button = () =>
        screen.getByLabelText('Continue with GitHub', { includeHiddenElements: true });
      expect(button()).toBeDisabled();
      expect(screen.getByText(/needs a secure connection/)).toBeOnTheScreen();
      expect(screen.getByText(/https:\/\//)).toBeOnTheScreen();
      expect(screen.queryByText(/isn't set up/)).not.toBeOnTheScreen();

      await fireEvent.press(button());
      expect(mockPromptAsync).not.toHaveBeenCalled();
    });
  });

  it('works normally on a secure web page (https or localhost)', async () => {
    const restore = jest.replaceProperty(Platform, 'OS', 'web').restore;
    Object.defineProperty(globalThis, 'isSecureContext', { value: true, configurable: true });
    try {
      await renderWithProviders(<GitHubSignInButton />);
      expect(screen.getByRole('button', { name: 'Continue with GitHub' })).toBeEnabled();
      expect(screen.queryByText(/secure connection/)).not.toBeOnTheScreen();
    } finally {
      restore();
      delete (globalThis as { isSecureContext?: boolean }).isSecureContext;
    }
  });

  it('is enabled when configured, with no setup hint', async () => {
    await renderWithProviders(<GitHubSignInButton />);
    expect(screen.getByRole('button', { name: 'Continue with GitHub' })).toBeEnabled();
    expect(screen.queryByText(/isn't set up/)).not.toBeOnTheScreen();
  });

  it('sends the code, redirect URI and PKCE verifier to the server, then signs in', async () => {
    mockPromptAsync.mockResolvedValue({
      type: 'success',
      params: { code: 'gh-code', state: 'state-123' },
    });
    signInWithGitHub.mockResolvedValue({ token: 'jwt-token', user: USER });

    const { queryClient } = await renderWithProviders(<GitHubSignInButton />);
    await pressGitHub();

    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith('jwt-token'));
    expect(signInWithGitHub.mock.calls[0]?.[0]).toEqual({
      code: 'gh-code',
      redirectUri: 'mobile://oauth/github',
      codeVerifier: mockRequest.codeVerifier,
    });
    // The signed-in user is cached right away, like a password sign-in.
    expect(queryClient.getQueryData(['auth', 'me'])).toEqual(USER);
  });

  it('does nothing when the user closes the browser', async () => {
    mockPromptAsync.mockResolvedValue({ type: 'cancel' });
    await renderWithProviders(<GitHubSignInButton />);
    await pressGitHub();

    await waitFor(() => expect(mockPromptAsync).toHaveBeenCalled());
    expect(signInWithGitHub).not.toHaveBeenCalled();
    expect(screen.queryByText(/failed/)).not.toBeOnTheScreen();
  });

  it('treats "Cancel" on GitHub (access_denied) as backing out, not an error', async () => {
    mockPromptAsync.mockResolvedValue({
      type: 'error',
      params: { error: 'access_denied' },
      error: null,
    });
    await renderWithProviders(<GitHubSignInButton />);
    await pressGitHub();

    await waitFor(() => expect(mockPromptAsync).toHaveBeenCalled());
    expect(signInWithGitHub).not.toHaveBeenCalled();
    expect(screen.queryByText(/failed/)).not.toBeOnTheScreen();
  });

  it('shows an error and never calls the server when GitHub returns an error (e.g. state mismatch)', async () => {
    mockPromptAsync.mockResolvedValue({
      type: 'error',
      params: { error: 'state_mismatch' },
      error: null,
    });
    await renderWithProviders(<GitHubSignInButton />);
    await pressGitHub();

    expect(await screen.findByText('GitHub sign-in failed. Try again.')).toBeOnTheScreen();
    expect(signInWithGitHub).not.toHaveBeenCalled();
  });

  it("shows the server's message, e.g. when the email already has a password account", async () => {
    const message =
      'An account with this email already exists. Sign in with your password, then connect GitHub in Settings.';
    mockPromptAsync.mockResolvedValue({ type: 'success', params: { code: 'gh-code' } });
    signInWithGitHub.mockRejectedValue(new ApiError(message, 409));

    await renderWithProviders(<GitHubSignInButton />);
    await pressGitHub();

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(mockSignIn).not.toHaveBeenCalled();
  });
});

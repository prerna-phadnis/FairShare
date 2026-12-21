import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ProtectedRoute, PublicOnlyRoute } from '../components/ProtectedRoute.jsx';
import { ToastProvider } from '../components/Toasts.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { createQueryClient } from '../lib/queryClient.js';
import Login from './Login.jsx';

const ASHA = { id: '6650a1b2c3d4e5f6a7b8c9d0', name: 'Asha', email: 'asha@example.com' };
const HOME_PAGE_TEXT = 'Signed-in home page (stub)';
const SESSION_CHECK_ONLY = ['GET /api/auth/me'];

const json = (status, body) => new Response(JSON.stringify(body), { status });
const wrongPassword = () => json(401, { error: { message: 'Incorrect email or password' } });

/**
 * Replaces fetch with a fake API for one test. `routes` maps "METHOD /api/path" to a function that
 * returns a Response (or a promise of one). GET /api/auth/me answers 401, so the user starts signed
 * out. A request with no route gets a 501 whose message names it, so a surprise shows up in failures.
 */
function stubApi(routes = {}) {
  const handlers = {
    'GET /api/auth/me': () => json(401, { error: { message: 'Please log in to continue' } }),
    ...routes,
  };
  const fetch = vi.fn(async (url, init = {}) => {
    const key = `${init.method ?? 'GET'} ${url}`;
    return handlers[key] ? handlers[key](init) : json(501, { error: { message: `No fake route for ${key}` } });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

/** Every request the page made, in order, as "METHOD /api/path". */
const requestsMade = (fetch) => fetch.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`);

/**
 * Opens /login signed out, wired like App.jsx: Login sits behind PublicOnlyRoute, and a successful
 * login sends the user on to "/". "/" is a stub behind ProtectedRoute rather than the real dashboard,
 * so these tests don't depend on what the dashboard loads.
 */
async function openLoginPage(routes) {
  const fetch = stubApi(routes);
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route element={<PublicOnlyRoute />}>
                <Route path="/login" element={<Login />} />
              </Route>
              <Route element={<ProtectedRoute />}>
                <Route path="/" element={<p>{HOME_PAGE_TEXT}</p>} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: 'Welcome back' });
  return { user, fetch, email: screen.getByLabelText('Email'), password: screen.getByLabelText('Password') };
}

const logInButton = () => screen.getByRole('button', { name: 'Log in' });
const demoButton = () => screen.getByRole('button', { name: 'Use demo account' });

describe('checks before anything is sent', () => {
  it('submitting the empty form shows both messages, focuses Email and sends nothing', async () => {
    const { user, fetch, email, password } = await openLoginPage();

    await user.click(logInButton());

    expect(email).toBeInvalid();
    expect(email).toHaveAccessibleDescription('Email is required');
    expect(password).toBeInvalid();
    expect(password).toHaveAccessibleDescription('Password is required');
    expect(email).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(requestsMade(fetch)).toEqual(SESSION_CHECK_ONLY);
  });

  it.each(['asha@', 'asha@example', 'a b@c.co'])('rejects the email %j without sending anything', async (badEmail) => {
    const { user, fetch, email, password } = await openLoginPage();

    await user.type(email, badEmail);
    await user.type(password, 'secret123');
    await user.click(logInButton());

    expect(email).toHaveValue(badEmail);
    expect(email).toBeInvalid();
    expect(email).toHaveAccessibleDescription('Enter a valid email address');
    expect(email).toHaveFocus();
    expect(password).not.toHaveAttribute('aria-invalid');
    expect(requestsMade(fetch)).toEqual(SESSION_CHECK_ONLY);
  });

  it('rejects an email longer than 254 characters without sending anything', async () => {
    const { user, fetch, email, password } = await openLoginPage();
    const longEmail = `${'a'.repeat(243)}@example.com`;
    expect(longEmail).toHaveLength(255);

    await user.click(email);
    await user.paste(longEmail);
    await user.type(password, 'secret123');
    await user.click(logInButton());

    expect(email).toHaveValue(longEmail);
    expect(email).toHaveAccessibleDescription('Email is too long');
    expect(requestsMade(fetch)).toEqual(SESSION_CHECK_ONLY);
  });

  it('with a valid email and no password, shows only the password error and focuses Password', async () => {
    const { user, fetch, email, password } = await openLoginPage();

    await user.type(email, 'asha@example.com');
    await user.click(logInButton());

    expect(email).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('Email is required')).not.toBeInTheDocument();
    expect(password).toBeInvalid();
    expect(password).toHaveAccessibleDescription('Password is required');
    expect(password).toHaveFocus();
    expect(requestsMade(fetch)).toEqual(SESSION_CHECK_ONLY);
  });
});

describe('messages clear as the fields are fixed', () => {
  it('does not complain while the email is typed before the first submit', async () => {
    const { user, email } = await openLoginPage();

    await user.type(email, 'asha@');

    expect(email).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('Enter a valid email address')).not.toBeInTheDocument();
  });

  it('after a failed submit, re-checks the email as it changes and clears the message once valid, without sending', async () => {
    const { user, fetch, email, password } = await openLoginPage();
    await user.click(logInButton());
    expect(email).toHaveAccessibleDescription('Email is required');

    await user.type(email, 'asha');
    expect(email).toHaveAccessibleDescription('Enter a valid email address');

    await user.type(email, '@example.com');
    expect(email).not.toHaveAttribute('aria-invalid');
    expect(email).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText('Enter a valid email address')).not.toBeInTheDocument();

    expect(password).toHaveAccessibleDescription('Password is required');
    expect(requestsMade(fetch)).toEqual(SESSION_CHECK_ONLY);
  });
});

describe('"Use demo account"', () => {
  it('fills in the demo account, clears the field errors and focuses "Log in", without logging in', async () => {
    const { user, fetch, email, password } = await openLoginPage();
    await user.click(logInButton());
    expect(email).toBeInvalid();

    await user.click(demoButton());

    expect(email).toHaveValue('demo@fairshare.app');
    expect(password).toHaveValue('Demo@1234');
    expect(email).not.toHaveAttribute('aria-invalid');
    expect(password).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('Email is required')).not.toBeInTheDocument();
    expect(screen.queryByText('Password is required')).not.toBeInTheDocument();
    expect(logInButton()).toHaveFocus();
    expect(requestsMade(fetch)).toEqual(SESSION_CHECK_ONLY);
  });

  it('also clears the alert from a failed login', async () => {
    const { user, email, password } = await openLoginPage({ 'POST /api/auth/login': wrongPassword });
    await user.type(email, 'asha@example.com');
    await user.type(password, 'wrong-password1');
    await user.click(logInButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password');

    await user.click(demoButton());

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(email).toHaveValue('demo@fairshare.app');
    expect(password).toHaveValue('Demo@1234');
  });
});

describe('logging in', () => {
  it('posts the trimmed email and the password exactly as typed to /api/auth/login, with the session cookie', async () => {
    const { user, fetch, email, password } = await openLoginPage({
      'POST /api/auth/login': () => json(200, { user: ASHA }),
    });

    await user.type(email, '  asha@example.com  ');
    await user.type(password, ' secret 123 ');
    await user.click(logInButton());
    await screen.findByText(HOME_PAGE_TEXT);

    expect(requestsMade(fetch)).toEqual(['GET /api/auth/me', 'POST /api/auth/login']);
    const [, init] = fetch.mock.calls[1];
    expect(init).toMatchObject({
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    expect(JSON.parse(init.body)).toEqual({ email: 'asha@example.com', password: ' secret 123 ' });
  });

  it('on success leaves the login page for "/" and says welcome back', async () => {
    const { user, email, password } = await openLoginPage({
      'POST /api/auth/login': () => json(200, { user: ASHA }),
    });

    await user.type(email, 'asha@example.com');
    await user.type(password, 'secret123');
    await user.click(logInButton());

    expect(await screen.findByText(HOME_PAGE_TEXT)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Welcome back' })).not.toBeInTheDocument();
    const notifications = screen.getByRole('region', { name: 'Notifications' });
    expect(await within(notifications).findByText('Welcome back, Asha')).toBeInTheDocument();
  });

  it('while waiting, shows "Logging in…", disables both buttons and does not send twice', async () => {
    let answerLogin;
    const { user, fetch, email, password } = await openLoginPage({
      'POST /api/auth/login': () =>
        new Promise((resolve) => {
          answerLogin = resolve;
        }),
    });
    await user.type(email, 'asha@example.com');
    await user.type(password, 'secret123');

    await user.click(logInButton());

    expect(screen.getByRole('button', { name: 'Logging in…' })).toBeDisabled();
    expect(demoButton()).toBeDisabled();

    await user.type(password, '{Enter}');
    expect(requestsMade(fetch).filter((request) => request === 'POST /api/auth/login')).toHaveLength(1);

    answerLogin(wrongPassword());
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeEnabled();
  });
});

describe('when the server turns the login down', () => {
  it('shows a wrong password as an alert above the form, leaves the fields valid and enables "Log in" again', async () => {
    const { user, email, password } = await openLoginPage({ 'POST /api/auth/login': wrongPassword });

    await user.type(email, 'asha@example.com');
    await user.type(password, 'wrong-password1');
    await user.click(logInButton());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Incorrect email or password');
    expect(alert).toHaveClass('form-alert');
    // "Log in" was disabled while it had focus, which drops focus in browsers: the alert takes it.
    expect(alert).toHaveFocus();
    expect(email).not.toHaveAttribute('aria-invalid');
    expect(password).not.toHaveAttribute('aria-invalid');
    expect(email).toHaveValue('asha@example.com');
    expect(logInButton()).toBeEnabled();
  });

  it('puts a server error about the email under the Email field instead of in an alert', async () => {
    const { user, email, password } = await openLoginPage({
      'POST /api/auth/login': () =>
        json(400, {
          error: { message: 'Validation failed', details: [{ field: 'email', message: 'Enter a valid email address' }] },
        }),
    });

    await user.type(email, 'asha@example.com');
    await user.type(password, 'secret123');
    await user.click(logInButton());

    await screen.findByText('Enter a valid email address');
    expect(email).toBeInvalid();
    expect(email).toHaveAccessibleDescription('Enter a valid email address');
    expect(email).toHaveFocus();
    expect(password).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('Validation failed')).not.toBeInTheDocument();
    expect(logInButton()).toBeEnabled();
  });

  it("says it can't reach the server when the request fails", async () => {
    const { user, email, password } = await openLoginPage({
      'POST /api/auth/login': () => {
        throw new TypeError('Failed to fetch');
      },
    });

    await user.type(email, 'asha@example.com');
    await user.type(password, 'secret123');
    await user.click(logInButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Can't reach the server. Check your connection and try again.",
    );
    expect(logInButton()).toBeEnabled();
  });

  it('shows a general message, not a JavaScript error, when a success response has the wrong shape', async () => {
    const { user, email, password } = await openLoginPage({
      'POST /api/auth/login': () => json(200, null),
    });

    await user.type(email, 'asha@example.com');
    await user.type(password, 'secret123');
    await user.click(logInButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Please try again.');
    expect(screen.queryByText(/Cannot destructure/)).not.toBeInTheDocument();
    expect(logInButton()).toBeEnabled();
  });

  it('falls back to a general message when the error response is not JSON', async () => {
    const { user, email, password } = await openLoginPage({
      'POST /api/auth/login': () => new Response('<h1>Internal Server Error</h1>', { status: 500 }),
    });

    await user.type(email, 'asha@example.com');
    await user.type(password, 'secret123');
    await user.click(logInButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Please try again.');
    expect(logInButton()).toBeEnabled();
  });
});

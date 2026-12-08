import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { MOCK_FAILING_EMAIL, MOCK_LOGIN } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { renderApp } from '@/test/utils';
import { safeRedirectTarget } from './redirect';

const API = 'http://localhost:3000/api';

async function fillAndSubmit(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  return user;
}

describe('login page', () => {
  it('shows required-field errors and sends no request when empty', async () => {
    const spy = vi.fn();
    server.use(http.post(`${API}/auth/login`, () => (spy(), HttpResponse.json({}, { status: 500 }))));
    renderApp('/login');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });

  it('validates the email format', async () => {
    renderApp('/login');
    await fillAndSubmit('not-an-email', 'whatever');
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
  });

  it('has labelled fields and a working password visibility toggle', async () => {
    renderApp('/login');
    const user = userEvent.setup();
    const password = await screen.findByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  });

  it('signs in with the development credentials and lands on /clinics by default', async () => {
    const { router } = renderApp('/login');
    await fillAndSubmit(MOCK_LOGIN.email, MOCK_LOGIN.password);
    expect(await screen.findByRole('heading', { name: 'Clinics' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/clinics');
    expect(screen.getByText('Platform Admin')).toBeInTheDocument();
    // The mock session is a simple flag. No credentials or tokens are stored anywhere.
    expect(sessionStorage.getItem('clinic-console.mock-session')).toBe('1');
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain(MOCK_LOGIN.password);
    expect(localStorage.length).toBe(0);
  });

  it('shows an invalid-credentials message and clears the password', async () => {
    renderApp('/login');
    await fillAndSubmit(MOCK_LOGIN.email, 'wrong-password');
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(sessionStorage.getItem('clinic-console.mock-session')).toBeNull();
  });

  it('shows a server-problem message for 5xx errors', async () => {
    renderApp('/login');
    await fillAndSubmit(MOCK_FAILING_EMAIL, 'anything');
    expect(await screen.findByRole('alert')).toHaveTextContent('server problem');
  });

  it('shows a network message when the server is unreachable', async () => {
    server.use(http.post(`${API}/auth/login`, () => HttpResponse.error()));
    renderApp('/login');
    await fillAndSubmit(MOCK_LOGIN.email, MOCK_LOGIN.password);
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
  });

  it('prevents duplicate submissions while a sign-in is in flight', async () => {
    const spy = vi.fn();
    server.use(
      http.post(`${API}/auth/login`, async () => {
        spy();
        await delay(150);
        return HttpResponse.json({ code: 'INVALID_CREDENTIALS' }, { status: 401 });
      }),
    );
    renderApp('/login');
    const user = await fillAndSubmit(MOCK_LOGIN.email, MOCK_LOGIN.password);
    const button = screen.getByRole('button', { name: /Signing in/ });
    expect(button).toBeDisabled();
    await user.click(button);
    await user.keyboard('{Enter}');
    await screen.findByRole('alert');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('returns to the originally requested route (with its filters) after login', async () => {
    const { router } = renderApp('/clinics?show=grace&q=kumar');
    await fillAndSubmit(MOCK_LOGIN.email, MOCK_LOGIN.password);
    await screen.findByRole('heading', { name: 'Clinics' });
    expect(router.state.location.pathname).toBe('/clinics');
    expect(router.state.location.search).toBe('?show=grace'); // filters return; search text is never kept in a URL
  });

  it('puts no credentials in the URL', async () => {
    const { router } = renderApp('/login');
    await fillAndSubmit(MOCK_LOGIN.email, 'wrong');
    await screen.findByRole('alert');
    expect(router.state.location.search).toBe('');
    expect(router.state.location.pathname).toBe('/login');
  });

  it('redirects away from /login when already signed in', async () => {
    const { router } = renderApp('/login', { signedIn: true });
    await screen.findByRole('heading', { name: 'Clinics' });
    expect(router.state.location.pathname).toBe('/clinics');
  });
});

describe('safeRedirectTarget', () => {
  it('only allows internal paths', () => {
    expect(safeRedirectTarget('/plans')).toBe('/plans');
    expect(safeRedirectTarget('/clinics?show=grace')).toBe('/clinics?show=grace');
    expect(safeRedirectTarget('https://evil.example')).toBe('/clinics');
    expect(safeRedirectTarget('//evil.example')).toBe('/clinics');
    expect(safeRedirectTarget('/\\evil.example')).toBe('/clinics');
    expect(safeRedirectTarget('/login')).toBe('/clinics');
    expect(safeRedirectTarget(undefined)).toBe('/clinics');
    expect(safeRedirectTarget(42)).toBe('/clinics');
  });
});

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { endMockSession } from '@/mocks/session';
import { MOCK_LOGIN } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { renderApp } from '@/test/utils';

const API = 'http://localhost:3000/api';

describe('protected routes and session handling', () => {
  it('sends signed-out visitors to /login and requests no console data', async () => {
    const protectedCalls = vi.fn();
    server.use(
      http.get(`${API}/clinics`, () => (protectedCalls('clinics'), HttpResponse.json({}, { status: 401 }))),
      http.get(`${API}/plans`, () => (protectedCalls('plans'), HttpResponse.json({}, { status: 401 }))),
    );
    const { router } = renderApp('/clinics');
    expect(await screen.findByRole('heading', { name: 'Platform Console sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(protectedCalls).not.toHaveBeenCalled();
  });

  it('does not fetch console data until the session check has succeeded', async () => {
    const order: string[] = [];
    server.use(
      http.get(`${API}/auth/session`, async () => {
        order.push('session');
        await new Promise((r) => setTimeout(r, 60));
        return HttpResponse.json({ user: { id: 'u', name: 'Platform Admin', email: MOCK_LOGIN.email, role: 'PLATFORM_ADMIN' } });
      }),
      http.get(`${API}/clinics`, () => (order.push('clinics'), HttpResponse.json({ items: [], total: 0 }))),
      http.get(`${API}/plans`, () => (order.push('plans'), HttpResponse.json({ items: [] }))),
    );
    renderApp('/clinics', { signedIn: true });
    expect(await screen.findByText('Checking your session…')).toBeInTheDocument();
    expect(order).toEqual(['session']);
    await screen.findByRole('heading', { name: 'Clinics' });
    expect(order[0]).toBe('session');
  });

  it('restores a mock session after a refresh without showing the login page', async () => {
    renderApp('/clinics', { signedIn: true });
    expect(await screen.findByRole('heading', { name: 'Clinics' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Platform Console sign in' })).not.toBeInTheDocument();
  });

  it('shows a retryable error (not the login page) if the session check itself fails', async () => {
    server.use(http.get(`${API}/auth/session`, () => HttpResponse.json({}, { status: 503 })));
    renderApp('/clinics');
    expect(await screen.findByText('Could not check your session')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('signs out, clears protected data and returns to /login (without remembering the old route)', async () => {
    const { router, client } = renderApp('/clinics?show=grace', { signedIn: true });
    await screen.findByText(/Showing \d+ of/);
    expect(client.getQueryCache().findAll({ queryKey: ['clinics'] }).length).toBeGreaterThan(0);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Platform Console sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state).toEqual({});
    expect(sessionStorage.getItem('clinic-console.mock-session')).toBeNull();
    expect(client.getQueryCache().findAll({ queryKey: ['clinics'] })).toHaveLength(0);
    expect(client.getQueryCache().findAll({ queryKey: ['plans'] })).toHaveLength(0);
  });

  it('handles session expiry: clears data, explains, and returns to the same page after sign-in', async () => {
    const { router, client } = renderApp('/clinics?show=exp30', { signedIn: true });
    await screen.findByText(/Showing \d+ of/);

    endMockSession(); // the "server" forgets the session
    await client.invalidateQueries({ queryKey: ['clinics'] }); // next protected call answers 401

    expect(await screen.findByRole('heading', { name: 'Platform Console sign in' })).toBeInTheDocument();
    expect(screen.getByText('Your session has expired. Please sign in again.')).toBeInTheDocument();
    expect(client.getQueryCache().findAll({ queryKey: ['clinics'] })).toHaveLength(0);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Email'), MOCK_LOGIN.email);
    await user.type(screen.getByLabelText('Password'), MOCK_LOGIN.password);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByRole('heading', { name: 'Clinics' });
    expect(router.state.location.pathname + router.state.location.search).toBe('/clinics?show=exp30');
  });

  it('treats 403 as forbidden, not as an ended session', async () => {
    server.use(http.get(`${API}/clinics`, () => HttpResponse.json({ code: 'FORBIDDEN' }, { status: 403 })));
    renderApp('/clinics', { signedIn: true });
    expect(await screen.findByText('No permission')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Platform Console sign in' })).not.toBeInTheDocument();
  });

  it('opens every console route directly, and shows a not-found page for unknown ones', async () => {
    const { router } = renderApp('/plans/new', { signedIn: true });
    expect(await screen.findByRole('heading', { name: 'New plan' })).toBeInTheDocument();
    await router.navigate('/audit');
    expect(await screen.findByRole('heading', { name: 'Audit log' })).toBeInTheDocument();
    await router.navigate('/plans');
    expect(await screen.findByRole('heading', { name: 'Plans' })).toBeInTheDocument();
    await router.navigate('/plans/pro/edit');
    expect(await screen.findByRole('heading', { name: 'Edit plan: Pro' })).toBeInTheDocument();
    await router.navigate('/clinics/new');
    expect(await screen.findByRole('heading', { name: 'Onboard clinic' })).toBeInTheDocument();
    await router.navigate('/nowhere');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('link', { name: 'Clinics' })).toBeInTheDocument());
  });
});

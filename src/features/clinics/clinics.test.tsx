import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import { setMockScenario } from '@/mocks/db';
import { renderApp } from '@/test/utils';
import { seedClinicId as sid } from '@/mocks/db';

const rowNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('link')[0]?.textContent);

async function openList(path = '/clinics') {
  const utils = renderApp(path, { signedIn: true });
  await screen.findByText(/Showing \d+ of/);
  return utils;
}

describe('Clinics list', () => {
  it('shows the reference columns, ordered by soonest expiry', async () => {
    await openList();
    const headers = within(screen.getAllByRole('row')[0]!).getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers.slice(0, 6)).toEqual(['Clinic', 'Plan and duration', 'Status', 'Expiry and days left', 'Total users', 'WhatsApp messages']);
    const names = rowNames();
    expect(names[0]).toBe('Sample Clinic D'); // expired 56 days ago
    expect(names[1]).toBe('Sample Clinic K');
    expect(screen.getByText('Showing 13 of 13 clinics · soonest expiry first')).toBeInTheDocument();
  });

  it('shows plan, status badge, expiry with relative days, users and WhatsApp usage', async () => {
    await openList();
    const row = screen.getByRole('link', { name: 'Kumar Clinic' }).closest('tr')!;
    expect(within(row).getByText('Salem')).toBeInTheDocument();
    expect(within(row).getByText('Basic')).toBeInTheDocument();
    expect(within(row).getByText('3 months')).toBeInTheDocument();
    expect(within(row).getByText('Grace')).toBeInTheDocument();
    expect(within(row).getByText('28 Nov 2026')).toBeInTheDocument();
    expect(within(row).getByText('7 days ago')).toBeInTheDocument();
    expect(within(row).getByText('95 of 300')).toBeInTheDocument();
  });

  it('searches by clinic name and by city without putting the search text in the URL', async () => {
    const { router } = await openList();
    const user = userEvent.setup();
    await user.type(screen.getByRole('searchbox', { name: 'Search by clinic name, city, phone or Clinic ID' }), 'salem');
    await waitFor(() => expect(rowNames()).toEqual(['Kumar Clinic', 'Sample Clinic H']), { timeout: 4000 });
    expect(router.state.location.search).toBe('');
    expect(screen.getByText('Showing 2 of 13 clinics · soonest expiry first')).toBeInTheDocument();

    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'sri');
    await waitFor(() => expect(rowNames()).toEqual(['Sri Clinic']), { timeout: 4000 });
  });

  it('applies quick filter and plan together, then clears everything', async () => {
    const { router } = await openList();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Status & expiry'), 'exp30');
    await waitFor(() => expect(router.state.location.search).toBe('?show=exp30'));
    await waitFor(() => expect(rowNames()).toEqual(['Sample Clinic F', 'Sample Clinic B', 'Sample Clinic G', 'Sample Clinic C', 'Sample Clinic H']));

    await user.selectOptions(await screen.findByLabelText('Subscription plan'), 'Basic');
    await waitFor(() => expect(rowNames()).toEqual(['Sample Clinic G', 'Sample Clinic C']));
    expect(router.state.location.search).toBe('?show=exp30&plan=basic');

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(rowNames()).toHaveLength(13));
    expect(router.state.location.search).toBe('');
    expect(screen.getByLabelText('Status & expiry')).toHaveValue('all');
    expect(screen.getByLabelText('Subscription plan')).toHaveValue('all');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('restores filters from the URL on first load', async () => {
    await openList('/clinics?show=readonly&plan=basic');
    await waitFor(() => expect(rowNames()).toEqual(['Sample Clinic J']));
    expect(screen.getByLabelText('Status & expiry')).toHaveValue('readonly');
  });

  it('includes day-15 and excludes day-16 for "Expiring in 15 days"', async () => {
    await openList('/clinics?show=exp15');
    await waitFor(() => expect(rowNames()).toEqual(['Sample Clinic F', 'Sample Clinic B', 'Sample Clinic G']));
  });

  it('searches a phone number through request bodies only, and keeps it while opening and closing a clinic', async () => {
    const urls: string[] = [];
    const listener = ({ request }: { request: Request }) => void urls.push(request.url);
    server.events.on('request:start', listener);
    const { router } = await openList('/clinics?show=grace');
    const user = userEvent.setup();
    await user.type(screen.getByRole('searchbox'), '0424 2000001');
    await waitFor(() => expect(rowNames()).toEqual(['Kumar Clinic']), { timeout: 4000 });
    await user.click(screen.getByRole('link', { name: 'Kumar Clinic' }));
    const dialog = await screen.findByRole('dialog', { name: 'Kumar Clinic' });
    expect(router.state.location.pathname).toBe(`/clinics/${sid(2)}`); // full details page, as before
    await user.click(within(dialog).getByRole('button', { name: /^Close/ }));
    expect(screen.getByRole('searchbox')).toHaveValue('0424 2000001');
    expect(router.state.location.search).toBe('?show=grace');
    expect(urls.some((url) => url.endsWith('/clinics/search'))).toBe(true);
    expect(urls.join(' ')).not.toMatch(/0424|2000001|[?&]q=/);
    server.events.removeListener('request:start', listener);
  });

  it('removes search text from an old link without using it', async () => {
    const { router } = await openList('/clinics?q=04242000001&show=grace');
    await waitFor(() => expect(router.state.location.search).toBe('?show=grace'));
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('shows a no-match state with a working Clear filters button', async () => {
    await openList();
    await userEvent.setup().type(screen.getByRole('searchbox'), 'zzz');
    expect(await screen.findByText('No clinics match')).toBeInTheDocument();
    await userEvent.setup().click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    await waitFor(() => expect(rowNames()).toHaveLength(13));
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('shows an empty state when there are no clinics at all', async () => {
    setMockScenario('empty');
    renderApp('/clinics', { signedIn: true });
    expect(await screen.findByText('No clinics yet')).toBeInTheDocument();
  });

  it('shows a loading state, then an error state that can be retried', async () => {
    server.use(http.get('http://localhost:3000/api/clinics', () => HttpResponse.json({ code: 'BOOM' }, { status: 500 })));
    renderApp('/clinics', { signedIn: true });
    expect(await screen.findByText('Loading clinics…')).toBeInTheDocument();
    expect(await screen.findByText('Could not load clinics')).toBeInTheDocument();
    server.resetHandlers(); // the "server" recovers
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText(/Showing 13 of 13/);
  });

  it('keeps unknown filter values harmless', async () => {
    await openList('/clinics?show=bogus');
    expect(screen.getByLabelText('Status & expiry')).toHaveValue('all');
    expect(rowNames()).toHaveLength(13);
  });
});

describe('Clinic detail modal route', () => {
  it('opens from a row, keeps the filters in the URL, and closes back to the filtered list', async () => {
    const { router } = await openList('/clinics?show=grace');
    const user = userEvent.setup();
    await waitFor(() => expect(rowNames()).toContain('Kumar Clinic'));
    await user.click(screen.getByRole('link', { name: 'Kumar Clinic' }));
    const dialog = await screen.findByRole('dialog', { name: 'Kumar Clinic' });
    expect(router.state.location.pathname).toBe(`/clinics/${sid(2)}`);
    expect(router.state.location.search).toBe('?show=grace');
    expect(within(dialog).getByRole('button', { name: 'Renew / extend' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close clinic details' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe('/clinics');
    expect(router.state.location.search).toBe('?show=grace');
  });

  it('renders the list behind the modal on a direct visit, and Escape returns to /clinics', async () => {
    const { router } = renderApp(`/clinics/${sid(1)}`, { signedIn: true });
    const dialog = await screen.findByRole('dialog', { name: 'Sri Clinic' });
    expect(within(dialog).getByText('Active')).toBeInTheDocument();
    expect(await screen.findByText(/Showing 13 of 13/)).toBeInTheDocument(); // list is mounted behind
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/clinics'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows a clear message for an unknown clinic and still closes to /clinics', async () => {
    const { router } = renderApp('/clinics/does-not-exist', { signedIn: true });
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Clinic not found')).toBeInTheDocument();
    await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Close clinic details' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/clinics'));
  });
});

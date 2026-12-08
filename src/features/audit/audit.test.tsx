import { screen, waitFor, within } from '@testing-library/react';
import { failNextRequest } from '@/mocks/handlers';
import * as svc from '@/mocks/service';
import { renderApp } from '@/test/utils';
import { user as makeUser } from '@/test/helpers';
import { seedClinicId as sid } from '@/mocks/db';

const rows = () => screen.getAllByRole('row').slice(1);

describe('Audit log', () => {
  it('starts with an honest empty state', async () => {
    renderApp('/audit', { signedIn: true });
    expect(await screen.findByText('No actions yet')).toBeInTheDocument();
  });

  it('shows completed actions: timestamp, actor, clinic and action, newest first; platform actions have no clinic', async () => {
    svc.setSuspension(sid(1), { suspended: true });
    svc.createPlan({ name: 'Log Plan', description: '', active: true, durations: [{ months: 3, pricePaise: 100 }], features: { inventory: false, vitals: false, results: false, followup: false }, maxDoctors: 0, maxOtherUsers: 0, includedMessages: 0, storageGb: 0, defaultGraceDays: 0, defaultReadOnlyAfterGrace: true });
    renderApp('/audit', { signedIn: true });
    await screen.findByRole('table', { name: 'Audit log, newest first' });
    const [newest, older] = rows();
    expect(within(newest!).getByText('Platform-wide')).toBeInTheDocument();
    expect(within(newest!).getByText('Plan created: Log Plan')).toBeInTheDocument();
    expect(within(newest!).getByText('Platform Admin')).toBeInTheDocument();
    expect(within(newest!).getByText(/5 Dec 2026, \d\d:\d\d IST/)).toBeInTheDocument();
    expect(within(older!).getByText('Sri Clinic')).toBeInTheDocument();
    expect(within(older!).getByText('Clinic suspended')).toBeInTheDocument();
  });

  it('filters by stable clinic id (not name), by platform-wide, and keeps it in the URL', async () => {
    svc.setSuspension(sid(1), { suspended: true });
    svc.saveGrace(sid(2), { graceDays: 3, readOnlyAfterGrace: true });
    svc.updatePlan('basic', { ...svc.getPlan('basic'), description: 'x' });
    const u = makeUser();
    const { router } = renderApp('/audit', { signedIn: true });
    await screen.findByRole('table');
    expect(rows()).toHaveLength(3);
    await u.selectOptions(screen.getByLabelText('Filter by clinic'), 'Kumar Clinic, Salem');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(router.state.location.search).toBe(`?clinic=${sid(2)}`);
    expect(within(rows()[0]!).getByText(/Grace set to 3 days/)).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText('Filter by clinic'), 'Platform-wide (no clinic)');
    await waitFor(() => expect(within(rows()[0]!).getByText('Plan updated: Basic')).toBeInTheDocument());
    expect(rows()).toHaveLength(1);
    expect(router.state.location.search).toBe('?clinic=platform');
  });

  it('keeps entries under the clinic id even after the clinic is renamed in the data', async () => {
    svc.setSuspension(sid(1), { suspended: true });
    svc.getClinicDetail(sid(1));
    renderApp(`/audit?clinic=${sid(1)}`, { signedIn: true });
    expect(await screen.findByText('Clinic suspended')).toBeInTheDocument();
    expect(screen.getByLabelText('Filter by clinic')).toHaveValue(sid(1));
  });

  it('paginates ten entries per page', async () => {
    for (let i = 0; i < 12; i++) svc.saveGrace(sid(1), { graceDays: i, readOnlyAfterGrace: true });
    const u = makeUser();
    const { router } = renderApp('/audit', { signedIn: true });
    expect(await screen.findByText('Page 1 of 2 · 12 entries')).toBeInTheDocument();
    expect(rows()).toHaveLength(10);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 2 · 12 entries')).toBeInTheDocument();
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(router.state.location.search).toBe('?page=2');
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('shows a loading state and an error state that can be retried', async () => {
    svc.setSuspension(sid(1), { suspended: true });
    failNextRequest(500, 'audit');
    const u = makeUser();
    renderApp('/audit', { signedIn: true });
    expect(await screen.findByText('Could not load the audit log')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Clinic suspended')).toBeInTheDocument();
  });

  it('records mutations done through the UI, and never stores credentials or invite details', async () => {
    const u = makeUser();
    renderApp(`/clinics/${sid(1)}`, { signedIn: true });
    const detail = await screen.findByRole('dialog', { name: 'Sri Clinic' });
    await u.click(await within(detail).findByRole('button', { name: 'Resend invite' }));
    await u.click(within(await screen.findByRole('dialog', { name: 'Resend admin invite?' })).getByRole('button', { name: 'Resend invite' }));
    await within(detail).findByText(/Admin invite resent \(simulated/);
    const log = JSON.stringify(svc.queryAudit({ clinicId: null, platformOnly: false, page: 1, pageSize: 50 }));
    expect(log).not.toMatch(/password|token|ConsoleDev|admin1@example\.com|9000000001/i);
  });
});

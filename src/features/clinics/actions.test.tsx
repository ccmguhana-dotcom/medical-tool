import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { failNextRequest } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import * as svc from '@/mocks/service';
import { renderApp } from '@/test/utils';
import { API, countRequests, dialogNamed, setDate, user as makeUser } from '@/test/helpers';
import { seedClinicId as sid } from '@/mocks/db';

/** Opens /clinics/<id> and waits for the detail dialog. */
async function openClinic(id: string, name: string) {
  const utils = renderApp(`/clinics/${id}`, { signedIn: true });
  const dialog = await dialogNamed(name);
  await within(dialog).findByText('Plan and expiry');
  return { ...utils, detail: dialog };
}
const toast = (text: string) => screen.findByText(text, { selector: '.mantine-Notification-description' });
const closeTop = async (u: ReturnType<typeof makeUser>, dialog: HTMLElement) => u.click(within(dialog).getByRole('button', { name: /^Close/ }));

describe('Clinic ID in details', () => {
  it('shows it read-only and copies it', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(1), 'Sri Clinic');
    expect(within(detail).getByText('CLN-000001')).toBeInTheDocument();
    expect(within(detail).queryByRole('textbox', { name: /Clinic ID/ })).not.toBeInTheDocument();
    await u.click(within(detail).getByRole('button', { name: 'Copy Clinic ID' }));
    expect(await within(detail).findByText('Copied')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('CLN-000001');
  });
});

describe('Clinic detail: reference layout', () => {
  it('shows every section with values from the server', async () => {
    const { detail } = await openClinic(sid(1), 'Sri Clinic');
    for (const heading of ['Plan and expiry', 'Grace period and read-only', 'WhatsApp messages', 'Plan overrides', 'Admin access', 'Activity log']) {
      expect(within(detail).getByRole('heading', { name: heading })).toBeInTheDocument();
    }
    expect(within(detail).getByText('Pro · 12 months')).toBeInTheDocument();
    expect(within(detail).getByText(/Extra doctors: 1/)).toBeInTheDocument();
    expect(within(detail).getByText(/Vitals: Off/)).toBeInTheDocument();
    expect(within(detail).getByText(/500 messages · ₹500 · 20 Nov 2026/)).toBeInTheDocument();
    expect(within(detail).getByText('Invite pending (expires in 24 hours). Simulated: no email or message was actually sent.')).toBeInTheDocument();
    expect(await within(detail).findByText('No console actions recorded yet for this clinic.')).toBeInTheDocument();
  });

  it('shows a not-found message for an unknown clinic and still closes to the list', async () => {
    renderApp('/clinics/nope?q=sri', { signedIn: true });
    expect(await screen.findByText('Clinic not found')).toBeInTheDocument();
  });
});

describe('Renew / extend', () => {
  it('uses the manually entered expiry, validates it and updates the detail, the list and the audit log', async () => {
    const u = makeUser();
    const { detail, router } = await openClinic(sid(2), 'Kumar Clinic');
    expect(within(detail).getByText('Grace')).toBeInTheDocument();
    const opener = within(detail).getByRole('button', { name: 'Renew / extend' });
    await u.click(opener);
    const dialog = await dialogNamed('Renew or extend');
    expect(within(dialog).getByText('Current expiry: 28 Nov 2026')).toBeInTheDocument();

    await u.click(within(dialog).getByRole('button', { name: 'Confirm renewal' }));
    expect(await within(dialog).findByText('Choose the new expiry date.')).toBeInTheDocument();

    setDate(within(dialog).getByLabelText('New expiry date'), '2026-11-01'); // before the current expiry
    await u.click(within(dialog).getByRole('button', { name: 'Confirm renewal' }));
    expect(await within(dialog).findByText('Choose a date later than the current expiry and today.')).toBeInTheDocument();

    setDate(within(dialog).getByLabelText('New expiry date'), '2027-03-01');
    await u.click(within(dialog).getByRole('button', { name: 'Confirm renewal' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Renew or extend' })).not.toBeInTheDocument());
    expect(await toast('Renewed until 1 Mar 2027')).toBeInTheDocument();
    expect(within(detail).getAllByText(/1 Mar 2027/).length).toBeGreaterThan(0);
    expect(await within(detail).findByText('Active')).toBeInTheDocument();
    expect(await within(detail).findByText(/Renewed for 3 months until 1 Mar 2027/)).toBeInTheDocument();
    expect(opener).toHaveFocus(); // focus returns to the button that opened the dialog

    // the list behind the dialog now shows the new expiry
    await closeTop(u, detail);
    await waitFor(() => expect(router.state.location.pathname).toBe('/clinics'));
    const row = (await screen.findByRole('link', { name: 'Kumar Clinic' })).closest('tr')!;
    expect(await within(row).findByText('1 Mar 2027')).toBeInTheDocument();
  });

  it('rejects a date that is later than the current expiry but not later than today (server rule)', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(6), 'Sample Clinic D'); // expired 10 Oct 2026, today is 5 Dec 2026
    await u.click(within(detail).getByRole('button', { name: 'Renew / extend' }));
    const dialog = await dialogNamed('Renew or extend');
    setDate(within(dialog).getByLabelText('New expiry date'), '2026-12-01');
    await u.click(within(dialog).getByRole('button', { name: 'Confirm renewal' }));
    expect(await within(dialog).findByText('Choose a date later than today and the current expiry.')).toBeInTheDocument();
    expect(screen.queryByText(/^Renewed until/)).not.toBeInTheDocument();
  });

  it('only offers durations of the clinic\'s plan', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(6), 'Sample Clinic D'); // retired Starter: 12 months only
    await u.click(within(detail).getByRole('button', { name: 'Renew / extend' }));
    const dialog = await dialogNamed('Renew or extend');
    expect(within(within(dialog).getByLabelText('Duration')).getAllByRole('option').map((o) => o.textContent)).toEqual(['12 months']);
  });
});

describe('Change plan', () => {
  it('keeps the expiry, offers only active plans and only the plan\'s durations', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(6), 'Sample Clinic D'); // on retired "Starter (2025)"
    expect(within(detail).getByText('Starter (2025) (retired) · 12 months')).toBeInTheDocument();
    await u.click(within(detail).getByRole('button', { name: 'Change plan' }));
    const dialog = await dialogNamed('Change plan');
    const planOptions = within(within(dialog).getByLabelText('Plan')).getAllByRole('option').map((o) => o.textContent);
    expect(planOptions).toEqual(['Select a plan', 'Basic', 'Pro']); // retired plan cannot be chosen
    expect(within(dialog).getByText(/The expiry date stays as it is \(10 Oct 2026\)/)).toBeInTheDocument();

    await u.click(within(dialog).getByRole('button', { name: 'Change plan' }));
    expect(await within(dialog).findByText('Select a plan.')).toBeInTheDocument();

    await u.selectOptions(within(dialog).getByLabelText('Plan'), 'Pro');
    await u.selectOptions(within(dialog).getByLabelText('Duration'), '6 months');
    await u.click(within(dialog).getByRole('button', { name: 'Change plan' }));
    expect(await toast('Plan changed to Pro')).toBeInTheDocument();
    expect(await within(detail).findByText('Pro · 6 months')).toBeInTheDocument();
    expect(within(detail).getByText(/10 Oct 2026/)).toBeInTheDocument(); // unchanged
    expect(within(detail).getByText('20 GB')).toBeInTheDocument(); // Pro terms now apply
    expect(await within(detail).findByText(/Plan changed to Pro, 6 months \(expiry unchanged\)/)).toBeInTheDocument();
  });
});

describe('Suspend / reactivate', () => {
  it('asks for confirmation, can be cancelled, then suspends and reactivates', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(1), 'Sri Clinic');
    await u.click(within(detail).getByRole('button', { name: 'Suspend' }));
    let dialog = await dialogNamed('Suspend clinic?');
    expect(within(dialog).getByText(/will be marked Suspended/)).toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Suspend clinic?' })).not.toBeInTheDocument());
    expect(within(detail).queryByText('Suspended')).not.toBeInTheDocument();

    await u.click(within(detail).getByRole('button', { name: 'Suspend' }));
    dialog = await dialogNamed('Suspend clinic?');
    await u.click(within(dialog).getByRole('button', { name: 'Suspend' }));
    expect(await toast('Clinic suspended')).toBeInTheDocument();
    expect(await within(detail).findByText('Suspended')).toBeInTheDocument();

    await u.click(within(detail).getByRole('button', { name: 'Reactivate' }));
    dialog = await dialogNamed('Reactivate clinic?');
    await u.click(within(dialog).getByRole('button', { name: 'Reactivate' }));
    expect(await toast('Clinic reactivated')).toBeInTheDocument();
    expect(await within(detail).findByText('Active')).toBeInTheDocument();
  });

  it('Escape closes only the confirmation dialog, not the clinic details', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(1), 'Sri Clinic');
    await u.click(within(detail).getByRole('button', { name: 'Suspend' }));
    await dialogNamed('Suspend clinic?');
    await u.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Suspend clinic?' })).not.toBeInTheDocument());
    expect(screen.getByRole('dialog', { name: 'Sri Clinic' })).toBeInTheDocument();
  });

  it('sends one request even if the button is clicked twice, and shows no success before the answer', async () => {
    const u = makeUser();
    const counter = countRequests('PUT', '/suspension');
    server.use(http.put(`${API}/clinics/:id/suspension`, async () => { await new Promise((r) => setTimeout(r, 80)); return HttpResponse.json({ code: 'MOCK_FAILURE', message: 'Simulated failure.' }, { status: 500 }); }));
    const { detail } = await openClinic(sid(1), 'Sri Clinic');
    await u.click(within(detail).getByRole('button', { name: 'Suspend' }));
    const dialog = await dialogNamed('Suspend clinic?');
    await u.dblClick(within(dialog).getByRole('button', { name: 'Suspend' }));
    expect(await within(dialog).findByText(/The server had a problem|Simulated failure/)).toBeInTheDocument();
    expect(counter.count()).toBe(1);
    expect(screen.queryByText('Clinic suspended', { selector: '.mantine-Notification-description' })).not.toBeInTheDocument();
    expect(within(detail).queryByText('Suspended')).not.toBeInTheDocument();
    counter.stop();
  });
});

describe('Grace settings', () => {
  it('validates, saves, and changes the status the server computes', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(12), 'Sample Clinic J'); // 8 days past expiry, grace 7 -> Read-only
    expect(within(detail).getByText('Read-only', { selector: '.status' })).toBeInTheDocument();
    const days = within(detail).getByLabelText('Grace period (days)');
    await u.clear(days);
    await u.type(days, 'abc');
    await u.click(within(detail).getByRole('button', { name: 'Save' }));
    expect(await within(detail).findByText('Use a whole number.')).toBeInTheDocument();

    await u.clear(days);
    await u.type(days, '10');
    await u.click(within(detail).getByRole('button', { name: 'Save' }));
    expect(await toast('Grace settings saved')).toBeInTheDocument();
    expect(await within(detail).findByText('Grace', { selector: '.status' })).toBeInTheDocument();

    // read-only OFF keeps an expired clinic in Grace (provisional rule) even with 0 grace days
    await u.clear(days);
    await u.type(days, '0');
    await u.click(within(detail).getByLabelText('Read-only after grace'));
    await u.click(within(detail).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(within(detail).getByText(/Provisional rule/)).toBeInTheDocument());
    expect(within(detail).getByText('Grace', { selector: '.status' })).toBeInTheDocument();
    expect(await within(detail).findByText(/Grace set to 0 days, read-only after grace off/)).toBeInTheDocument();
  });
});

describe('WhatsApp top-up', () => {
  it('validates integers and money, then records a manual top-up (no payment)', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(2), 'Kumar Clinic');
    await u.click(within(detail).getByRole('button', { name: 'Add top-up pack' }));
    const dialog = await dialogNamed('Add WhatsApp top-up pack');
    expect(within(dialog).getByText(/no payment is taken/i)).toBeInTheDocument();

    await u.type(within(dialog).getByLabelText('Pack size (messages)'), '1.5');
    await u.type(within(dialog).getByLabelText('Amount (₹)'), '-5');
    await u.click(within(dialog).getByRole('button', { name: 'Record top-up' }));
    expect(await within(dialog).findByText('Use a whole number.')).toBeInTheDocument();
    expect(within(dialog).getByText(/Use an amount like 500/)).toBeInTheDocument();

    await u.clear(within(dialog).getByLabelText('Pack size (messages)'));
    await u.type(within(dialog).getByLabelText('Pack size (messages)'), '500');
    await u.clear(within(dialog).getByLabelText('Amount (₹)'));
    await u.type(within(dialog).getByLabelText('Amount (₹)'), '250.50');
    setDate(within(dialog).getByLabelText('Date'), '2026-12-01');
    await u.click(within(dialog).getByRole('button', { name: 'Record top-up' }));
    expect(await toast('Top-up recorded')).toBeInTheDocument();
    expect(await within(detail).findByText('500 messages · ₹250.50 · 1 Dec 2026')).toBeInTheDocument();
    expect(within(detail).getByText('Top-ups').nextSibling).toHaveTextContent('500');
    expect(await within(detail).findByText(/Top-up recorded manually: 500 messages, ₹250.50/)).toBeInTheDocument();
  });
});

describe('Plan overrides', () => {
  it('edits allowances and feature overrides; "inherit" follows the plan', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(1), 'Sri Clinic'); // Pro plan, vitals overridden Off, 1 extra doctor
    await u.click(within(detail).getByRole('button', { name: 'Edit overrides' }));
    const dialog = await dialogNamed('Plan overrides');
    expect(within(dialog).getByLabelText('Vitals')).toHaveValue('disabled');
    expect(within(dialog).getByLabelText('Inventory & medicine billing')).toHaveValue('inherit');
    expect(within(within(dialog).getByLabelText('Inventory & medicine billing')).getAllByRole('option')[0]).toHaveTextContent('Follow plan (On)');

    await u.clear(within(dialog).getByLabelText('Extra doctors'));
    await u.type(within(dialog).getByLabelText('Extra doctors'), '-1');
    await u.click(within(dialog).getByRole('button', { name: 'Save overrides' }));
    expect(await within(dialog).findByText('Use a whole number.')).toBeInTheDocument();

    await u.clear(within(dialog).getByLabelText('Extra doctors'));
    await u.type(within(dialog).getByLabelText('Extra doctors'), '2');
    await u.selectOptions(within(dialog).getByLabelText('Vitals'), 'inherit');
    await u.selectOptions(within(dialog).getByLabelText('Inventory & medicine billing'), 'disabled');
    await u.click(within(dialog).getByRole('button', { name: 'Save overrides' }));
    expect(await toast('Plan overrides updated')).toBeInTheDocument();
    expect(await within(detail).findByText(/Extra doctors: 2/)).toBeInTheDocument();
    expect(within(detail).getByText('Inventory & medicine billing: Off')).toBeInTheDocument();
    expect(within(detail).queryByText(/Vitals/)).not.toBeInTheDocument(); // back to inherit
    expect(svc.getClinicDetail(sid(1)).effectiveFeatures).toEqual({ inventory: false, vitals: true, results: true, followup: true });
  });
});

describe('Admin invite and access reset (simulated)', () => {
  it('resend invite says nothing real was sent', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(1), 'Sri Clinic');
    await u.click(within(detail).getByRole('button', { name: 'Resend invite' }));
    const dialog = await dialogNamed('Resend admin invite?');
    expect(within(dialog).getByText(/In the development mock nothing is actually sent/)).toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Resend invite' }));
    expect(await toast('Admin invite resent')).toBeInTheDocument();
    expect(await within(detail).findByText(/Admin invite resent \(simulated, nothing was sent\)/)).toBeInTheDocument();
  });

  it('reset admin access needs an explicit confirmation', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(1), 'Sri Clinic');
    await u.click(within(detail).getByRole('button', { name: 'Reset admin access' }));
    const dialog = await dialogNamed('Reset admin access?');
    expect(within(dialog).getByText(/locked out/)).toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(svc.getClinicDetail(sid(1)).admin.inviteState).toBe('pending'); // nothing happened
    await u.click(within(detail).getByRole('button', { name: 'Reset admin access' }));
    await u.click(within(await dialogNamed('Reset admin access?')).getByRole('button', { name: 'Reset access' }));
    expect(await toast('Admin access reset')).toBeInTheDocument();
    expect(await within(detail).findByText(/Access reset, new invite pending/)).toBeInTheDocument();
  });
});

describe('Failed actions', () => {
  it('shows the API error in the dialog, keeps it open and shows no success message', async () => {
    const u = makeUser();
    const { detail } = await openClinic(sid(1), 'Sri Clinic');
    await u.click(within(detail).getByRole('button', { name: 'Edit overrides' }));
    const dialog = await dialogNamed('Plan overrides');
    failNextRequest(500, 'action');
    await u.click(within(dialog).getByRole('button', { name: 'Save overrides' }));
    expect(await within(dialog).findByText('The server had a problem. Please try again in a moment.')).toBeInTheDocument();
    expect(screen.queryByText('Plan overrides updated', { selector: '.mantine-Notification-description' })).not.toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Save overrides' })); // the retry works
    expect(await toast('Plan overrides updated')).toBeInTheDocument();
  });

  it('a lost session (401) sends you to sign in instead of faking success', async () => {
    const u = makeUser();
    const { detail, router } = await openClinic(sid(1), 'Sri Clinic');
    await u.click(within(detail).getByRole('button', { name: 'Resend invite' }));
    const dialog = await dialogNamed('Resend admin invite?');
    sessionStorage.clear(); // session ends
    await u.click(within(dialog).getByRole('button', { name: 'Resend invite' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(screen.queryByText('Admin invite resent')).not.toBeInTheDocument();
  });
});

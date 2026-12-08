import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import * as svc from '@/mocks/service';
import { renderApp } from '@/test/utils';
import { API, countRequests, setDate, user as makeUser } from '@/test/helpers';

type U = ReturnType<typeof makeUser>;
const field = (label: string) => screen.findByLabelText(label);
const continueBtn = () => screen.getByRole('button', { name: 'Continue' });

async function fillClinic(u: U, over: Partial<Record<'name' | 'phone' | 'city' | 'address', string>> = {}) {
  await u.type(await field('Clinic name'), over.name ?? 'Green Valley Clinic');
  await u.type(screen.getByLabelText('Phone number'), over.phone ?? '0424 2345678');
  await u.type(screen.getByLabelText('City'), over.city ?? 'Erode');
  await u.type(screen.getByLabelText('Address'), over.address ?? '12 Main Road');
  await u.click(screen.getByRole('radio', { name: 'No — No In-house Pharmacy' }));
  await u.click(continueBtn());
}
async function fillSubscription(u: U, plan = 'Pro', months = '6 Months', start = '2026-08-31') {
  await u.selectOptions(await field('Select plan'), plan);
  await u.click(screen.getByRole('button', { name: months }));
  setDate(screen.getByLabelText('Start date'), start);
  await u.click(continueBtn());
}
async function fillAdmin(u: U, email = 'new.admin@example.com') {
  await u.type(await field('Admin name'), 'Meena Admin');
  await u.type(screen.getByLabelText('Mobile number'), '9876543210');
  await u.type(screen.getByLabelText('Email address'), email);
  await u.click(screen.getByRole('radio', { name: /Doctor \+ Admin/ }));
}

describe('Onboard clinic', () => {
  it('completes all three steps, adds the clinic, opens its details and writes an audit entry', async () => {
    const u = makeUser();
    const { router } = renderApp('/clinics/new', { signedIn: true });
    expect(await screen.findByRole('heading', { name: 'Onboard clinic' })).toBeInTheDocument();
    await fillClinic(u);

    // Step 2: price and expiry preview use calendar months with month-end handling
    await u.selectOptions(await field('Select plan'), 'Pro');
    expect(within(screen.getByRole('group', { name: 'Subscription duration' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['3 Months', '6 Months', '12 Months']);
    await u.click(screen.getByRole('button', { name: '6 Months' }));
    setDate(screen.getByLabelText('Start date'), '2026-08-31');
    const preview = screen.getByLabelText('Price and expiry preview');
    expect(within(preview).getByText('₹16,000')).toBeInTheDocument();
    expect(within(preview).getByText('28 Feb 2027')).toBeInTheDocument();
    await u.click(continueBtn());

    await fillAdmin(u);
    expect(screen.getByLabelText('Summary')).toHaveTextContent('Pro · 6 months');
    expect(screen.getByText(/the invite is only simulated and no email or message is sent/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Create Clinic & Invite Admin' }));

    expect(await screen.findByRole('heading', { name: 'Clinic created' })).toBeInTheDocument();
    expect(screen.getByText(/no email or message was actually sent/)).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('Green Valley Clinic')).toBeInTheDocument();
    expect(screen.getByText('CLN-000014')).toBeInTheDocument();
    expect(screen.getByText('12 Main Road, Erode')).toBeInTheDocument();
    expect(screen.getByText('Pro')).toBeInTheDocument();
    expect(screen.getByText('6 months')).toBeInTheDocument();
    expect(screen.getByText('28 Feb 2027')).toBeInTheDocument();
    expect(screen.getByText(/No in-house pharmacy · Inventory: Disabled/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Copy Clinic ID' }));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('CLN-000014');

    await u.click(screen.getByRole('button', { name: 'View clinic' }));
    const dialog = await screen.findByRole('dialog', { name: 'Green Valley Clinic' });
    expect(router.state.location.pathname).toMatch(/^\/clinics\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/); // internal UUID, not the Clinic ID
    expect(within(dialog).getByText('CLN-000014')).toBeInTheDocument();
    expect(await within(dialog).findByText(/Invite pending/)).toBeInTheDocument();
    expect(within(dialog).getByText('Pro · 6 months')).toBeInTheDocument();
    expect(within(dialog).getByText(/28 Feb 2027/)).toBeInTheDocument();
    expect(await within(dialog).findByText(/Clinic onboarded and admin invite created/)).toBeInTheDocument();

    await u.click(within(dialog).getByRole('button', { name: /^Close/ }));
    expect(await screen.findByText('Showing 14 of 14 clinics · soonest expiry first')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Green Valley Clinic' })).toBeInTheDocument();
    expect(svc.queryAudit({ clinicId: null, platformOnly: false, page: 1, pageSize: 10 }).total).toBe(1);
  });

  it('shows that the Clinic ID is generated automatically and offers no input for it', async () => {
    renderApp('/clinics/new', { signedIn: true });
    expect(await screen.findByText('Clinic ID will be generated automatically on creation.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Clinic ID/ })).not.toBeInTheDocument();
  });

  it('validates the current step before continuing and keeps typed values when moving back and forth', async () => {
    const u = makeUser();
    renderApp('/clinics/new', { signedIn: true });
    await u.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Enter the clinic name.')).toBeInTheDocument();
    expect(screen.getByText('Enter the clinic phone number.')).toBeInTheDocument();
    expect(screen.getByText('Enter the city.')).toBeInTheDocument();
    expect(screen.getByText('Enter the address.')).toBeInTheDocument();
    expect(screen.getByText('Choose Yes or No.')).toBeInTheDocument();
    for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked();
    expect(screen.getByLabelText('Clinic name')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Clinic name')).toHaveFocus();

    await fillClinic(u, { phone: 'abc' });
    expect(await screen.findByText(/Enter a valid phone number/)).toBeInTheDocument();
    await u.clear(screen.getByLabelText('Phone number'));
    await u.type(screen.getByLabelText('Phone number'), '04242345678');
    await u.click(continueBtn());

    await field('Select plan');
    await u.click(continueBtn()); // nothing chosen on step 2
    expect(await screen.findByText('Select a plan.')).toBeInTheDocument();
    await fillSubscription(u, 'Basic', '3 Months', '2026-12-05');

    await u.click(await screen.findByRole('button', { name: 'Create Clinic & Invite Admin' }));
    expect(await screen.findByText('Enter the admin name.')).toBeInTheDocument();
    expect(screen.getByText('Enter the admin mobile number.')).toBeInTheDocument();
    expect(screen.getByText('Choose the admin type.')).toBeInTheDocument();
    await u.type(screen.getByLabelText('Mobile number'), '12345');
    await u.type(screen.getByLabelText('Email address'), 'nope');
    await u.click(screen.getByRole('button', { name: 'Create Clinic & Invite Admin' }));
    expect(await screen.findByText('Enter a 10-digit Indian mobile number.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Back' }));
    await u.click(await screen.findByRole('button', { name: 'Back' }));
    expect(await field('Clinic name')).toHaveValue('Green Valley Clinic');
    expect(screen.getByLabelText('Phone number')).toHaveValue('04242345678');
  });

  it('only offers the durations of the selected plan, and clears the duration when the plan changes', async () => {
    const annual = { ...svc.listPlans()[0]!, id: 'annual', name: 'Annual only', durations: [{ months: 12 as const, pricePaise: 500000 }] };
    server.use(http.get(`${API}/plans`, () => HttpResponse.json({ items: [...svc.listPlans(), annual] })));
    const u = makeUser();
    renderApp('/clinics/new', { signedIn: true });
    await fillClinic(u);
    await u.selectOptions(await field('Select plan'), 'Pro');
    await u.click(screen.getByRole('button', { name: '3 Months' }));
    expect(screen.getByLabelText('Price and expiry preview')).toHaveTextContent('₹9,000');
    await u.selectOptions(screen.getByLabelText('Select plan'), 'Annual only');
    expect(within(screen.getByRole('group', { name: 'Subscription duration' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['12 Months']);
    expect(screen.getByLabelText('Price and expiry preview')).toHaveTextContent('—'); // 3 months is not offered: cleared
    await u.click(continueBtn());
    expect(await screen.findByText('Choose how long the subscription runs.')).toBeInTheDocument();
  });

  it('does not offer retired plans, and explains how to continue when no plan is active', async () => {
    const u = makeUser();
    renderApp('/clinics/new', { signedIn: true });
    await fillClinic(u);
    const options = within(await field('Select plan')).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Select a plan', 'Basic', 'Pro']); // "Starter (2025)" is retired
  });

  it('shows a link to create a plan when there is no active plan', async () => {
    server.use(http.get(`${API}/plans`, () => HttpResponse.json({ items: svc.listPlans().map((p) => ({ ...p, active: false })) })));
    const u = makeUser();
    renderApp('/clinics/new', { signedIn: true });
    await fillClinic(u);
    expect(await screen.findByText(/No active plan is available/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create a plan' })).toHaveAttribute('href', '/plans/new');
    expect(continueBtn()).toBeDisabled();
  });

  it('sends one request on a double click and keeps the form while the request is running', async () => {
    const u = makeUser();
    const counter = countRequests('POST', '/clinics');
    renderApp('/clinics/new', { signedIn: true });
    await fillClinic(u);
    await fillSubscription(u);
    await fillAdmin(u);
    await u.dblClick(screen.getByRole('button', { name: 'Create Clinic & Invite Admin' }));
    await screen.findByRole('heading', { name: 'Clinic created' });
    expect(counter.count()).toBe(1);
    expect(svc.allClinicSummaries()).toHaveLength(14);
    counter.stop();
  });

  it('shows API field errors on the right step and a server failure message, without adding a clinic', async () => {
    const u = makeUser();
    renderApp('/clinics/new', { signedIn: true });
    server.use(http.post(`${API}/clinics`, () => HttpResponse.json({ code: 'CONFLICT', message: 'Please check.', fieldErrors: { name: 'This name was rejected.' } }, { status: 409 }), { once: true }));
    await fillClinic(u);
    await fillSubscription(u);
    await fillAdmin(u);
    await u.click(screen.getByRole('button', { name: 'Create Clinic & Invite Admin' }));
    expect(await screen.findByText('This name was rejected.')).toBeInTheDocument();
    expect(screen.getByLabelText('Clinic name')).toHaveAttribute('aria-invalid', 'true'); // sent back to step 1
    expect(screen.queryByRole('heading', { name: 'Clinic created' })).not.toBeInTheDocument();

    await u.clear(screen.getByLabelText('Clinic name'));
    await u.type(screen.getByLabelText('Clinic name'), 'Another Clinic');
    await u.click(continueBtn());
    await u.click(await screen.findByRole('button', { name: 'Continue' }));
    server.use(http.post(`${API}/clinics`, () => HttpResponse.json({ code: 'X' }, { status: 500 })));
    await u.click(await screen.findByRole('button', { name: 'Create Clinic & Invite Admin' }));
    expect(await screen.findByText('The server had a problem. Please try again in a moment.')).toBeInTheDocument();
    expect(svc.allClinicSummaries()).toHaveLength(13);
  });

  it('rejects a duplicate admin email from the server on the admin step', async () => {
    const u = makeUser();
    renderApp('/clinics/new', { signedIn: true });
    await fillClinic(u);
    await fillSubscription(u);
    await fillAdmin(u, 'admin1@example.com');
    await u.click(screen.getByRole('button', { name: 'Create Clinic & Invite Admin' }));
    expect(await screen.findByText('This email is already used by another clinic admin.')).toBeInTheDocument();
  });

  it('warns before leaving with unsaved changes, and lets you stay or leave', async () => {
    const u = makeUser();
    const { router } = renderApp('/clinics/new', { signedIn: true });
    await u.type(await field('Clinic name'), 'Half done');
    await u.click(screen.getByRole('link', { name: '← Back' }));
    let dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
    await u.click(within(dialog).getByRole('button', { name: 'Stay on this page' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe('/clinics/new');
    expect(screen.getByLabelText('Clinic name')).toHaveValue('Half done');

    await u.click(screen.getByRole('link', { name: '← Back' }));
    dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
    await u.click(within(dialog).getByRole('button', { name: 'Leave without saving' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/clinics'));
  });

  it('does not warn when nothing was typed', async () => {
    const u = makeUser();
    const { router } = renderApp('/clinics/new', { signedIn: true });
    await u.click(await screen.findByRole('link', { name: '← Back' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/clinics'));
  });
});

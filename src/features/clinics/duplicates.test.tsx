import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import * as svc from '@/mocks/service';
import { seedClinicId as sid } from '@/mocks/db';
import { renderApp } from '@/test/utils';
import { API, countRequests, user as makeUser } from '@/test/helpers';
import { formatDate } from '@/shared/lib/date';

type U = ReturnType<typeof makeUser>;
const open = async () => {
  const u = makeUser();
  const utils = renderApp('/clinics/new', { signedIn: true });
  await screen.findByLabelText('Clinic name');
  return { u, ...utils };
};
const type = (u: U, label: string, text: string) => u.type(screen.getByLabelText(label), text);
const next = (u: U) => u.click(screen.getByRole('button', { name: 'Continue' }));
const pharmacy = (u: U, answer: 'Yes' | 'No') => u.click(screen.getByRole('radio', { name: new RegExp(`^${answer} —`) }));
async function fill(u: U, v: { name: string; phone: string; city: string; address: string }) {
  await type(u, 'Clinic name', v.name);
  await type(u, 'Phone number', v.phone);
  await type(u, 'City', v.city);
  await type(u, 'Address', v.address);
}
async function fillAdmin(u: U) {
  await u.type(await screen.findByLabelText('Admin name'), 'Meena Admin');
  await type(u, 'Mobile number', '9876543210');
  await type(u, 'Email address', 'meena@example.com');
  await u.click(screen.getByRole('radio', { name: /Doctor \+ Admin/ }));
}
const confirmDifferent = async (u: U) => {
  const button = screen.getByRole('button', { name: 'This is a Different Clinic' });
  await waitFor(() => expect(button).toBeEnabled(), { timeout: 4000 });
  await u.click(button);
};
const fresh = { name: 'Green Valley Clinic', phone: '0424 2345678', city: 'Erode', address: '12 Main Road' };
const slow = { timeout: 4000 };

describe('Onboarding: existing clinic search and duplicate warnings', () => {
  it('suggests matches for a partial, differently cased name without filling the form', async () => {
    const { u } = await open();
    await type(u, 'Clinic name', 'KUM');
    const list = await screen.findByRole('group', { name: 'Existing clinics with a similar name' }, slow);
    expect(list).toHaveTextContent('Kumar Clinic');
    expect(list).toHaveTextContent('CLN-000002 · Salem · 0424 2000001');
    expect(within(list).getByText('Grace')).toBeInTheDocument();
    expect(screen.getByLabelText('City')).toHaveValue('');
  });

  it('opens the quick view when the autocomplete result itself is clicked', async () => {
    const { u, router } = await open();
    await type(u, 'Clinic name', 'Kum');
    const list = await screen.findByRole('group', { name: 'Existing clinics with a similar name' }, slow);
    await u.click(within(list).getByText('Kumar Clinic'));
    expect(await screen.findByRole('dialog', { name: 'Existing Clinic Details' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/clinics/new');
    expect(screen.getByLabelText('Clinic name')).toHaveValue('Kum');
  });

  it('opens a read-only quick view over the form and keeps everything after closing', async () => {
    const { u, router } = await open();
    const posts = countRequests('POST', '/clinics');
    const before = svc.getClinicDetail(sid(2));
    await type(u, 'Phone number', '0424 2000001');
    await type(u, 'City', 'Erode');
    await type(u, 'Address', '12 Main Road');
    await pharmacy(u, 'Yes');
    await type(u, 'Clinic name', 'Kum');
    const list = await screen.findByRole('group', { name: 'Existing clinics with a similar name' }, slow);

    await u.click(within(list).getByRole('button', { name: 'View Existing Clinic CLN-000002' }));
    const view = await screen.findByRole('dialog', { name: 'Existing Clinic Details' });
    await within(view).findByText('Kumar Clinic');
    for (const text of ['CLN-000002', '0424 2000001', 'Salem', 'Sample address, Salem', 'Grace', 'Basic', 'Sample Admin 2', 'No', formatDate(before.expiry)]) {
      expect(within(view).getByText(text)).toBeInTheDocument();
    }
    expect(within(view).queryByRole('textbox')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/clinics/new');

    await u.click(within(view).getByRole('button', { name: 'Close & Continue Onboarding' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Clinic name')).toHaveFocus());
    expect(screen.getByLabelText('Clinic name')).toHaveValue('Kum');
    expect(screen.getByLabelText('Phone number')).toHaveValue('0424 2000001');
    expect(screen.getByLabelText('City')).toHaveValue('Erode');
    expect(screen.getByLabelText('Address')).toHaveValue('12 Main Road');
    expect(screen.getByRole('radio', { name: /^Yes —/ })).toBeChecked();
    expect(screen.getByRole('group', { name: 'Existing clinics with a similar name' })).toBeInTheDocument();

    // From the warning box too, closing with the X.
    const box = screen.getByRole('group', { name: 'Phone number already registered' });
    await u.click(within(box).getByRole('button', { name: 'View Existing Clinic CLN-000002' }));
    await u.click(within(await screen.findByRole('dialog', { name: 'Existing Clinic Details' })).getByRole('button', { name: 'Close Existing Clinic Details' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('group', { name: 'Phone number already registered' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/clinics/new');

    expect(posts.count()).toBe(0);
    expect(svc.getClinicDetail(sid(2))).toEqual(before);
    posts.stop();

    // A real attempt to leave still asks.
    await u.click(screen.getByRole('link', { name: '← Back' }));
    expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
  });

  it('warns about a shared phone number and continues only after "This is a Different Clinic"', async () => {
    const { u } = await open();
    await type(u, 'Clinic name', fresh.name);
    await type(u, 'Phone number', '+91 424 2000001');
    const box = await screen.findByRole('group', { name: 'Phone number already registered' }, slow);
    expect(box).toHaveTextContent('Kumar Clinic');
    expect(box).toHaveTextContent('Sample address, Salem');
    expect(box).toHaveTextContent('This subscription has expired.');
    expect(within(box).getByRole('button', { name: 'This is a Different Clinic' })).toBeDisabled();

    await type(u, 'City', fresh.city);
    await type(u, 'Address', fresh.address);
    await pharmacy(u, 'No');
    await next(u);
    expect(await screen.findByText(/Compare the existing clinic shown above/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Select plan')).not.toBeInTheDocument();

    await confirmDifferent(u);
    await next(u);
    expect(await screen.findByLabelText('Select plan')).toBeInTheDocument();
  });

  it('shows "Clinic Already Registered" for a confirmed duplicate and blocks Continue', async () => {
    const { u, router } = await open();
    await fill(u, { name: 'kumar clinic', phone: '04242000001', city: 'Salem', address: 'sample address salem' });
    const alert = (await screen.findByText('Clinic Already Registered', {}, slow)).closest<HTMLElement>('.dup')!;
    expect(alert).toHaveTextContent('CLN-000002');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();

    await u.click(within(alert).getByRole('button', { name: 'Open Existing Clinic' }));
    const view = await screen.findByRole('dialog', { name: 'Existing Clinic Details' });
    expect(await within(view).findByText('CLN-000002')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/clinics/new');
    await u.click(within(view).getByRole('button', { name: 'Close & Continue Onboarding' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Clinic name')).toHaveValue('kumar clinic');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled(); // still blocked
    expect(svc.allClinicSummaries()).toHaveLength(13);
  });

  it('warns when the pharmacy clinic picks a plan without inventory, and needs an acknowledgement', async () => {
    const { u } = await open();
    await fill(u, fresh);
    await pharmacy(u, 'Yes');
    await next(u);
    await u.selectOptions(await screen.findByLabelText('Select plan'), 'Basic');
    await u.click(screen.getByRole('button', { name: '3 Months' }));
    expect(screen.getByRole('group', { name: 'Plan has no inventory management' })).toHaveTextContent('Basic does not include Inventory & Medicine Billing');
    await next(u);
    expect(await screen.findByText(/Confirm that you want to continue without inventory/)).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Choose another plan' }));
    expect(screen.getByLabelText('Select plan')).toHaveValue('');
    await u.selectOptions(screen.getByLabelText('Select plan'), 'Basic');
    await u.click(screen.getByRole('button', { name: '3 Months' }));
    await u.click(screen.getByRole('checkbox', { name: 'Continue without inventory management' }));
    await next(u);
    await u.type(await screen.findByLabelText('Admin name'), 'Meena Admin');
    await type(u, 'Mobile number', '9876543210');
    await type(u, 'Email address', 'meena@example.com');
    await u.click(screen.getByRole('radio', { name: /Doctor \+ Admin/ }));
    await u.click(screen.getByRole('button', { name: 'Create Clinic & Invite Admin' }));
    expect(await screen.findByText(/In-house pharmacy · Inventory: Disabled \(not included in the plan\)/)).toBeInTheDocument();
  });

  it('shows no compatibility warning for a plan with inventory, and flags admin account conflicts', async () => {
    const { u } = await open();
    await fill(u, fresh);
    await pharmacy(u, 'Yes');
    await next(u);
    await u.selectOptions(await screen.findByLabelText('Select plan'), 'Pro');
    await u.click(screen.getByRole('button', { name: '6 Months' }));
    expect(screen.queryByRole('group', { name: 'Plan has no inventory management' })).not.toBeInTheDocument();
    await next(u);
    await u.type(await screen.findByLabelText('Mobile number'), '9000000002');
    await type(u, 'Email address', 'admin1@example.com');
    const byMobile = await screen.findByRole('group', { name: 'Account already uses this mobile number' }, slow);
    expect(byMobile).toHaveTextContent('Kumar Clinic (CLN-000002) · role: Doctor + Admin');
    expect(await screen.findByRole('group', { name: 'Account already uses this email address' }, slow)).toHaveTextContent('Sri Clinic (CLN-000001)');
  });

  it('does not move on when details are edited while they are being checked', async () => {
    server.use(
      http.post(`${API}/clinics/duplicate-check`, async () => {
        await delay(600);
        return HttpResponse.json({ matches: [] });
      }),
    );
    const { u } = await open();
    await fill(u, fresh);
    await pharmacy(u, 'No');
    await next(u);
    await type(u, 'Phone number', '9');
    expect(await screen.findByText(/changed while they were being checked/, {}, slow)).toBeInTheDocument();
    expect(screen.queryByLabelText('Select plan')).not.toBeInTheDocument();
  });

  it('cannot confirm "different clinic" on results for details that were just edited', async () => {
    const { u } = await open();
    await fill(u, { ...fresh, phone: '0424 2000001' });
    const button = await screen.findByRole('button', { name: 'This is a Different Clinic' }, slow);
    await waitFor(() => expect(button).toBeEnabled(), slow);
    await type(u, 'Address', ' East');
    expect(button).toBeDisabled();
    await waitFor(() => expect(button).toBeEnabled(), slow);
  });

  it('shows the inventory checkbox when the plan lost inventory after it was loaded', async () => {
    const { u } = await open();
    await fill(u, fresh);
    await pharmacy(u, 'Yes');
    await next(u);
    await u.selectOptions(await screen.findByLabelText('Select plan'), 'Pro');
    await u.click(screen.getByRole('button', { name: '6 Months' }));
    await next(u);
    await fillAdmin(u);
    const pro = svc.getPlan('pro');
    svc.updatePlan('pro', { ...pro, features: { ...pro.features, inventory: false } }); // changed elsewhere
    await u.click(screen.getByRole('button', { name: 'Create Clinic & Invite Admin' }));
    const box = await screen.findByRole('checkbox', { name: 'Continue without inventory management' }, slow);
    await u.click(box);
    await next(u);
    await u.click(await screen.findByRole('button', { name: 'Create Clinic & Invite Admin' }));
    expect(await screen.findByRole('heading', { name: 'Clinic created' })).toBeInTheDocument();
  });

  it('does not re-check the new clinic against itself while finishing creation', async () => {
    const { u } = await open();
    await fill(u, fresh);
    await pharmacy(u, 'No');
    await next(u);
    await u.selectOptions(await screen.findByLabelText('Select plan'), 'Pro');
    await u.click(screen.getByRole('button', { name: '6 Months' }));
    await next(u);
    await fillAdmin(u);
    await new Promise((resolve) => setTimeout(resolve, 500)); // let the debounced checks finish
    const admin = countRequests('POST', '/admin-identity-check');
    const clinics = countRequests('POST', '/duplicate-check');
    await u.click(screen.getByRole('button', { name: 'Create Clinic & Invite Admin' }));
    await screen.findByRole('heading', { name: 'Clinic created' });
    expect(admin.count() + clinics.count()).toBe(0);
    admin.stop();
    clinics.stop();
  });

  it('shows pharmacy and inventory status in clinic details', async () => {
    renderApp(`/clinics/${sid(3)}`, { signedIn: true }); // pharmacy, plan without inventory
    expect(await screen.findByText('Disabled (not included in the plan)')).toBeInTheDocument();
  });
});

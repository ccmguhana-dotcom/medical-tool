import { screen, waitFor, within } from '@testing-library/react';
import * as svc from '@/mocks/service';
import { seedClinicId as sid } from '@/mocks/db';
import { renderApp } from '@/test/utils';
import { user as makeUser } from '@/test/helpers';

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
const fresh = { name: 'Green Valley Clinic', phone: '0424 2345678', city: 'Erode', address: '12 Main Road' };
const slow = { timeout: 4000 };

describe('Onboarding: existing clinic search and duplicate warnings', () => {
  it('suggests matches for a partial, differently cased name without filling the form', async () => {
    const { u, router } = await open();
    await type(u, 'Clinic name', 'KUM');
    const list = await screen.findByRole('group', { name: 'Existing clinics with a similar name' }, slow);
    expect(list).toHaveTextContent('Kumar Clinic');
    expect(list).toHaveTextContent('CLN-000002 · Salem · 0424 2000001');
    expect(within(list).getByText('Grace')).toBeInTheDocument();
    expect(screen.getByLabelText('City')).toHaveValue('');

    await u.click(within(list).getByRole('button', { name: 'View Existing Clinic CLN-000002' }));
    await u.click(await screen.findByRole('button', { name: /^Leave/ })); // existing unsaved-changes guard
    await waitFor(() => expect(router.state.location.pathname).toBe(`/clinics/${sid(2)}`));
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

    await u.click(screen.getByRole('button', { name: 'This is a Different Clinic' }));
    await next(u);
    expect(await screen.findByLabelText('Select plan')).toBeInTheDocument();
  });

  it('shows "Clinic Already Registered" for a confirmed duplicate and blocks Continue', async () => {
    const { u } = await open();
    await fill(u, { name: 'kumar clinic', phone: '04242000001', city: 'Salem', address: 'sample address salem' });
    const alert = (await screen.findByText('Clinic Already Registered', {}, slow)).closest<HTMLElement>('.dup')!;
    expect(alert).toHaveTextContent('CLN-000002');
    expect(within(alert).getByRole('button', { name: 'Open Existing Clinic' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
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

  it('shows pharmacy and inventory status in clinic details', async () => {
    renderApp(`/clinics/${sid(3)}`, { signedIn: true }); // pharmacy, plan without inventory
    expect(await screen.findByText('Disabled (not included in the plan)')).toBeInTheDocument();
  });
});

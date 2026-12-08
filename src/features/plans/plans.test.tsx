import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { MockHttpError } from '@/mocks/errors';
import { server } from '@/mocks/server';
import * as svc from '@/mocks/service';
import { renderApp } from '@/test/utils';
import { API, countRequests, user as makeUser } from '@/test/helpers';
import { seedClinicId as sid } from '@/mocks/db';

type U = ReturnType<typeof makeUser>;
const toast = (text: string) => screen.findByText(text, { selector: '.mantine-Notification-description' });

async function fillNewPlan(u: U, name = 'Gold') {
  await u.type(await screen.findByLabelText('Plan name'), name);
  await u.type(screen.getByLabelText('Description'), 'Top tier');
  await u.type(screen.getByLabelText('Price for 3 months (₹)'), '0'); // zero is a real price
  await u.type(screen.getByLabelText('Price for 6 months (₹)'), '7,500');
  await u.type(screen.getByLabelText('Price for 12 months (₹)'), '13999.50');
  await u.click(screen.getByRole('checkbox', { name: 'Vitals' }));
  await u.type(screen.getByLabelText('Max doctors'), '0');
  await u.type(screen.getByLabelText('Max other users (nurses, admin-only)'), '4');
  await u.type(screen.getByLabelText('Included WhatsApp messages'), '750');
  await u.type(screen.getByLabelText('File storage for lab reports (GB)'), '10');
  await u.type(screen.getByLabelText('Default grace period (days)'), '5');
}

describe('Plans list', () => {
  it('lists every plan including retired ones, with prices, limits and status', async () => {
    renderApp('/plans', { signedIn: true });
    const basic = (await screen.findByRole('link', { name: /Basic/ }));
    expect(basic).toHaveAttribute('href', '/plans/basic/edit');
    expect(within(basic).getByText(/3 m: ₹4,500 · 6 m: ₹8,000 · 12 m: ₹14,000/)).toBeInTheDocument();
    expect(within(basic).getByText('1 doctors · 2 others · 300 messages')).toBeInTheDocument();
    expect(within(basic).getByText('Active')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Starter/ })).getByText('Retired')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /New plan/ })).toHaveAttribute('href', '/plans/new');
  });

  it('shows an error state that can be retried', async () => {
    server.use(http.get(`${API}/plans`, () => HttpResponse.json({ code: 'X' }, { status: 500 })));
    renderApp('/plans', { signedIn: true });
    expect(await screen.findByText('Could not load plans')).toBeInTheDocument();
  });
});

describe('Create plan', () => {
  it('validates required fields, distinguishing 0 from empty', async () => {
    const u = makeUser();
    renderApp('/plans/new', { signedIn: true });
    await u.click(await screen.findByRole('button', { name: 'Save plan' }));
    expect(await screen.findByText('Enter a plan name.')).toBeInTheDocument();
    expect(screen.getAllByText('Enter a price (0 is allowed).')).toHaveLength(3);
    expect(screen.getByText('Enter the maximum doctors (0 is allowed).')).toBeInTheDocument();
    expect(screen.getByLabelText('Plan name')).toHaveFocus();

    // untick every duration
    for (const m of [3, 6, 12]) await u.click(screen.getByRole('checkbox', { name: `${m} months` }));
    expect(screen.getByLabelText('Price for 3 months (₹)')).toBeDisabled();
    await u.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findByText('Offer at least one duration.')).toBeInTheDocument();
    expect(screen.queryByText('Enter a price (0 is allowed).')).not.toBeInTheDocument();
  });

  it('rejects bad prices and limits', async () => {
    const u = makeUser();
    renderApp('/plans/new', { signedIn: true });
    await u.type(await screen.findByLabelText('Price for 3 months (₹)'), '-1');
    await u.type(screen.getByLabelText('Price for 6 months (₹)'), '10.999');
    await u.type(screen.getByLabelText('Max doctors'), '1.5');
    await u.type(screen.getByLabelText('Default grace period (days)'), '9999');
    await u.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findAllByText(/Use a price like 12000 or 499.50/)).toHaveLength(2);
    expect(screen.getByText('Use a whole number, 0 or more.')).toBeInTheDocument();
    expect(screen.getByText('Cannot be more than 365.')).toBeInTheDocument();
  });

  it('keeps data export always on and GST unavailable', async () => {
    renderApp('/plans/new', { signedIn: true });
    const exportBox = await screen.findByRole('checkbox', { name: 'Data export: always on' });
    expect(exportBox).toBeChecked();
    expect(exportBox).toBeDisabled();
    const gst = screen.getByRole('checkbox', { name: /GST billing: not available/ });
    expect(gst).not.toBeChecked();
    expect(gst).toBeDisabled();
  });

  it('creates a plan that then appears in the list and in the onboarding selector, with an audit entry', async () => {
    const u = makeUser();
    const { router } = renderApp('/plans/new', { signedIn: true });
    await fillNewPlan(u);
    await u.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await toast('Plan created: Gold')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/plans'));
    const row = await screen.findByRole('link', { name: /Gold/ });
    expect(within(row).getByText(/3 m: ₹0 · 6 m: ₹7,500 · 12 m: ₹13,999.50/)).toBeInTheDocument();

    const gold = svc.listPlans().find((p) => p.name === 'Gold')!;
    expect(gold.durations).toEqual([{ months: 3, pricePaise: 0 }, { months: 6, pricePaise: 750000 }, { months: 12, pricePaise: 1399950 }]);
    expect(gold.maxDoctors).toBe(0);

    await router.navigate('/clinics/new');
    await u.type(await screen.findByLabelText('Clinic name'), 'Plan Test Clinic');
    await u.type(screen.getByLabelText('Phone number'), '0424 2345678');
    await u.type(screen.getByLabelText('City'), 'Salem');
    await u.type(screen.getByLabelText('Address'), '1 Test Street');
    await u.click(screen.getByRole('radio', { name: 'No — No In-house Pharmacy' }));
    await u.click(screen.getByRole('button', { name: 'Continue' }));
    expect(within(await screen.findByLabelText('Select plan')).getAllByRole('option').map((o) => o.textContent)).toContain('Gold');

    expect(svc.queryAudit({ clinicId: null, platformOnly: true, page: 1, pageSize: 10 }).items[0]?.action).toBe('Plan created: Gold');
  });

  it('shows a server conflict (duplicate name) next to the field and does not leave', async () => {
    const u = makeUser();
    const { router } = renderApp('/plans/new', { signedIn: true });
    await fillNewPlan(u, 'Basic');
    await u.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findByText('A plan with this name already exists.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/plans/new');
  });

  it('saves once on a double click and surfaces a failure without leaving the form', async () => {
    const u = makeUser();
    const counter = countRequests('POST', '/plans');
    const { router } = renderApp('/plans/new', { signedIn: true });
    await fillNewPlan(u);
    server.use(http.post(`${API}/plans`, async () => { await new Promise((r) => setTimeout(r, 80)); return HttpResponse.json({ code: 'X' }, { status: 500 }); }));
    await u.dblClick(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findByText('The server had a problem. Please try again in a moment.')).toBeInTheDocument();
    expect(counter.count()).toBe(1);
    expect(router.state.location.pathname).toBe('/plans/new');
    expect(svc.listPlans().some((p) => p.name === 'Gold')).toBe(false);
    counter.stop();
  });

  it('warns before abandoning unsaved changes', async () => {
    const u = makeUser();
    const { router } = renderApp('/plans/new', { signedIn: true });
    await u.type(await screen.findByLabelText('Plan name'), 'Draft');
    await u.click(screen.getByRole('link', { name: 'Cancel' }));
    const dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
    await u.click(within(dialog).getByRole('button', { name: 'Stay on this page' }));
    expect(router.state.location.pathname).toBe('/plans/new');
    await u.click(screen.getByRole('link', { name: 'Cancel' }));
    await u.click(within(await screen.findByRole('dialog', { name: 'Leave without saving?' })).getByRole('button', { name: 'Leave without saving' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/plans'));
    expect(svc.listPlans().some((p) => p.name === 'Draft')).toBe(false);
  });
});

describe('Edit and retire plans', () => {
  it('loads the saved values, and a saved edit shows everywhere', async () => {
    const u = makeUser();
    const { router } = renderApp('/plans/basic/edit', { signedIn: true });
    expect(await screen.findByRole('heading', { name: 'Edit plan: Basic' })).toBeInTheDocument();
    expect(screen.getByLabelText('Price for 3 months (₹)')).toHaveValue('4500');
    expect(screen.getByLabelText('Included WhatsApp messages')).toHaveValue('300');

    await u.clear(screen.getByLabelText('Plan name'));
    await u.type(screen.getByLabelText('Plan name'), 'Basic Plus');
    await u.clear(screen.getByLabelText('Price for 3 months (₹)'));
    await u.type(screen.getByLabelText('Price for 3 months (₹)'), '5000');
    await u.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await toast('Plan saved: Basic Plus')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/plans'));
    expect(await screen.findByRole('link', { name: /Basic Plus/ })).toHaveTextContent('3 m: ₹5,000');

    await router.navigate('/clinics');
    expect(await screen.findAllByText('Basic Plus')).not.toHaveLength(0); // clinic rows and the plan filter
    expect(svc.queryAudit({ clinicId: null, platformOnly: true, page: 1, pageSize: 10 }).items[0]?.action).toBe('Plan updated: Basic Plus');
  });

  it('retiring a plan keeps it visible on its clinics but removes it from onboarding and plan changes', async () => {
    const u = makeUser();
    const { router } = renderApp('/plans/basic/edit', { signedIn: true });
    await u.selectOptions(await screen.findByLabelText('Status'), 'Retired');
    expect(screen.getByText(/Retired plans cannot be chosen for new clinics/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Save plan' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/plans'));
    expect(within(await screen.findByRole('link', { name: /Basic/ })).getByText('Retired')).toBeInTheDocument();
    expect(svc.queryAudit({ clinicId: null, platformOnly: true, page: 1, pageSize: 10 }).items[0]?.action).toBe('Plan updated: Basic, retired');

    await router.navigate(`/clinics/${sid(2)}`); // Kumar Clinic is on Basic
    const dialog = await screen.findByRole('dialog', { name: 'Kumar Clinic' });
    expect(await within(dialog).findByText('Basic (retired) · 3 months')).toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Change plan' }));
    const change = await screen.findByRole('dialog', { name: 'Change plan' });
    expect(within(within(change).getByLabelText('Plan')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Select a plan', 'Pro']);
    expect(within(change).getByText(/Current plan Basic is retired/)).toBeInTheDocument();
  });

  it('the server refuses to onboard onto a retired plan even if the browser asks', () => {
    let fieldErrors: Record<string, string> = {};
    try {
      svc.onboardClinic({ name: 'X Clinic', phone: '0424 2000000', city: 'Y', address: 'Z', hasPharmacy: false, planId: 'starter', durationMonths: 12, startDate: '2026-12-05', admin: { name: 'A', mobile: '9876543210', email: 'x@example.com', role: 'Doctor' } });
    } catch (e) {
      fieldErrors = (e as MockHttpError).fieldErrors;
    }
    expect(fieldErrors.planId).toMatch(/retired/);
    expect(svc.allClinicSummaries()).toHaveLength(13);
  });

  it('PROVISIONAL policy: editing a plan keeps existing clinics\' terms and applies to future assignments', async () => {
    const u = makeUser();
    renderApp('/plans/basic/edit', { signedIn: true });
    await u.clear(await screen.findByLabelText('Included WhatsApp messages'));
    await u.type(screen.getByLabelText('Included WhatsApp messages'), '999');
    await u.click(screen.getByRole('button', { name: 'Save plan' }));
    await screen.findByRole('link', { name: /Basic/ });
    expect(svc.getClinicDetail(sid(2)).messagesIncluded).toBe(300); // existing clinic unchanged
    svc.changePlan(sid(5), { planId: 'pro', durationMonths: 12 });
    svc.changePlan(sid(5), { planId: 'basic', durationMonths: 12 }); // new assignment
    expect(svc.getClinicDetail(sid(5)).messagesIncluded).toBe(999);
  });

  it('shows not found for an unknown plan', async () => {
    renderApp('/plans/nope/edit', { signedIn: true });
    expect(await screen.findByText('Plan not found')).toBeInTheDocument();
  });
});

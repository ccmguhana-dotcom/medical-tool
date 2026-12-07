import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useSubmitLock } from '@/shared/lib/useSubmitLock';
import { useForm, useWatch, type FieldPath } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { getEnv } from '@/app/env';
import { offeredMonths, priceFor, type Duration } from '@/features/plans/schemas';
import { usePlans } from '@/features/plans/queries';
import { addMonths, formatDate, localToday, parseDateOnly } from '@/shared/lib/date';
import { formatRupees } from '@/shared/lib/money';
import { Button } from '@/shared/ui/Button';
import { Field, FormError } from '@/shared/ui/form';
import { applyServerError } from '@/shared/ui/serverErrors';
import { PageTitle } from '@/shared/ui/PageTitle';
import { ErrorState, LoadingState } from '@/shared/ui/states';
import { useUnsavedChangesGuard } from '@/shared/ui/useUnsavedChangesGuard';
import { ONBOARD_STEP_FIELDS, onboardFormSchema, onboardFormToInput, type OnboardFormValues } from './actionSchemas';
import { useOnboardClinic } from './queries';

const STEPS = ['Clinic details', 'Subscription', 'Admin account'] as const;
const ADMIN_TYPES = [
  { value: 'Doctor', label: 'Doctor + Admin', text: 'Can consult patients and manage the clinic.' },
  { value: 'Admin-only', label: 'Admin Only', text: 'Can manage the clinic without performing doctor-only clinical actions.' },
] as const;

const SERVER_FIELDS: Record<string, FieldPath<OnboardFormValues>> = {
  name: 'name', phone: 'phone', city: 'city', address: 'address', planId: 'planId', durationMonths: 'durationMonths', startDate: 'startDate',
  'admin.name': 'adminName', 'admin.mobile': 'adminMobile', 'admin.email': 'adminEmail', 'admin.role': 'adminRole',
};
const stepOf = (field: string): number => Math.max(0, ONBOARD_STEP_FIELDS.findIndex((fields) => (fields as string[]).includes(field)));

export function OnboardClinicPage() {
  const navigate = useNavigate();
  const plans = usePlans();
  const onboard = useOnboardClinic();
  const [step, setStep] = useState(0);
  const [created, setCreated] = useState<{ id: string; name: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const once = useSubmitLock();
  const doneHeading = useRef<HTMLHeadingElement>(null);

  const form = useForm<OnboardFormValues>({
    resolver: zodResolver(onboardFormSchema),
    mode: 'onSubmit',
    defaultValues: { name: '', phone: '', city: '', address: '', planId: '', durationMonths: '', startDate: localToday(), adminName: '', adminMobile: '', adminEmail: '', adminRole: '' },
  });
  const { register, control, setValue, trigger, clearErrors, handleSubmit, setError, formState } = form;
  const { errors } = formState;
  const guard = useUnsavedChangesGuard(formState.isDirty && !created);

  useEffect(() => {
    if (created) doneHeading.current?.focus();
  }, [created]);

  const activePlans = (plans.data ?? []).filter((p) => p.active);
  const values = useWatch({ control }) as OnboardFormValues;
  const plan = activePlans.find((p) => p.id === values.planId);
  const months = Number(values.durationMonths) as Duration;
  const price = plan && values.durationMonths ? priceFor(plan, months) : null;
  const expiry = values.durationMonths && parseDateOnly(values.startDate) ? addMonths(values.startDate, months) : '';

  const goNext = async () => {
    const ok = await trigger(ONBOARD_STEP_FIELDS[step], { shouldFocus: true });
    if (ok) setStep((s) => Math.min(2, s + 1));
  };

  const submit = handleSubmit(
    (raw) =>
      once(async () => {
        setFormError(null);
        try {
          const clinic = await onboard.mutateAsync(onboardFormToInput(raw));
          guard.allowLeave();
          setCreated({ id: clinic.id, name: clinic.name });
        } catch (error) {
          setFormError(applyServerError(error, setError, SERVER_FIELDS));
          const firstField = Object.keys((error as { fieldErrors?: Record<string, string> }).fieldErrors ?? {})[0];
          if (firstField) setStep(stepOf(SERVER_FIELDS[firstField] ?? firstField));
        }
      }),
    (invalid) => {
      const first = Object.keys(invalid)[0];
      if (first) setStep(stepOf(first));
    },
  );

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 2) void goNext();
    else void submit(e);
  };

  const mockMode = getEnv().apiMode === 'mock';

  if (created) {
    return (
      <main className="narrow done">
        <PageTitle text="Clinic created" headingRef={doneHeading} />
        <p>
          <b>{created.name}</b> has been added to the clinic list.
        </p>
        <p>
          Admin invite: <b>pending</b>. A real invite is a one-time link that expires in 24 hours.
        </p>
        {mockMode && (
          <p className="muted" role="note">
            Simulated invite (development mock): no email or message was actually sent.
          </p>
        )}
        <div className="actions">
          <Button onClick={() => navigate(`/clinics/${encodeURIComponent(created.id)}`)}>View clinic</Button>
          <Button variant="secondary" onClick={() => navigate('/clinics')}>
            Back to clinics
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="narrow">
      <Link className="link back" to="/clinics">
        ← Back
      </Link>
      <PageTitle text="Onboard clinic" />
      <ol className="steps" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>
      <form className="onb" onSubmit={onSubmit} noValidate>
        {step === 0 && (
          <>
            <Field label="Clinic name" error={errors.name?.message}>
              {(p) => <input {...p} {...register('name')} autoFocus autoComplete="off" />}
            </Field>
            <Field label="Phone number" error={errors.phone?.message}>
              {(p) => <input {...p} {...register('phone')} type="tel" inputMode="tel" autoComplete="off" />}
            </Field>
            <Field label="City" error={errors.city?.message}>
              {(p) => <input {...p} {...register('city')} autoComplete="off" />}
            </Field>
            <Field label="Address" error={errors.address?.message}>
              {(p) => <input {...p} {...register('address')} autoComplete="off" />}
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            {plans.isPending && <LoadingState label="Loading plans…" />}
            {plans.isError && <ErrorState error={plans.error} title="Could not load plans" onRetry={() => void plans.refetch()} />}
            {plans.data && activePlans.length === 0 && (
              <p className="warn" role="alert">
                No active plan is available, so a clinic cannot be onboarded yet. <Link to="/plans/new">Create a plan</Link> first.
              </p>
            )}
            {plans.data && activePlans.length > 0 && (
              <>
                <Field label="Select plan" error={errors.planId?.message}>
                  {(p) => (
                    <select
                      {...p}
                      {...register('planId', {
                        onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                          const next = activePlans.find((x) => x.id === e.target.value);
                          const current = Number(form.getValues('durationMonths'));
                          if (!next || !offeredMonths(next).includes(current as Duration)) setValue('durationMonths', '');
                          clearErrors(['planId', 'durationMonths']);
                        },
                      })}
                    >
                      <option value="">Select a plan</option>
                      {activePlans.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <div className="field">
                  <span id="dur-label">Subscription duration</span>
                  {plan ? (
                    <div className="segments" role="group" aria-labelledby="dur-label">
                      {offeredMonths(plan).map((m) => (
                        <button
                          key={m}
                          type="button"
                          className="segment"
                          aria-pressed={Number(values.durationMonths) === m}
                          onClick={() => {
                            setValue('durationMonths', String(m), { shouldDirty: true });
                            clearErrors('durationMonths');
                          }}
                        >
                          {m} Months
                        </button>
                      ))}
                    </div>
                  ) : (
                    <small>Select a plan to see its durations.</small>
                  )}
                  {errors.durationMonths?.message && (
                    <small className="error" role="alert">
                      {errors.durationMonths.message}
                    </small>
                  )}
                </div>
                <Field label="Start date" error={errors.startDate?.message}>
                  {(p) => <input {...p} {...register('startDate')} type="date" />}
                </Field>
                <dl className="summary" aria-label="Price and expiry preview">
                  <div>
                    <dt>Subscription price</dt>
                    <dd>{values.durationMonths ? (price === null ? 'Not set in this plan' : formatRupees(price)) : '—'}</dd>
                  </div>
                  <div>
                    <dt>Expiry date</dt>
                    <dd>{expiry ? formatDate(expiry) : '—'}</dd>
                  </div>
                </dl>
              </>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <Field label="Admin name" error={errors.adminName?.message}>
              {(p) => <input {...p} {...register('adminName')} autoFocus autoComplete="off" />}
            </Field>
            <Field label="Mobile number" error={errors.adminMobile?.message} hint="10-digit Indian mobile number">
              {(p) => <input {...p} {...register('adminMobile')} inputMode="numeric" maxLength={10} autoComplete="off" />}
            </Field>
            <Field label="Email address" error={errors.adminEmail?.message}>
              {(p) => <input {...p} {...register('adminEmail')} type="email" autoComplete="off" />}
            </Field>
            <fieldset className="field">
              <legend>Admin type</legend>
              <div className="types">
                {ADMIN_TYPES.map((t) => (
                  <label key={t.value} className={`type${values.adminRole === t.value ? ' on' : ''}`}>
                    <input
                      type="radio"
                      value={t.value}
                      aria-invalid={errors.adminRole ? true : undefined}
                      {...register('adminRole', { onChange: () => clearErrors('adminRole') })}
                    />
                    <span>
                      <b>{t.label}</b>
                      <small>{t.text}</small>
                    </span>
                  </label>
                ))}
              </div>
              {errors.adminRole?.message && (
                <small className="error" role="alert">
                  {errors.adminRole.message}
                </small>
              )}
            </fieldset>
            <dl className="summary compact" aria-label="Summary">
              <div>
                <dt>Clinic</dt>
                <dd>
                  {values.name}, {values.city}
                </dd>
              </div>
              <div>
                <dt>Plan</dt>
                <dd>
                  {plan?.name} · {values.durationMonths} months
                </dd>
              </div>
              <div>
                <dt>Price</dt>
                <dd>{price === null ? '—' : formatRupees(price)}</dd>
              </div>
              <div>
                <dt>Expiry date</dt>
                <dd>{expiry ? formatDate(expiry) : '—'}</dd>
              </div>
            </dl>
            <p className="note">
              {mockMode
                ? 'Development mock: the invite is only simulated and no email or message is sent. A real invite is a one-time link that expires in 24 hours.'
                : 'The admin receives a one-time invite link that expires in 24 hours.'}
            </p>
          </>
        )}

        <FormError message={formError} />
        <div className="actions">
          <Button type="submit" loading={onboard.isPending} disabled={step === 1 && plans.data !== undefined && activePlans.length === 0}>
            {step === 2 ? (onboard.isPending ? 'Creating…' : 'Create Clinic & Invite Admin') : 'Continue'}
          </Button>
          {step > 0 && (
            <Button type="button" variant="secondary" disabled={onboard.isPending} onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
        </div>
      </form>
      {guard.dialog}
    </main>
  );
}

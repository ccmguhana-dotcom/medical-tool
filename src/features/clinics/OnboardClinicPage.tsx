import { zodResolver } from '@hookform/resolvers/zod';
import { useDebouncedValue } from '@mantine/hooks';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useSubmitLock } from '@/shared/lib/useSubmitLock';
import { useForm, useWatch, type FieldPath } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { getEnv } from '@/app/env';
import { offeredMonths, priceFor, type Duration } from '@/features/plans/schemas';
import { usePlans } from '@/features/plans/queries';
import { describeError, isApiError } from '@/shared/api/errors';
import { queryKeys } from '@/shared/api/queryKeys';
import { addMonths, formatDate, localToday, parseDateOnly } from '@/shared/lib/date';
import { compactKey, phoneKey, wordKey } from '@/shared/lib/identity';
import { formatRupees } from '@/shared/lib/money';
import { Button } from '@/shared/ui/Button';
import { CheckField, Field, FormError } from '@/shared/ui/form';
import { applyServerError } from '@/shared/ui/serverErrors';
import { PageTitle } from '@/shared/ui/PageTitle';
import { ErrorState, LoadingState } from '@/shared/ui/states';
import { useUnsavedChangesGuard } from '@/shared/ui/useUnsavedChangesGuard';
import { CLINIC_PHONE, INDIAN_MOBILE, ONBOARD_STEP_FIELDS, onboardFormSchema, onboardFormToInput, type OnboardFormValues } from './actionSchemas';
import { CopyClinicId } from './CopyClinicId';
import { AccountConflict, AlreadyRegistered, NameSuggestions, PossibleDuplicate } from './DuplicateWarnings';
import { ExistingClinicQuickView } from './ExistingClinicQuickView';
import { inventoryText } from './pharmacy';
import { duplicateQuery, useAdminIdentityCheck, useDuplicateCheck, useOnboardClinic } from './queries';
import { needsReview, type ClinicDetail, type DuplicateMatch } from './schemas';

const STEPS = ['Clinic details', 'Subscription', 'Admin account'] as const;
const ADMIN_TYPES = [
  { value: 'Doctor', label: 'Doctor + Admin', text: 'Can consult patients and manage the clinic.' },
  { value: 'Admin-only', label: 'Admin Only', text: 'Can manage the clinic without performing doctor-only clinical actions.' },
] as const;

const PHARMACY_OPTIONS = [
  { value: 'yes', label: 'Yes — In-house Pharmacy' },
  { value: 'no', label: 'No — No In-house Pharmacy' },
] as const;
const DEBOUNCE_MS = 300;

const identityOf = (v: Pick<OnboardFormValues, 'name' | 'phone' | 'city' | 'address'>) => ({ name: v.name.trim(), phone: v.phone.trim(), city: v.city.trim(), address: v.address.trim() });
/** A "different clinic" decision holds only while the identity it was made for is unchanged. */
const signatureOf = (v: ReturnType<typeof identityOf>) => [compactKey(v.name), phoneKey(v.phone), compactKey(v.city), wordKey(v.address)].join('|');

const SERVER_FIELDS: Record<string, FieldPath<OnboardFormValues>> = {
  name: 'name', phone: 'phone', city: 'city', address: 'address', hasPharmacy: 'pharmacy', inventoryAcknowledged: 'inventoryAck', planId: 'planId', durationMonths: 'durationMonths', startDate: 'startDate',
  'admin.name': 'adminName', 'admin.mobile': 'adminMobile', 'admin.email': 'adminEmail', 'admin.role': 'adminRole',
};
const stepOf = (field: string): number => Math.max(0, ONBOARD_STEP_FIELDS.findIndex((fields) => (fields as string[]).includes(field)));

export function OnboardClinicPage() {
  const navigate = useNavigate();
  const plans = usePlans();
  const onboard = useOnboardClinic();
  const [step, setStep] = useState(0);
  const [created, setCreated] = useState<ClinicDetail | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const once = useSubmitLock();
  const doneHeading = useRef<HTMLHeadingElement>(null);

  const form = useForm<OnboardFormValues>({
    resolver: zodResolver(onboardFormSchema),
    mode: 'onSubmit',
    defaultValues: { name: '', phone: '', city: '', address: '', pharmacy: '', inventoryAck: false, planId: '', durationMonths: '', startDate: localToday(), adminName: '', adminMobile: '', adminEmail: '', adminRole: '' },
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

  // Once submitted, stop re-checking: after success the new clinic would match itself.
  const submitted = onboard.isPending || onboard.isSuccess;

  /* ---- duplicate clinic checks ---- */
  const queryClient = useQueryClient();
  const identity = identityOf(values);
  const [debounced] = useDebouncedValue(JSON.stringify(identity), DEBOUNCE_MS);
  const checked = JSON.parse(debounced) as typeof identity;
  const canCheck = checked.name.length >= 2 || CLINIC_PHONE.test(checked.phone);
  const duplicates = useDuplicateCheck(checked, canCheck && !submitted);
  const matches = canCheck ? (duplicates.data?.matches ?? []) : [];
  const signature = signatureOf(identity);
  const [review, setReview] = useState<{ signature: string; ids: string[] }>({ signature: '', ids: [] });
  const reviewed = review.signature === signature ? review.ids : [];
  /** False while the shown results belong to values that have since been edited. */
  const fresh = signatureOf(checked) === signature && !duplicates.isPlaceholderData;
  const confirmedDuplicate = fresh ? matches.find((m) => m.confirmed) : undefined;
  const nameMatches = identity.name.length >= 2 ? matches.filter((m) => m.nameMatch) : [];
  const phoneMatches = CLINIC_PHONE.test(identity.phone) ? matches.filter((m) => m.samePhone && !m.confirmed) : [];
  const sameName = matches.filter((m) => m.nameMatch === 'name' && !m.samePhone && !m.confirmed);
  const [suggesting, setSuggesting] = useState(false);
  const [checking, setChecking] = useState(false);
  // Existing clinics are only ever viewed in a popup here, so the half-filled form is never left.
  const [viewingId, setViewingId] = useState<string | null>(null);
  const viewOpener = useRef<HTMLElement | null>(null);
  const viewExisting = (id: string) => {
    viewOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setViewingId(id);
  };
  const closeView = () => {
    setViewingId(null);
    setTimeout(() => viewOpener.current?.focus(), 0);
  };
  const canConfirm = Boolean(identity.name && identity.city && identity.address);
  const confirmDifferent = (list: DuplicateMatch[]) => {
    setReview({ signature, ids: [...new Set([...reviewed, ...list.map((m) => m.id)])] });
    setFormError(null);
  };

  /* ---- admin account check ---- */
  const email = values.adminEmail.trim();
  const mobile = values.adminMobile.trim();
  const [adminDebounced] = useDebouncedValue(
    JSON.stringify({ email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '', mobile: INDIAN_MOBILE.test(mobile) ? mobile : '' }),
    DEBOUNCE_MS,
  );
  const accounts = useAdminIdentityCheck(JSON.parse(adminDebounced) as { email: string; mobile: string }, !submitted).data?.conflicts ?? [];
  const emailConflicts = accounts.filter((a) => a.field === 'email');
  const mobileConflicts = accounts.filter((a) => a.field === 'mobile');

  const incompatible = values.pharmacy === 'yes' && plan !== undefined && !plan.features.inventory;

  const goNext = async () => {
    setFormError(null);
    if (!(await trigger(ONBOARD_STEP_FIELDS[step], { shouldFocus: true }))) return;
    if (step === 0) {
      setChecking(true);
      try {
        const asked = identityOf(form.getValues());
        const result = await queryClient.fetchQuery(duplicateQuery(asked));
        if (signatureOf(identityOf(form.getValues())) !== signatureOf(asked)) {
          setFormError('The clinic details changed while they were being checked. Press Continue again.');
          return;
        }
        if (result.matches.some((m) => m.confirmed)) return; // the "Clinic Already Registered" box is shown
        if (result.matches.some((m) => needsReview(m) && !reviewed.includes(m.id))) {
          setFormError('Compare the existing clinic shown above, then open it or choose "This is a Different Clinic".');
          return;
        }
      } catch (error) {
        setFormError(`Could not check for duplicate clinics. ${describeError(error)}`);
        return;
      } finally {
        setChecking(false);
      }
    }
    if (step === 1 && incompatible && !form.getValues('inventoryAck')) {
      setError('inventoryAck', { message: 'Confirm that you want to continue without inventory management, or choose another plan.' });
      return;
    }
    setStep(step + 1);
  };

  const submit = handleSubmit(
    (raw) =>
      once(async () => {
        setFormError(null);
        try {
          const clinic = await onboard.mutateAsync({ ...onboardFormToInput(raw), inventoryAcknowledged: incompatible && raw.inventoryAck, reviewedDuplicateIds: reviewed });
          guard.allowLeave();
          setCreated(clinic);
        } catch (error) {
          setFormError(applyServerError(error, setError, SERVER_FIELDS));
          const firstField = Object.keys((error as { fieldErrors?: Record<string, string> }).fieldErrors ?? {})[0];
          if (firstField) setStep(stepOf(SERVER_FIELDS[firstField] ?? firstField));
          // The plan may have changed since it was loaded: reload it so the right controls appear.
          if (isApiError(error) && ['planId', 'durationMonths', 'inventoryAcknowledged'].some((f) => f in error.fieldErrors)) {
            void queryClient.invalidateQueries({ queryKey: queryKeys.plans.all });
          }
          if (isApiError(error) && error.code.startsWith('DUPLICATE_')) {
            setStep(0);
            void queryClient.invalidateQueries({ queryKey: queryKeys.clinics.all });
          }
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
        <dl className="summary">
          <div>
            <dt>Clinic name</dt>
            <dd>{created.name}</dd>
          </div>
          <div>
            <dt>Clinic ID</dt>
            <dd>{created.clinicCode}</dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>
              {created.address}, {created.city}
            </dd>
          </div>
          <div>
            <dt>Subscription plan</dt>
            <dd>{created.planName}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>{created.durationMonths} months</dd>
          </div>
          <div>
            <dt>Expiry date</dt>
            <dd>{formatDate(created.expiry)}</dd>
          </div>
          <div>
            <dt>Pharmacy</dt>
            <dd>
              {created.hasPharmacy ? 'In-house pharmacy' : 'No in-house pharmacy'} · Inventory: {inventoryText(created)}
            </dd>
          </div>
          <div>
            <dt>Admin invitation</dt>
            <dd>Pending</dd>
          </div>
        </dl>
        {mockMode && (
          <p className="muted" role="note">
            Simulated invite (development mock): no email or message was actually sent.
          </p>
        )}
        <div className="actions">
          <CopyClinicId clinicCode={created.clinicCode} label="Copy Clinic ID" />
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
            <div
              className="suggest-wrap"
              onBlur={(e) => {
                // Focus moving into the quick view must not close the list it was opened from.
                if (!viewingId && !e.currentTarget.contains(e.relatedTarget)) setSuggesting(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSuggesting(false);
              }}
            >
              <Field label="Clinic name" error={errors.name?.message}>
                {(p) => <input {...p} {...register('name', { onChange: () => setSuggesting(true) })} autoFocus autoComplete="off" />}
              </Field>
              {suggesting && nameMatches.length > 0 && <NameSuggestions matches={nameMatches} onOpen={viewExisting} />}
            </div>
            <Field label="Phone number" error={errors.phone?.message}>
              {(p) => <input {...p} {...register('phone')} type="tel" inputMode="tel" autoComplete="off" />}
            </Field>
            {!confirmedDuplicate && phoneMatches.length > 0 && (
              <PossibleDuplicate
                title="Phone number already registered"
                matches={phoneMatches}
                canConfirm={canConfirm}
                stale={!fresh}
                confirmed={phoneMatches.every((m) => reviewed.includes(m.id))}
                onConfirm={() => confirmDifferent(phoneMatches)}
                onOpen={viewExisting}
              />
            )}
            <Field label="City" error={errors.city?.message}>
              {(p) => <input {...p} {...register('city')} autoComplete="off" />}
            </Field>
            <Field label="Address" error={errors.address?.message}>
              {(p) => <input {...p} {...register('address')} autoComplete="off" />}
            </Field>
            {confirmedDuplicate && <AlreadyRegistered match={confirmedDuplicate} onOpen={viewExisting} />}
            {!confirmedDuplicate && sameName.length > 0 && (
              <PossibleDuplicate
                title="A clinic with this name is already registered"
                matches={sameName}
                canConfirm={canConfirm}
                stale={!fresh}
                confirmed={sameName.every((m) => reviewed.includes(m.id))}
                onConfirm={() => confirmDifferent(sameName)}
                onOpen={viewExisting}
              />
            )}
            <fieldset className="field">
              <legend>Does this clinic have an in-house pharmacy?</legend>
              <div className="types">
                {PHARMACY_OPTIONS.map((o) => (
                  <label key={o.value} className={`type${values.pharmacy === o.value ? ' on' : ''}`}>
                    <input
                      type="radio"
                      value={o.value}
                      aria-invalid={errors.pharmacy ? true : undefined}
                      {...register('pharmacy', {
                        onChange: () => {
                          clearErrors('pharmacy');
                          setValue('inventoryAck', false);
                        },
                      })}
                    />
                    <b>{o.label}</b>
                  </label>
                ))}
              </div>
              {errors.pharmacy?.message && (
                <small className="error" role="alert">
                  {errors.pharmacy.message}
                </small>
              )}
            </fieldset>
            <p className="note">Clinic ID will be generated automatically on creation.</p>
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
                          setValue('inventoryAck', false);
                          clearErrors(['planId', 'durationMonths', 'inventoryAck']);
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
                {incompatible && (
                  <div className="dup" role="group" aria-label="Plan has no inventory management">
                    <b>{plan.name} does not include Inventory &amp; Medicine Billing</b>
                    <small>This clinic has an in-house pharmacy. On this plan, inventory stays disabled.</small>
                    {!activePlans.some((x) => x.features.inventory) && <small>No active plan currently includes it.</small>}
                    <CheckField {...register('inventoryAck', { onChange: () => clearErrors('inventoryAck') })} aria-invalid={errors.inventoryAck ? true : undefined}>
                      Continue without inventory management
                    </CheckField>
                    {errors.inventoryAck?.message && (
                      <small className="error" role="alert">
                        {errors.inventoryAck.message}
                      </small>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      className="small"
                      onClick={() => {
                        setValue('planId', '');
                        setValue('durationMonths', '');
                        setValue('inventoryAck', false);
                        clearErrors('inventoryAck');
                        form.setFocus('planId');
                      }}
                    >
                      Choose another plan
                    </Button>
                  </div>
                )}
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
            {mobileConflicts.length > 0 && <AccountConflict conflicts={mobileConflicts} what="mobile number" />}
            <Field label="Email address" error={errors.adminEmail?.message}>
              {(p) => <input {...p} {...register('adminEmail')} type="email" autoComplete="off" />}
            </Field>
            {emailConflicts.length > 0 && <AccountConflict conflicts={emailConflicts} what="email address" />}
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
                ? 'Development mock: the invite is only simulated and no email or message is sent. A real invite is a one-time link, expiring in 24 hours, to set a password and enrol 2FA.'
                : 'The admin receives a one-time invite link, expiring in 24 hours, to set a password and enrol 2FA.'}
            </p>
          </>
        )}

        <FormError message={formError} />
        <div className="actions">
          <Button
            type="submit"
            loading={onboard.isPending || checking}
            disabled={(step === 0 && confirmedDuplicate !== undefined) || (step === 1 && plans.data !== undefined && activePlans.length === 0)}
          >
            {step === 2 ? (onboard.isPending ? 'Creating…' : 'Create Clinic & Invite Admin') : 'Continue'}
          </Button>
          {step > 0 && (
            <Button type="button" variant="secondary" disabled={onboard.isPending} onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
        </div>
      </form>
      {viewingId && <ExistingClinicQuickView id={viewingId} onClose={closeView} />}
      {guard.dialog}
    </main>
  );
}

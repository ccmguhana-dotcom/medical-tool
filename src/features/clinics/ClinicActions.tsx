import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { usePlans } from '@/features/plans/queries';
import { FEATURE_KEYS, FEATURE_LABELS, offeredMonths, type Duration } from '@/features/plans/schemas';
import { formatDate, localToday } from '@/shared/lib/date';
import { Field } from '@/shared/ui/form';
import { ConsoleModal } from '@/shared/ui/ConsoleModal';
import { ErrorState, LoadingState } from '@/shared/ui/states';
import { ActionDialog, ConfirmDialog } from './ActionDialog';
import { useActionSubmit } from './useActionSubmit';
import {
  allowancesFormSchema, allowancesFormToInput, changePlanFormSchema, renewFormSchema, topUpFormSchema, topUpFormToInput,
  type AllowancesFormValues, type ChangePlanFormValues, type OverrideChoice, type RenewFormValues, type TopUpFormValues,
} from './actionSchemas';
import { useAddTopUp, useChangePlan, useRenewClinic, useResendInvite, useResetAdminAccess, useSaveAllowances, useSetSuspension } from './queries';
import type { ClinicDetail } from './schemas';

interface DialogProps {
  clinic: ClinicDetail;
  onClose: () => void;
}

/** Plans are needed to know which durations a plan offers. */
function WithPlans({ onClose, title, children }: { onClose: () => void; title: string; children: (plans: NonNullable<ReturnType<typeof usePlans>['data']>) => React.ReactNode }) {
  const plans = usePlans();
  if (plans.data) return <>{children(plans.data)}</>;
  return (
    <ConsoleModal title={title} onClose={onClose}>
      {plans.isError ? <ErrorState error={plans.error} title="Could not load plans" onRetry={() => void plans.refetch()} /> : <LoadingState label="Loading plans…" />}
    </ConsoleModal>
  );
}

/* ------------------------------ Renew / extend ------------------------------ */

export function RenewDialog(props: DialogProps) {
  return (
    <WithPlans title="Renew or extend" onClose={props.onClose}>
      {(plans) => <RenewForm {...props} durations={offeredMonths(plans.find((p) => p.id === props.clinic.plan.id) ?? { durations: [] })} />}
    </WithPlans>
  );
}

function RenewForm({ clinic, onClose, durations }: DialogProps & { durations: Duration[] }) {
  const mutation = useRenewClinic(clinic.id);
  const form = useForm<RenewFormValues>({
    resolver: zodResolver(renewFormSchema),
    defaultValues: { durationMonths: String(durations.includes(clinic.durationMonths as Duration) ? clinic.durationMonths : (durations[0] ?? '')), newExpiry: '' },
  });
  const { register, handleSubmit, setError, formState: { errors } } = form;
  const { submit, error, pending } = useActionSubmit({ mutation, setError, success: (c) => `Renewed until ${formatDate(c.expiry)}`, onDone: onClose });

  const onValid = (v: RenewFormValues) => {
    // The browser knows the current expiry; "later than today" is checked by the server (it owns the date).
    if (v.newExpiry <= clinic.expiry) {
      setError('newExpiry', { type: 'validate', message: 'Choose a date later than the current expiry and today.' });
      return;
    }
    return submit({ durationMonths: Number(v.durationMonths) as Duration, newExpiry: v.newExpiry });
  };

  return (
    <ActionDialog title="Renew or extend" submitLabel="Confirm renewal" pending={pending} error={error} onClose={onClose} onSubmit={handleSubmit(onValid)}>
      <p className="muted">Current expiry: {formatDate(clinic.expiry)}</p>
      <div className="grid">
        <Field label="Duration" error={errors.durationMonths?.message} wide>
          {(p) => (
            <select {...p} {...register('durationMonths')}>
              {durations.map((m) => (
                <option key={m} value={m}>
                  {m} months
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="New expiry date" error={errors.newExpiry?.message} hint="Enter the date yourself. It must be later than today and the current expiry. No payment is collected here." wide>
          {(p) => <input {...p} {...register('newExpiry')} type="date" autoFocus />}
        </Field>
      </div>
    </ActionDialog>
  );
}

/* ------------------------------ Change plan ------------------------------ */

export function ChangePlanDialog(props: DialogProps) {
  return (
    <WithPlans title="Change plan" onClose={props.onClose}>
      {(plans) => <ChangePlanForm {...props} plans={plans.filter((p) => p.active)} allPlans={plans} />}
    </WithPlans>
  );
}

function ChangePlanForm({ clinic, onClose, plans, allPlans }: DialogProps & { plans: ReturnType<typeof usePlans>['data'] & object; allPlans: ReturnType<typeof usePlans>['data'] & object }) {
  const mutation = useChangePlan(clinic.id);
  const current = plans.find((p) => p.id === clinic.plan.id);
  const form = useForm<ChangePlanFormValues>({
    resolver: zodResolver(changePlanFormSchema),
    defaultValues: { planId: current?.id ?? '', durationMonths: current && offeredMonths(current).includes(clinic.durationMonths as Duration) ? String(clinic.durationMonths) : '' },
  });
  const { register, control, handleSubmit, setError, setValue, clearErrors, formState: { errors } } = form;
  const planId = useWatch({ control, name: 'planId' });
  const selected = plans.find((p) => p.id === planId);
  const { submit, error, pending } = useActionSubmit({
    mutation, setError, success: (c) => `Plan changed to ${c.plan.name}`, onDone: onClose,
  });
  const currentRetired = allPlans.find((p) => p.id === clinic.plan.id)?.active === false;

  return (
    <ActionDialog
      title="Change plan"
      submitLabel="Change plan"
      pending={pending}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit((v) => submit({ planId: v.planId, durationMonths: Number(v.durationMonths) as Duration }))}
    >
      {plans.length === 0 ? (
        <p className="warn" role="alert">No active plan is available to move this clinic to.</p>
      ) : (
        <div className="grid">
          <Field label="Plan" error={errors.planId?.message} hint={currentRetired ? `Current plan ${clinic.plan.name} is retired and cannot be selected again.` : undefined} wide>
            {(p) => (
              <select
                {...p}
                {...register('planId', {
                  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                    const next = plans.find((x) => x.id === e.target.value);
                    if (!next || !offeredMonths(next).includes(Number(form.getValues('durationMonths')) as Duration)) setValue('durationMonths', '');
                    clearErrors(['planId', 'durationMonths']);
                  },
                })}
              >
                <option value="">Select a plan</option>
                {plans.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Duration" error={errors.durationMonths?.message} wide>
            {(p) => (
              <select {...p} {...register('durationMonths')} disabled={!selected}>
                <option value="">{selected ? 'Select a duration' : 'Select a plan first'}</option>
                {selected && offeredMonths(selected).map((m) => (
                  <option key={m} value={m}>
                    {m} months
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      )}
      <p className="note">The expiry date stays as it is ({formatDate(clinic.expiry)}). Proration and price changes are not defined, and no payment is collected.</p>
    </ActionDialog>
  );
}

/* ------------------------------ WhatsApp top-up ------------------------------ */

export function TopUpDialog({ clinic, onClose }: DialogProps) {
  const mutation = useAddTopUp(clinic.id);
  const form = useForm<TopUpFormValues>({ resolver: zodResolver(topUpFormSchema), defaultValues: { size: '', amount: '', date: localToday() } });
  const { register, handleSubmit, setError, formState: { errors } } = form;
  const { submit, error, pending } = useActionSubmit({ mutation, setError, fieldMap: { amountPaise: 'amount' }, success: 'Top-up recorded', onDone: onClose });
  return (
    <ActionDialog title="Add WhatsApp top-up pack" submitLabel="Record top-up" pending={pending} error={error} onClose={onClose} onSubmit={handleSubmit((v) => submit(topUpFormToInput(v)))}>
      <div className="grid">
        <Field label="Pack size (messages)" error={errors.size?.message}>
          {(p) => <input {...p} {...register('size')} inputMode="numeric" autoFocus />}
        </Field>
        <Field label="Amount (₹)" error={errors.amount?.message}>
          {(p) => <input {...p} {...register('amount')} inputMode="decimal" />}
        </Field>
        <Field label="Date" error={errors.date?.message} wide>
          {(p) => <input {...p} {...register('date')} type="date" />}
        </Field>
      </div>
      <p className="note">Recorded manually. This is a record only: no payment is taken and no messages are sent.</p>
    </ActionDialog>
  );
}

/* ------------------------------ Plan overrides ------------------------------ */

const CHOICE = (flag: boolean | undefined): OverrideChoice => (flag === undefined ? 'inherit' : flag ? 'enabled' : 'disabled');

export function OverridesDialog({ clinic, onClose }: DialogProps) {
  const mutation = useSaveAllowances(clinic.id);
  const form = useForm<AllowancesFormValues>({
    resolver: zodResolver(allowancesFormSchema),
    defaultValues: {
      extraDoctors: String(clinic.extraDoctors),
      extraOtherUsers: String(clinic.extraOtherUsers),
      overrides: { inventory: CHOICE(clinic.overrides.inventory), vitals: CHOICE(clinic.overrides.vitals), results: CHOICE(clinic.overrides.results), followup: CHOICE(clinic.overrides.followup) },
    },
  });
  const { register, handleSubmit, setError, formState: { errors } } = form;
  const { submit, error, pending } = useActionSubmit({ mutation, setError, success: 'Plan overrides updated', onDone: onClose });
  return (
    <ActionDialog title="Plan overrides" submitLabel="Save overrides" pending={pending} error={error} onClose={onClose} onSubmit={handleSubmit((v) => submit(allowancesFormToInput(v)))}>
      <div className="grid">
        <Field label="Extra doctors" error={errors.extraDoctors?.message} hint={`Plan allows ${clinic.maxDoctors}.`}>
          {(p) => <input {...p} {...register('extraDoctors')} inputMode="numeric" autoFocus />}
        </Field>
        <Field label="Extra other users" error={errors.extraOtherUsers?.message} hint={`Plan allows ${clinic.maxOtherUsers}.`}>
          {(p) => <input {...p} {...register('extraOtherUsers')} inputMode="numeric" />}
        </Field>
        {FEATURE_KEYS.map((key) => (
          <Field key={key} label={FEATURE_LABELS[key]} wide>
            {(p) => (
              <select {...p} {...register(`overrides.${key}`)}>
                <option value="inherit">Follow plan ({clinic.planFeatures[key] ? 'On' : 'Off'})</option>
                <option value="enabled">On</option>
                <option value="disabled">Off</option>
              </select>
            )}
          </Field>
        ))}
      </div>
    </ActionDialog>
  );
}

/* ------------------------------ Confirmations ------------------------------ */

export function SuspendDialog({ clinic, onClose }: DialogProps) {
  const mutation = useSetSuspension(clinic.id);
  const suspending = !clinic.suspended;
  return (
    <ConfirmDialog
      title={suspending ? 'Suspend clinic?' : 'Reactivate clinic?'}
      text={suspending ? `${clinic.name} will be marked Suspended and its users will lose access until you reactivate it.` : `${clinic.name} will be active again, with its status based on its expiry date.`}
      action={suspending ? 'Suspend' : 'Reactivate'}
      danger={suspending}
      mutation={mutation}
      payload={suspending}
      success={suspending ? 'Clinic suspended' : 'Clinic reactivated'}
      onClose={onClose}
    />
  );
}

export function ResendInviteDialog({ clinic, onClose }: DialogProps) {
  const mutation = useResendInvite(clinic.id);
  return (
    <ConfirmDialog
      title="Resend admin invite?"
      text={`A new one-time link would go to ${clinic.admin.email} and expire in 24 hours.${clinic.admin.inviteSimulated ? ' In the development mock nothing is actually sent.' : ''}`}
      action="Resend invite"
      mutation={mutation}
      payload={null}
      success="Admin invite resent"
      onClose={onClose}
    />
  );
}

export function ResetAccessDialog({ clinic, onClose }: DialogProps) {
  const mutation = useResetAdminAccess(clinic.id);
  return (
    <ConfirmDialog
      title="Reset admin access?"
      text={`Use this only when the owner is locked out. ${clinic.admin.name}'s current access stops working and a new invite is needed. This action is logged.`}
      action="Reset access"
      danger
      mutation={mutation}
      payload={null}
      success="Admin access reset"
      onClose={onClose}
    />
  );
}

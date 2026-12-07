import { zodResolver } from '@hookform/resolvers/zod';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import { useSubmitLock } from '@/shared/lib/useSubmitLock';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { isApiError } from '@/shared/api/errors';
import { Button } from '@/shared/ui/Button';
import { CheckField, Field, FormError } from '@/shared/ui/form';
import { applyServerError } from '@/shared/ui/serverErrors';
import { PageTitle } from '@/shared/ui/PageTitle';
import { ErrorState, LoadingState } from '@/shared/ui/states';
import { useUnsavedChangesGuard } from '@/shared/ui/useUnsavedChangesGuard';
import { useCreatePlan, usePlan, useUpdatePlan } from './queries';
import {
  DURATIONS, EMPTY_PLAN_FORM, FEATURE_KEYS, FEATURE_LABELS, formToPlanInput, planFormSchema, planToFormValues, type Plan, type PlanFormValues,
} from './schemas';

export const NewPlanPage = () => <PlanFormPage />;

export function EditPlanPage() {
  const { id = '' } = useParams();
  const plan = usePlan(id);
  if (plan.isPending) {
    return (
      <main className="narrow">
        <LoadingState label="Loading plan…" />
      </main>
    );
  }
  if (plan.isError) {
    const missing = isApiError(plan.error) && plan.error.kind === 'notFound';
    return (
      <main className="narrow">
        <Link className="link back" to="/plans">← Back to plans</Link>
        <ErrorState error={plan.error} title={missing ? 'Plan not found' : 'Could not load this plan'} onRetry={missing ? undefined : () => void plan.refetch()} />
      </main>
    );
  }
  return <PlanFormPage plan={plan.data} key={id} />;
}

const SERVER_FIELDS = { name: 'name', description: 'description', durations: 'offered', maxDoctors: 'maxDoctors', maxOtherUsers: 'maxOtherUsers', includedMessages: 'includedMessages', storageGb: 'storageGb', defaultGraceDays: 'defaultGraceDays' } as const;

function PlanFormPage({ plan }: { plan?: Plan }) {
  const navigate = useNavigate();
  const create = useCreatePlan();
  const update = useUpdatePlan(plan?.id ?? '');
  const mutation = plan ? update : create;
  const [formError, setFormError] = useState<string | null>(null);
  const once = useSubmitLock();

  const form = useForm<PlanFormValues>({ resolver: zodResolver(planFormSchema), defaultValues: plan ? planToFormValues(plan) : EMPTY_PLAN_FORM });
  const { register, control, handleSubmit, setError, formState } = form;
  const { errors } = formState;
  const guard = useUnsavedChangesGuard(formState.isDirty);
  const offered = useWatch({ control, name: 'offered' });
  const active = useWatch({ control, name: 'active' });

  const onValid = (values: PlanFormValues) =>
    once(async () => {
      setFormError(null);
      try {
        const saved = await mutation.mutateAsync(formToPlanInput(values));
        notifications.show({ message: `Plan ${plan ? 'saved' : 'created'}: ${saved.name}`, autoClose: 4500 });
        guard.allowLeave();
        navigate('/plans');
      } catch (error) {
        setFormError(applyServerError(error, setError, SERVER_FIELDS));
      }
    });

  const title = plan ? `Edit plan: ${plan.name}` : 'New plan';
  const numberField = (name: 'maxDoctors' | 'maxOtherUsers' | 'includedMessages' | 'storageGb' | 'defaultGraceDays', label: string, hint?: string) => (
    <Field label={label} error={errors[name]?.message} hint={hint}>
      {(p) => <input {...p} {...register(name)} inputMode="numeric" autoComplete="off" />}
    </Field>
  );

  return (
    <main className="narrow">
      <Link className="link back" to="/plans">
        ← Back
      </Link>
      <PageTitle text={title} />
      <form onSubmit={handleSubmit(onValid)} noValidate>
        <section className="block" aria-labelledby="plan-basics">
          <div className="bhead"><h2 id="plan-basics">Basics</h2></div>
          <div className="grid">
            <Field label="Plan name" error={errors.name?.message}>{(p) => <input {...p} {...register('name')} autoFocus autoComplete="off" />}</Field>
            <Field label="Status" hint={!active ? 'Retired plans cannot be chosen for new clinics or plan changes. Clinics already on it keep it.' : undefined}>
              {(p) => (
                <select {...p} {...register('active', { setValueAs: (v) => v === 'true' || v === true })}>
                  <option value="true">Active</option>
                  <option value="false">Retired</option>
                </select>
              )}
            </Field>
            <Field label="Description" error={errors.description?.message} wide>{(p) => <input {...p} {...register('description')} autoComplete="off" />}</Field>
          </div>
        </section>

        <section className="block" aria-labelledby="plan-prices">
          <div className="bhead"><h2 id="plan-prices">Durations and prices</h2></div>
          {DURATIONS.map((m) => (
            <div className="inline" key={m}>
              <CheckField className="dur" {...register(`offered.m${m}`)}>
                {m} months
              </CheckField>
              <Field label={`Price for ${m} months (₹)`} error={errors.prices?.[`m${m}`]?.message}>
                {(p) => <input {...p} {...register(`prices.m${m}`)} inputMode="decimal" disabled={!offered[`m${m}`]} autoComplete="off" />}
              </Field>
            </div>
          ))}
          {errors.offered?.message && <p className="error" role="alert">{errors.offered.message}</p>}
        </section>

        <section className="block" aria-labelledby="plan-features">
          <div className="bhead"><h2 id="plan-features">Features</h2></div>
          {FEATURE_KEYS.map((k) => (
            <CheckField key={k} {...register(`features.${k}`)}>
              {FEATURE_LABELS[k]}
            </CheckField>
          ))}
          <label className="check muted">
            <input type="checkbox" disabled checked={false} readOnly />
            GST billing: not available until its business rules are settled
          </label>
          <label className="check">
            <input type="checkbox" disabled checked readOnly />
            Data export: always on
          </label>
        </section>

        <section className="block" aria-labelledby="plan-limits">
          <div className="bhead"><h2 id="plan-limits">Limits</h2></div>
          <div className="grid">
            {numberField('maxDoctors', 'Max doctors', '0 is allowed')}
            {numberField('maxOtherUsers', 'Max other users (nurses, admin-only)')}
            {numberField('includedMessages', 'Included WhatsApp messages')}
            {numberField('storageGb', 'File storage for lab reports (GB)')}
          </div>
          <p className="note">Whether the message quota is per month or per term is still an open decision.</p>
        </section>

        <section className="block" aria-labelledby="plan-lifecycle">
          <div className="bhead"><h2 id="plan-lifecycle">Lifecycle defaults</h2></div>
          <div className="grid">
            {numberField('defaultGraceDays', 'Default grace period (days)')}
            <CheckField {...register('defaultReadOnlyAfterGrace')}>Read-only after grace</CheckField>
          </div>
        </section>

        {plan && (
          <p className="note" role="note">
            Provisional policy (dev mock): saving applies these terms to clinics assigned to this plan from now on. Clinics already on it keep the terms they were given until their plan is changed. The backend must confirm this.
          </p>
        )}
        <FormError message={formError} />
        <div className="actions">
          <Button type="submit" loading={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Save plan'}
          </Button>
          <Link className="secondary" to="/plans">
            Cancel
          </Link>
        </div>
      </form>
      {guard.dialog}
    </main>
  );
}

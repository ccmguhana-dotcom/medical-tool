import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useClinicAudit } from '@/features/audit/queries';
import { FEATURE_KEYS, FEATURE_LABELS } from '@/features/plans/schemas';
import { isApiError } from '@/shared/api/errors';
import { formatDate, formatDateTime, formatNumber, relativeDaysText } from '@/shared/lib/date';
import { formatRupees } from '@/shared/lib/money';
import { Button } from '@/shared/ui/Button';
import { ConsoleModal } from '@/shared/ui/ConsoleModal';
import { CheckField, Field } from '@/shared/ui/form';
import { ErrorState, LoadingState } from '@/shared/ui/states';
import { useActionSubmit } from './useActionSubmit';
import { ChangePlanDialog, OverridesDialog, RenewDialog, ResendInviteDialog, ResetAccessDialog, SuspendDialog, TopUpDialog } from './ClinicActions';
import { graceFormSchema, type GraceFormValues } from './actionSchemas';
import { CopyClinicId } from './CopyClinicId';
import { useClinic, useSaveGrace } from './queries';
import { inventoryText } from './pharmacy';
import { ADMIN_ROLE_LABELS, type ClinicDetail } from './schemas';
import { StatusBadge } from './StatusBadge';

type ActionName = 'renew' | 'plan' | 'suspend' | 'topup' | 'override' | 'resend' | 'reset';

const INVITE_TEXT = { pending: 'Invite pending (expires in 24 hours)', reset_pending: 'Access reset, new invite pending (expires in 24 hours)' } as const;

/** The wide detail view over the Clinics list (route /clinics/:id), with every console action. */
export function ClinicDetailModal() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { search } = useLocation();
  const clinic = useClinic(id);
  const [action, setAction] = useState<ActionName | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  // Closing always returns to the list with its filters, including after a direct visit or refresh.
  const close = () => navigate({ pathname: '/clinics', search }, { replace: true });
  const c = clinic.data;
  const notFound = clinic.isError && isApiError(clinic.error) && clinic.error.kind === 'notFound';
  const open = (name: ActionName) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; // where focus returns to
    setAction(name);
  };
  const shut = () => {
    setAction(null);
    setTimeout(() => opener.current?.focus(), 0);
  };

  return (
    <ConsoleModal title={c?.name ?? (clinic.isError ? 'Clinic' : 'Loading clinic…')} onClose={close} size={760} closeOnEscape={action === null} label="Close clinic details">
      {clinic.isPending && <LoadingState label="Loading clinic…" />}
      {notFound && <ErrorState error={clinic.error} title="Clinic not found" />}
      {clinic.isError && !notFound && !c && <ErrorState error={clinic.error} title="Could not load this clinic" onRetry={() => void clinic.refetch()} />}
      {c && (
        <div className="popup">
          <p className="clinic-id">
            <span>
              Clinic ID: <b>{c.clinicCode}</b>
            </span>
            <CopyClinicId clinicCode={c.clinicCode} label="Copy" />
          </p>
          <p>
            <StatusBadge status={c.status} />
          </p>
          <p className="muted">
            {c.address} · {c.city} · {c.phone}
          </p>
          <div className="cgrid">
            <PlanAndExpiry clinic={c} onAction={open} />
            <GraceBlock clinic={c} />
            <MessagesBlock clinic={c} onAction={open} />
            <OverridesBlock clinic={c} onAction={open} />
            <AdminBlock clinic={c} onAction={open} />
            <ActivityBlock clinicId={c.id} />
          </div>
          {action === 'renew' && <RenewDialog clinic={c} onClose={shut} />}
          {action === 'plan' && <ChangePlanDialog clinic={c} onClose={shut} />}
          {action === 'topup' && <TopUpDialog clinic={c} onClose={shut} />}
          {action === 'override' && <OverridesDialog clinic={c} onClose={shut} />}
          {action === 'suspend' && <SuspendDialog clinic={c} onClose={shut} />}
          {action === 'resend' && <ResendInviteDialog clinic={c} onClose={shut} />}
          {action === 'reset' && <ResetAccessDialog clinic={c} onClose={shut} />}
        </div>
      )}
    </ConsoleModal>
  );
}

interface BlockProps {
  clinic: ClinicDetail;
  onAction: (a: ActionName) => void;
}

function Block({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="block">
      <div className="bhead">
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function PlanAndExpiry({ clinic: c, onAction }: BlockProps) {
  const relative = relativeDaysText(c.daysToExpiry);
  return (
    <Block title="Plan and expiry">
      <dl className="summary">
        <div>
          <dt>Plan</dt>
          <dd>
            {c.plan.name}
            {c.plan.active ? '' : ' (retired)'} · {c.durationMonths} months
          </dd>
        </div>
        <div>
          <dt>Expiry date</dt>
          <dd>
            {formatDate(c.expiry)} {relative && <span className="muted">({relative})</span>}
          </dd>
        </div>
        <div>
          <dt>Users</dt>
          <dd>{c.users}</dd>
        </div>
        <div>
          <dt>File storage limit</dt>
          <dd>{c.storageGb} GB</dd>
        </div>
        <div>
          <dt>In-house pharmacy</dt>
          <dd>{c.hasPharmacy ? 'Yes' : 'No'}</dd>
        </div>
        <div>
          <dt>Inventory &amp; medicine billing</dt>
          <dd>{inventoryText(c)}</dd>
        </div>
      </dl>
      <div className="actions">
        <Button onClick={() => onAction('renew')}>Renew / extend</Button>
        <Button variant="secondary" onClick={() => onAction('plan')}>
          Change plan
        </Button>
        <Button variant="danger" onClick={() => onAction('suspend')}>
          {c.suspended ? 'Reactivate' : 'Suspend'}
        </Button>
      </div>
    </Block>
  );
}

function GraceBlock({ clinic: c }: { clinic: ClinicDetail }) {
  const mutation = useSaveGrace(c.id);
  const values = { graceDays: String(c.graceDays), readOnlyAfterGrace: c.readOnlyAfterGrace };
  const form = useForm<GraceFormValues>({ resolver: zodResolver(graceFormSchema), defaultValues: values });
  const { register, handleSubmit, setError, reset, formState: { errors } } = form;
  // Show what the server holds after any change (including changes made in other tabs).
  useEffect(() => reset({ graceDays: String(c.graceDays), readOnlyAfterGrace: c.readOnlyAfterGrace }), [c.graceDays, c.readOnlyAfterGrace, reset]);
  const { submit, error, pending } = useActionSubmit({ mutation, setError, success: 'Grace settings saved' });
  return (
    <Block title="Grace period and read-only">
      <form className="inline" noValidate onSubmit={handleSubmit((v) => submit({ graceDays: Number(v.graceDays), readOnlyAfterGrace: v.readOnlyAfterGrace }))}>
        <Field label="Grace period (days)" error={errors.graceDays?.message}>{(p) => <input {...p} {...register('graceDays')} inputMode="numeric" />}</Field>
        <CheckField {...register('readOnlyAfterGrace')}>Read-only after grace</CheckField>
        <Button type="submit" variant="secondary" loading={pending}>
          Save
        </Button>
      </form>
      {!c.readOnlyAfterGrace && <p className="note">Provisional rule: with read-only off, an expired clinic stays in Grace.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Block>
  );
}

function MessagesBlock({ clinic: c, onAction }: BlockProps) {
  return (
    <Block
      title="WhatsApp messages"
      aside={
        <Button variant="secondary" onClick={() => onAction('topup')}>
          Add top-up pack
        </Button>
      }
    >
      <dl className="summary">
        <div>
          <dt>Included in plan</dt>
          <dd>{formatNumber(c.messagesIncluded)}</dd>
        </div>
        <div>
          <dt>Top-ups</dt>
          <dd>{formatNumber(c.topUpTotal)}</dd>
        </div>
        <div>
          <dt>Used</dt>
          <dd>{formatNumber(c.messagesUsed)}</dd>
        </div>
      </dl>
      {c.topUps.map((t) => (
        <p key={t.id} className="item">
          {formatNumber(t.size)} messages · {formatRupees(t.amountPaise)} · {formatDate(t.date)}
        </p>
      ))}
    </Block>
  );
}

function OverridesBlock({ clinic: c, onAction }: BlockProps) {
  const overridden = FEATURE_KEYS.filter((k) => c.overrides[k] !== undefined);
  return (
    <Block
      title="Plan overrides"
      aside={
        <Button variant="secondary" onClick={() => onAction('override')}>
          Edit overrides
        </Button>
      }
    >
      <p>
        Extra doctors: {c.extraDoctors} · Extra other users: {c.extraOtherUsers}
      </p>
      <p className="muted">
        Allowed: {c.maxDoctors + c.extraDoctors} doctors ({c.maxDoctors} in plan) · {c.maxOtherUsers + c.extraOtherUsers} other users ({c.maxOtherUsers} in plan)
      </p>
      <p className="muted">{overridden.length ? overridden.map((k) => `${FEATURE_LABELS[k]}: ${c.overrides[k] ? 'On' : 'Off'}`).join(' · ') : 'No feature overrides.'}</p>
    </Block>
  );
}

function AdminBlock({ clinic: c, onAction }: BlockProps) {
  return (
    <Block title="Admin access">
      <p>
        {c.admin.name} · {ADMIN_ROLE_LABELS[c.admin.role]} · {c.admin.phone} · {c.admin.email}
      </p>
      <p className="muted">
        {INVITE_TEXT[c.admin.inviteState]}
        {c.admin.inviteSimulated ? '. Simulated: no email or message was actually sent.' : ''}
      </p>
      <div className="actions">
        <Button variant="secondary" onClick={() => onAction('resend')}>
          Resend invite
        </Button>
        <Button variant="danger" onClick={() => onAction('reset')}>
          Reset admin access
        </Button>
      </div>
    </Block>
  );
}

function ActivityBlock({ clinicId }: { clinicId: string }) {
  const audit = useClinicAudit(clinicId);
  return (
    <Block title="Activity log">
      {audit.isPending && <p className="muted">Loading activity…</p>}
      {audit.isError && (
        <p className="error" role="alert">
          Could not load the activity log. <button type="button" className="link" onClick={() => void audit.refetch()}>Try again</button>
        </p>
      )}
      {audit.data?.items.length === 0 && <p className="muted">No console actions recorded yet for this clinic.</p>}
      {audit.data?.items.map((e) => (
        <p key={e.id} className="item">
          {e.action}
          <small>
            {e.actor} · {formatDateTime(e.at)}
          </small>
        </p>
      ))}
    </Block>
  );
}

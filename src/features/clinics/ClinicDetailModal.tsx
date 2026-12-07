import { Modal } from '@mantine/core';
import { useLocation, useNavigate, useParams } from 'react-router';
import { formatDate, formatNumber, relativeDaysText } from '@/shared/lib/date';
import { isApiError } from '@/shared/api/errors';
import { ErrorState, LoadingState } from '@/shared/ui/states';
import { useClinic } from './queries';
import { StatusBadge } from './StatusBadge';

/**
 * PLACEHOLDER (Phase 1): the wide detail modal over the Clinics list.
 * It shows read-only facts the list API already provides. Renew, change plan, suspend,
 * top-up, overrides and admin-access actions are intentionally absent until their phase.
 */
export function ClinicDetailModal() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { search } = useLocation();
  const clinic = useClinic(id);

  // Closing always returns to the list with its filters, including after a direct visit or refresh.
  const close = () => navigate({ pathname: '/clinics', search }, { replace: true });

  const title = clinic.data?.name ?? (clinic.isError ? 'Clinic' : 'Loading clinic…');
  const c = clinic.data;
  const notFound = clinic.isError && isApiError(clinic.error) && clinic.error.kind === 'notFound';

  return (
    <Modal
      opened
      onClose={close}
      title={title}
      size={760}
      centered
      overlayProps={{ color: '#10243a', backgroundOpacity: 0.35 }}
      closeButtonProps={{ children: 'Close', 'aria-label': 'Close clinic details' }}
      classNames={{ content: 'modal-content', header: 'modal-header', title: 'modal-title', close: 'modal-close', body: 'modal-body' }}
    >
      {clinic.isPending && <LoadingState label="Loading clinic…" />}
      {notFound && <ErrorState error={clinic.error} title="Clinic not found" />}
      {clinic.isError && !notFound && <ErrorState error={clinic.error} title="Could not load this clinic" onRetry={() => void clinic.refetch()} />}
      {c && (
        <div className="popup">
          <p>
            <StatusBadge status={c.status} />
          </p>
          <dl className="summary">
            <div>
              <dt>City</dt>
              <dd>{c.city}</dd>
            </div>
            <div>
              <dt>Plan</dt>
              <dd>
                {c.planName} · {c.durationMonths} months
              </dd>
            </div>
            <div>
              <dt>Expiry date</dt>
              <dd>
                {formatDate(c.expiry)} {relativeDaysText(c.daysToExpiry) && <span className="muted">({relativeDaysText(c.daysToExpiry)})</span>}
              </dd>
            </div>
            <div>
              <dt>Users</dt>
              <dd>{c.users}</dd>
            </div>
            <div>
              <dt>WhatsApp messages</dt>
              <dd>
                {formatNumber(c.messagesUsed)} of {formatNumber(c.messagesIncluded)}
              </dd>
            </div>
          </dl>
          <p className="warn" role="note">
            <strong>Not implemented yet.</strong> Renew, change plan, suspend, WhatsApp top-ups, plan overrides and admin access are planned for a later phase. Nothing here changes the clinic.
          </p>
        </div>
      )}
    </Modal>
  );
}

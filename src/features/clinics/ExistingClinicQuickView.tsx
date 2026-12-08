import { formatDate } from '@/shared/lib/date';
import { Button } from '@/shared/ui/Button';
import { ConsoleModal } from '@/shared/ui/ConsoleModal';
import { ErrorState, LoadingState } from '@/shared/ui/states';
import { useClinic } from './queries';
import { StatusBadge } from './StatusBadge';

/**
 * Read-only look at an existing clinic from the onboarding page. It does not change the route,
 * so the half-filled form stays as it is.
 */
export function ExistingClinicQuickView({ id, onClose }: { id: string; onClose: () => void }) {
  const clinic = useClinic(id);
  const c = clinic.data;
  return (
    <ConsoleModal title="Existing Clinic Details" onClose={onClose} size={600} closeIcon>
      {clinic.isPending && <LoadingState label="Loading clinic…" />}
      {clinic.isError && !c && <ErrorState error={clinic.error} title="Could not load this clinic" onRetry={() => void clinic.refetch()} />}
      {c && (
        <dl className="quick">
          <div className="wide lead">
            <dt>Clinic name</dt>
            <dd>{c.name}</dd>
          </div>
          <div>
            <dt>Clinic ID</dt>
            <dd>{c.clinicCode}</dd>
          </div>
          <div>
            <dt>Phone number</dt>
            <dd>{c.phone}</dd>
          </div>
          <div>
            <dt>City</dt>
            <dd>{c.city}</dd>
          </div>
          <div>
            <dt>Address</dt>
            <dd>{c.address}</dd>
          </div>
          <div>
            <dt>Subscription status</dt>
            <dd>
              <StatusBadge status={c.status} />
            </dd>
          </div>
          <div>
            <dt>Current subscription plan</dt>
            <dd>{c.plan.name}</dd>
          </div>
          <div>
            <dt>Expiry date</dt>
            <dd>{formatDate(c.expiry)}</dd>
          </div>
          <div>
            <dt>In-house pharmacy</dt>
            <dd>{c.hasPharmacy ? 'Yes' : 'No'}</dd>
          </div>
          <div>
            <dt>Admin name</dt>
            <dd>{c.admin.name}</dd>
          </div>
        </dl>
      )}
      <div className="actions">
        <Button type="button" onClick={onClose}>
          Close &amp; Continue Onboarding
        </Button>
      </div>
    </ConsoleModal>
  );
}

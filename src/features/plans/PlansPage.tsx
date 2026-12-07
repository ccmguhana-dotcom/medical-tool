import { Link } from 'react-router';
import { formatNumber } from '@/shared/lib/date';
import { formatRupees } from '@/shared/lib/money';
import { Icon } from '@/shared/ui/Icon';
import { PageTitle } from '@/shared/ui/PageTitle';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/states';
import { usePlans } from './queries';
import { offeredMonths, priceFor } from './schemas';

export function PlansPage() {
  const plans = usePlans();
  return (
    <main>
      <PageTitle text="Plans">
        <Link className="primary" to="/plans/new">
          <Icon name="plus" />
          New plan
        </Link>
      </PageTitle>
      <div className="sheet list" aria-busy={plans.isFetching}>
        {plans.isPending && <LoadingState label="Loading plans…" />}
        {plans.isError && <ErrorState error={plans.error} title="Could not load plans" onRetry={() => void plans.refetch()} />}
        {plans.data?.length === 0 && (
          <EmptyState title="No plans yet" action={<Link className="primary" to="/plans/new">New plan</Link>}>
            Create a plan before onboarding clinics.
          </EmptyState>
        )}
        {plans.data?.map((p) => (
          <Link key={p.id} className="row" to={`/plans/${encodeURIComponent(p.id)}/edit`}>
            <span>
              <b>{p.name}</b>
              <small>{p.description}</small>
            </span>
            <span>{offeredMonths(p).map((m) => `${m} m: ${formatRupees(priceFor(p, m) ?? 0)}`).join(' · ')}</span>
            <span>
              {p.maxDoctors} doctors · {p.maxOtherUsers} others · {formatNumber(p.includedMessages)} messages
            </span>
            <span className={p.active ? 'tag on' : 'tag'}>{p.active ? 'Active' : 'Retired'}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}

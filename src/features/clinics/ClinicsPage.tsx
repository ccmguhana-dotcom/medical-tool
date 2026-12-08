import { useEffect, useState } from 'react';
import { Link, Outlet, useSearchParams } from 'react-router';
import { usePlans } from '@/features/plans/queries';
import { Icon } from '@/shared/ui/Icon';
import { PageTitle } from '@/shared/ui/PageTitle';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/states';
import { Button } from '@/shared/ui/Button';
import { ClinicFilterBar } from './ClinicFilters';
import { ClinicTable } from './ClinicTable';
import { DEFAULT_FILTERS, filtersFromSearch, filtersToSearch, hasActiveFilters, type ClinicFilters } from './filters';
import { useClinics } from './queries';

/** /clinics. Also hosts the clinic-detail modal (child route) so the list stays visible behind it. */
export function ClinicsPage() {
  const [params, setParams] = useSearchParams();
  // Search text stays in memory (it may be a phone number); the other filters live in the URL.
  const [q, setQ] = useState('');
  const filters: ClinicFilters = { ...filtersFromSearch(params), q };
  const clinics = useClinics(filters);
  const plans = usePlans();

  const setFilters = (next: ClinicFilters) => {
    setQ(next.q);
    setParams((current) => filtersToSearch(next, current), { replace: true });
  };
  // An old link or bookmark may still carry ?q=: drop it from the address bar without reading it.
  const hasQueryText = params.has('q');
  useEffect(() => {
    if (hasQueryText) setParams((current) => filtersToSearch(filtersFromSearch(current), current), { replace: true });
  }, [hasQueryText, setParams]);
  const clear = () => setFilters(DEFAULT_FILTERS);
  const active = hasActiveFilters(filters);

  let content;
  if (clinics.isPending) {
    content = <LoadingState label="Loading clinics…" />;
  } else if (clinics.isError) {
    content = <ErrorState error={clinics.error} title="Could not load clinics" onRetry={() => void clinics.refetch()} />;
  } else if (clinics.data.total === 0) {
    content = <EmptyState title="No clinics yet">Clinics appear here after they are onboarded.</EmptyState>;
  } else if (clinics.data.items.length === 0) {
    content = (
      <EmptyState
        title="No clinics match"
        action={
          <Button variant="secondary" onClick={clear}>
            Clear filters
          </Button>
        }
      >
        Change the search or filters to see more clinics.
      </EmptyState>
    );
  } else {
    content = <ClinicTable clinics={clinics.data.items} />;
  }

  return (
    <>
      <main>
        <PageTitle text="Clinics">
          <Link className="primary" to="/clinics/new">
            <Icon name="plus" />
            Onboard clinic
          </Link>
        </PageTitle>
        <ClinicFilterBar value={filters} plans={plans.data} plansLoading={plans.isPending} onChange={setFilters} />
        <p className="count" role="status">
          {clinics.data && (
            <>
              <span>
                Showing {clinics.data.items.length} of {clinics.data.total} clinics · soonest expiry first
              </span>
              {active && (
                <button type="button" className="link" onClick={clear}>
                  Clear filters
                </button>
              )}
            </>
          )}
        </p>
        <div className="sheet" aria-busy={clinics.isFetching}>
          {content}
        </div>
      </main>
      <Outlet />
    </>
  );
}

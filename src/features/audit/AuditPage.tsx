import { useSearchParams } from 'react-router';
import { useClinics } from '@/features/clinics/queries';
import { DEFAULT_FILTERS } from '@/features/clinics/filters';
import { formatDateTime } from '@/shared/lib/date';
import { Button } from '@/shared/ui/Button';
import { PageTitle } from '@/shared/ui/PageTitle';
import { EmptyState, ErrorState, LoadingState } from '@/shared/ui/states';
import { useAudit } from './queries';
import { PLATFORM_SCOPE } from './schemas';

/** Read-only log of completed console actions. The server writes every entry; this page only displays them. */
export function AuditPage() {
  const [params, setParams] = useSearchParams();
  const clinic = params.get('clinic') ?? '';
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const audit = useAudit({ clinic, page });
  const clinics = useClinics(DEFAULT_FILTERS);

  const update = (next: { clinic?: string; page?: number }) =>
    setParams(
      (current) => {
        const out = new URLSearchParams(current);
        const c = next.clinic ?? clinic;
        const p = next.page ?? 1;
        if (c) out.set('clinic', c);
        else out.delete('clinic');
        if (p > 1) out.set('page', String(p));
        else out.delete('page');
        return out;
      },
      { replace: true },
    );

  const pages = audit.data ? Math.max(1, Math.ceil(audit.data.total / audit.data.pageSize)) : 1;
  const knownClinic = clinic === '' || clinic === PLATFORM_SCOPE || clinics.data?.items.some((c) => c.id === clinic);

  return (
    <main>
      <PageTitle text="Audit log">
        <select aria-label="Filter by clinic" value={clinic} onChange={(e) => update({ clinic: e.target.value, page: 1 })}>
          <option value="">All entries</option>
          <option value={PLATFORM_SCOPE}>Platform-wide (no clinic)</option>
          {!knownClinic && <option value={clinic}>Unknown clinic ({clinic})</option>}
          {clinics.data?.items
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.city}
              </option>
            ))}
        </select>
      </PageTitle>
      <div className="sheet" aria-busy={audit.isFetching}>
        {audit.isPending && <LoadingState label="Loading audit log…" />}
        {audit.isError && <ErrorState error={audit.error} title="Could not load the audit log" onRetry={() => void audit.refetch()} />}
        {audit.data && audit.data.total === 0 && (
          <EmptyState title="No actions yet">{clinic ? 'No console actions are recorded for this filter.' : 'Completed console actions appear here.'}</EmptyState>
        )}
        {audit.data && audit.data.total > 0 && (
          <div className="scroll">
            <table className="plain">
              <caption className="sr">Audit log, newest first</caption>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Clinic</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {audit.data.items.map((e) => (
                  <tr key={e.id}>
                    <td>{formatDateTime(e.at)}</td>
                    <td>{e.actor}</td>
                    <td>{e.clinicName ?? <span className="muted">Platform-wide</span>}</td>
                    <td>{e.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {audit.data && audit.data.total > 0 && (
        <nav className="pager" aria-label="Audit log pages">
          <span role="status">
            Page {audit.data.page} of {pages} · {audit.data.total} {audit.data.total === 1 ? 'entry' : 'entries'}
          </span>
          <span className="actions">
            <Button variant="secondary" className="small" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>
              Previous
            </Button>
            <Button variant="secondary" className="small" disabled={page >= pages} onClick={() => update({ page: page + 1 })}>
              Next
            </Button>
          </span>
        </nav>
      )}
    </main>
  );
}

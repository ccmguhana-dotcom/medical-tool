import { Link, useLocation, useNavigate } from 'react-router';
import { formatDate, formatNumber, relativeDaysText } from '@/shared/lib/date';
import { Icon } from '@/shared/ui/Icon';
import type { ClinicSummary } from './schemas';
import { StatusBadge } from './StatusBadge';

export function ClinicTable({ clinics }: { clinics: ClinicSummary[] }) {
  const navigate = useNavigate();
  const { search } = useLocation();
  // Opening a clinic keeps the list filters in the URL so closing the modal returns to the same view.
  const detailPath = (id: string) => ({ pathname: `/clinics/${encodeURIComponent(id)}`, search });

  return (
    <table>
      <caption className="sr">Clinics, sorted by expiry date</caption>
      <thead>
        <tr>
          <th>Clinic</th>
          <th>Plan and duration</th>
          <th>Status</th>
          <th>Expiry and days left</th>
          <th className="num">Total users</th>
          <th>WhatsApp messages</th>
          <th>
            <span className="sr">Open</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {clinics.map((c) => {
          const pct = c.messagesIncluded > 0 ? Math.min(100, (c.messagesUsed / c.messagesIncluded) * 100) : c.messagesUsed > 0 ? 100 : 0;
          const relative = relativeDaysText(c.daysToExpiry);
          return (
            <tr key={c.id} onClick={() => navigate(detailPath(c.id))}>
              <td className="c-name">
                <Link className="name" to={detailPath(c.id)} onClick={(e) => e.stopPropagation()}>
                  {c.name}
                </Link>
                <small>{c.clinicCode}</small>
                <small>{c.city}</small>
              </td>
              <td data-label="Plan">
                {c.planName}
                <small>{c.durationMonths} months</small>
              </td>
              <td data-label="Status">
                <StatusBadge status={c.status} />
              </td>
              <td data-label="Expiry and days left">
                {formatDate(c.expiry)}
                {relative && <small>{relative}</small>}
              </td>
              <td data-label="Total users" className="num">
                {c.users}
              </td>
              <td data-label="WhatsApp messages">
                {formatNumber(c.messagesUsed)} of {formatNumber(c.messagesIncluded)}
                <span className="meter" aria-hidden="true">
                  <i style={{ width: `${pct}%` }} />
                </span>
              </td>
              <td className="go" aria-hidden="true">
                <Icon name="chevron" />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

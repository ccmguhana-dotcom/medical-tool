import { Button } from '@/shared/ui/Button';
import type { AdminConflict, DuplicateMatch } from './schemas';
import { ADMIN_ROLE_LABELS } from './schemas';
import { StatusBadge } from './StatusBadge';

/** What to do with the existing record, so an expired or suspended clinic is never registered again. */
function guidance(m: DuplicateMatch): string | null {
  if (m.status === 'Suspended') return 'This clinic is suspended. Manage it from its existing record.';
  if (m.daysToExpiry < 0) return 'This subscription has expired. Renew it or change its plan from the existing record.';
  return null;
}

interface ExistingClinicProps {
  match: DuplicateMatch;
  showAddress?: boolean;
  /** Replaces the default "View Existing Clinic" link. */
  action?: React.ReactNode;
  onOpen?: (id: string) => void;
  /** The whole result is clickable (autocomplete). The link inside stays the keyboard route. */
  rowOpens?: boolean;
}

function ExistingClinic({ match: m, showAddress, action, onOpen, rowOpens }: ExistingClinicProps) {
  const advice = guidance(m);
  return (
    <li className={rowOpens ? 'pick' : undefined} onClick={rowOpens ? () => onOpen?.(m.id) : undefined}>
      <div className="dup-head">
        <b>{m.name}</b>
        <StatusBadge status={m.status} />
      </div>
      <small>
        {m.clinicCode} · {m.city} · {m.phone}
      </small>
      {showAddress && <small>{m.address}</small>}
      {showAddress && advice && <small>{advice}</small>}
      {action ?? (
        <button type="button" className="link" aria-label={`View Existing Clinic ${m.clinicCode}`} onClick={rowOpens ? undefined : () => onOpen?.(m.id)}>
          View Existing Clinic
        </button>
      )}
    </li>
  );
}

/** Compact dropdown under the clinic name. Choosing a result opens its quick view; the form is never filled from it. */
export function NameSuggestions({ matches, onOpen }: { matches: DuplicateMatch[]; onOpen: (id: string) => void }) {
  return (
    // preventDefault keeps focus in the name field while clicking, so the list does not close first.
    <div className="suggest" role="group" aria-label="Existing clinics with a similar name" onMouseDown={(e) => e.preventDefault()}>
      <ul>
        {matches.map((m) => (
          <ExistingClinic key={m.id} match={m} onOpen={onOpen} rowOpens />
        ))}
      </ul>
    </div>
  );
}

interface ReviewProps {
  title: string;
  matches: DuplicateMatch[];
  /** False until name, city and address are filled in, so there is something to compare. */
  canConfirm: boolean;
  /** The details were edited and the new check has not returned yet. */
  stale: boolean;
  confirmed: boolean;
  onConfirm: () => void;
  onOpen: (id: string) => void;
}

export function PossibleDuplicate({ title, matches, canConfirm, stale, confirmed, onConfirm, onOpen }: ReviewProps) {
  return (
    <div className="dup" role="group" aria-label={title}>
      <b>{title}</b>
      <ul>
        {matches.map((m) => (
          <ExistingClinic key={m.id} match={m} showAddress onOpen={onOpen} />
        ))}
      </ul>
      {confirmed ? (
        <small role="status">Marked as a different clinic. This decision is recorded when the clinic is created.</small>
      ) : (
        <>
          <Button type="button" variant="secondary" className="small" disabled={!canConfirm || stale} onClick={onConfirm}>
            This is a Different Clinic
          </Button>
          {!canConfirm && <small>Enter the clinic name, city and address first, then compare.</small>}
        </>
      )}
    </div>
  );
}

export function AlreadyRegistered({ match, onOpen }: { match: DuplicateMatch; onOpen: (id: string) => void }) {
  return (
    <div className="dup" role="alert">
      <b>Clinic Already Registered</b>
      <ul>
        <ExistingClinic match={match} showAddress action={<Button type="button" onClick={() => onOpen(match.id)}>Open Existing Clinic</Button>} />
      </ul>
    </div>
  );
}

export function AccountConflict({ conflicts, what }: { conflicts: AdminConflict[]; what: 'email address' | 'mobile number' }) {
  return (
    <div className="dup" role="group" aria-label={`Account already uses this ${what}`}>
      <b>Account already uses this {what}</b>
      {conflicts.map((c) => (
        <small key={c.clinicId}>
          {c.clinicName} ({c.clinicCode}) · role: {ADMIN_ROLE_LABELS[c.role]}
        </small>
      ))}
      <small>Needs review: one person managing several clinics is not supported yet. Use a different {what}.</small>
    </div>
  );
}

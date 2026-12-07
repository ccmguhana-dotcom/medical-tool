import { Link } from 'react-router';
import { PageTitle } from './PageTitle';

/** Honest placeholder: says what is missing and offers no action that pretends to work. */
export function NotImplementedPage({ title, phase, details, backTo }: { title: string; phase: string; details: string; backTo: { to: string; label: string } }) {
  return (
    <main>
      <Link className="link" to={backTo.to}>
        ← {backTo.label}
      </Link>
      <PageTitle text={title} />
      <div className="sheet" style={{ padding: '8px 24px 24px' }}>
        <p className="warn" role="note">
          <strong>Not implemented yet.</strong> {details} Planned for {phase}.
        </p>
        <p className="muted">Nothing on this screen saves or sends data.</p>
      </div>
    </main>
  );
}

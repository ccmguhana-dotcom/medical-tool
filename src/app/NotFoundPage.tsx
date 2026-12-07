import { Link } from 'react-router';
import { usePageTitle } from '@/shared/lib/usePageTitle';

export function NotFoundPage() {
  usePageTitle('Page not found');
  return (
    <main className="narrow">
      <h1>Page not found</h1>
      <p className="muted">This address does not exist in the Platform Console.</p>
      <p>
        <Link className="link" to="/clinics">
          Go to Clinics
        </Link>
      </p>
    </main>
  );
}

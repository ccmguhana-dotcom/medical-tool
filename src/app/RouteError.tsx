import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

/** Router-level error boundary: rendering bugs and bad responses land here instead of a blank page. */
export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="narrow">
      <h1>{notFound ? 'Page not found' : 'Something went wrong'}</h1>
      <p className="muted">{notFound ? 'This address does not exist in the Platform Console.' : 'The page failed to display. Reload, or go back to the clinics list.'}</p>
      <p>
        <Link className="link" to="/clinics">
          Go to Clinics
        </Link>
      </p>
    </main>
  );
}

import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { EmptyState } from './EmptyState.jsx';
import { PageSpinner } from './Spinner.jsx';

/** Shown when GET /api/auth/me could not be asked at all, e.g. the API is not running. */
function SessionCheckFailed({ error, retry }) {
  return (
    <div className="container">
      <EmptyState
        title="We couldn't reach FairShare"
        action={
          <button type="button" className="btn btn-primary" onClick={() => retry()}>
            Try again
          </button>
        }
        headingLevel={1}
      >
        <p>{error?.message ?? 'Please check your connection and try again.'}</p>
      </EmptyState>
    </div>
  );
}

/** Only for signed-in users; everyone else goes to /login and comes back here afterwards. */
export function ProtectedRoute({ children }) {
  const { user, status, error, retry } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <PageSpinner label="Checking your session" />;
  if (status === 'error') return <SessionCheckFailed error={error} retry={retry} />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children ?? <Outlet />;
}

/** Where to go after signing in: back to the page that sent the user to /login, or the dashboard. */
function returnPath(location) {
  const from = location.state?.from;
  if (!from?.pathname || from.pathname === '/login' || from.pathname === '/register') return '/';
  return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`;
}

/** Only for signed-out users (login, register). Signing in here sends the user on to returnPath. */
export function PublicOnlyRoute({ children }) {
  const { user, status, error, retry } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <PageSpinner label="Checking your session" />;
  if (status === 'error') return <SessionCheckFailed error={error} retry={retry} />;
  if (user) return <Navigate to={returnPath(location)} replace />;
  return children ?? <Outlet />;
}

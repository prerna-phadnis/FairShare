import { Link } from 'react-router';
import { EmptyState } from '../components/EmptyState.jsx';
import { CompassIcon } from '../components/Icons.jsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';

export default function NotFound() {
  useDocumentTitle('Page not found');

  // "/" is the dashboard when signed in and redirects to /login otherwise, so one link fits both.
  return (
    <div className="container">
      <EmptyState
        icon={<CompassIcon />}
        title="Page not found"
        headingLevel={1}
        action={
          <Link to="/" className="btn btn-primary">
            Go to the home page
          </Link>
        }
      >
        <p>The page you're looking for doesn't exist or may have moved.</p>
      </EmptyState>
    </div>
  );
}

import { useState } from 'react';
import { Link, NavLink } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { LogoMark } from './Icons.jsx';
import { Spinner } from './Spinner.jsx';
import { useToast } from './Toasts.jsx';
import './Navbar.css';

const initialsOf = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

export function Navbar() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      toast.success('You have been logged out');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="navbar">
      <nav className="navbar-inner container" aria-label="Main">
        {/* The label keeps the link named on narrow screens, where the word "FairShare" is hidden. */}
        <Link to="/" className="navbar-brand" aria-label="FairShare home">
          <LogoMark />
          <span>FairShare</span>
        </Link>

        {user ? (
          <div className="navbar-user">
            <span className="navbar-avatar" aria-hidden="true">
              {initialsOf(user.name)}
            </span>
            <span className="navbar-name" title={user.name}>
              <span className="visually-hidden">Signed in as </span>
              {user.name}
            </span>
            <button type="button" className="btn btn-secondary" onClick={handleLogout} disabled={loggingOut}>
              {loggingOut && <Spinner size="sm" label={null} />}
              {loggingOut ? 'Logging out…' : 'Log out'}
            </button>
          </div>
        ) : (
          <div className="navbar-links">
            <NavLink to="/login" className="btn btn-ghost">
              Log in
            </NavLink>
            <NavLink to="/register" className="btn btn-primary">
              Sign up
            </NavLink>
          </div>
        )}
      </nav>
    </header>
  );
}

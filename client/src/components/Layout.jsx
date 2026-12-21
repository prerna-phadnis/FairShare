import { Outlet } from 'react-router';
import { Navbar } from './Navbar.jsx';
import './Layout.css';

/** The page frame: a skip link, the navbar and the routed page. */
export function Layout() {
  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Navbar />
      <main id="main" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}

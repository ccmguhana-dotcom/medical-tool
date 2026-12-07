import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAuth } from '@/features/auth/authContext';
import { MockBanner } from '@/shared/ui/MockBanner';
import { getEnv } from './env';

const TABS = [
  { to: '/clinics', label: 'Clinics' },
  { to: '/plans', label: 'Plans' },
  { to: '/audit', label: 'Audit log' },
] as const;

export function ConsoleLayout() {
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } catch {
      setSigningOut(false);
      notifications.show({ message: 'Could not sign out. Check your connection and try again.', autoClose: 4500 });
    }
  };

  return (
    <>
      <a className="skip" href="#main">
        Skip to main content
      </a>
      <MockBanner />
      <header className="top">
        <div className="top-in">
          <span className="brand">Platform Console</span>
          <nav aria-label="Main">
            {TABS.map((tab) => (
              <NavLink key={tab.to} to={tab.to} className="tab">
                {tab.label}
              </NavLink>
            ))}
          </nav>
          <span className="who">
            <span title={user?.email}>{user?.name}</span>
            <button type="button" className="link" onClick={signOut} disabled={signingOut}>
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </span>
        </div>
      </header>
      <div id="main" tabIndex={-1}>
        <Outlet />
      </div>
      <footer>
        {getEnv().apiMode === 'mock' ? 'Development mock API with fictional sample data.' : ''}
        The console shows clinic-level information only, never patient records.
      </footer>
    </>
  );
}

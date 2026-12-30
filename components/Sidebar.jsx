'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import PhoneTabs from './PhoneTabs';
import ThemeToggle from './ThemeToggle';

function LogoMark({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className="mark">
      <rect x="3" y="14" width="26" height="9" rx="2.5" fill="#3d9140" />
      <rect x="3" y="9" width="26" height="9" rx="2.5" fill="#4caf50" />
      <rect x="3" y="4" width="26" height="9" rx="2.5" fill="#6cc24a" />
      <circle cx="16" cy="8.5" r="2.6" fill="#fff" opacity="0.9" />
    </svg>
  );
}

const ICONS = {
  budget: <path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M8 4v16" />,
  upcoming: <path d="M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4M12 13v3l2 1" />,
  goals: <path d="M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l8-8M16 4h4v4" />,
  accounts: <path d="M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18" />,
  cashflow: <path d="M3 17l5-5 4 4 8-9M14 7h6v6" />,
  settings: <path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4" />,
  collapse: <path d="M15 6l-6 6 6 6" />,
};

const Icon = ({ name }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

const NAV = [
  ['budget', 'Budget'],
  ['upcoming', 'Upcoming'],
  ['goals', 'Goals'],
  ['accounts', 'Accounts'],
  ['cashflow', 'Cashflow'],
  ['settings', 'Settings'],
];

export default function Sidebar({ active, email, onSignOut }) {
  const [collapsed, setCollapsed] = useState(false);
  const initials = (email || '?').slice(0, 2).toUpperCase();

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem('zb-sidebar') === 'collapsed');
    } catch (e) {}
  }, []);

  const toggle = () => {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem('zb-sidebar', collapsed ? 'open' : 'collapsed');
    } catch (e) {}
  };

  return (
    <>
    <PhoneTabs active={active} />
    <aside className={`sidebar${collapsed ? ' collapsed' : ''}`}>
      <div className="sidebar-logo">
        <LogoMark />
        <span className="wordmark">Zero Budget</span>
      </div>

      <nav className="nav">
        {NAV.map(([id, label]) => (
          <Link key={id} href={`/${id}`} title={label} className={`nav-item ${active === id ? 'active' : ''}`}>
            <Icon name={id} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>

      <button type="button" className="sidebar-collapse" onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
        <Icon name="collapse" />
      </button>

      <div className="sidebar-theme">
        <ThemeToggle />
      </div>

      <div className="sidebar-foot">
        <div className="avatar">{initials}</div>
        <div className="who">
          <div className="email" title={email}>{email}</div>
          <button className="signout" onClick={onSignOut}>Sign out</button>
        </div>
      </div>
    </aside>
    </>
  );
}

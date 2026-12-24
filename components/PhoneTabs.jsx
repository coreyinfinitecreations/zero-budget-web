import Link from 'next/link';

const TABS = [
  ['today', 'Today', '/budget?view=today', <path key="p" d="M3 11 12 3l9 8v10h-6v-6H9v6H3z" />],
  ['budget', 'Budget', '/budget', <path key="p" d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5" />],
  ['transactions', 'Transactions', '/budget?view=transactions', <path key="p" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5" />],
  ['accounts', 'Accounts', '/accounts', <path key="p" d="M3 10l9-6 9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 20h18" />],
  ['insights', 'Insights', '/budget?view=insights', <path key="p" d="M5 20v-7M12 20V5M19 20v-10" />],
];

// Bottom tab bar, shown instead of the sidebar on phones.
export default function PhoneTabs({ active }) {
  return (
    <nav className="zp-tabs">
      {TABS.map(([id, label, href, icon]) => (
        <Link key={id} href={href} className={active === id ? 'on' : ''}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}

'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Confirm } from '../../components/Modal';
import Sidebar from '../../components/Sidebar';
import PeopleSettings from '../../components/PeopleSettings';
import PasskeySettings from '../../components/PasskeySettings';
import ThemeToggle from '../../components/ThemeToggle';
import TopLoadingBar from '../../components/TopLoadingBar';
import { getMonthKey } from '../../lib/budget';
import { budgetCsv, downloadCsv } from '../../lib/exportCsv';
import { useBank } from '../../lib/useBank';
import { CONFLICT_TEXT, useBudgetDoc } from '../../lib/useBudgetDoc';

function Section({ title, children }) {
  return (
    <section className="zb-group">
      <header className="zb-group-head"><div className="zb-group-name"><span>{title}</span></div></header>
      <div className="zb-group-body">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const { doc, setDoc, ready, email, loadError, saveState, signOut, deleteAccount } = useBudgetDoc();
  const [confirming, setConfirming] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const bank = useBank();
  const month = getMonthKey(new Date());
  const set = (field, value) => setDoc((prev) => ({ ...prev, [field]: value }));
  const banks = bank.accounts.length;

  return (
    <div className="app-shell">
      <Sidebar active="settings" email={email} onSignOut={signOut} />
      <main className="main zb-main">
        {!ready ? (
          <TopLoadingBar />
        ) : (
          <div className="zb-page">
            <div className="zb-pagehead">
              <h1><strong>Settings</strong></h1>
              <em>{saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Couldn’t save' : saveState === 'conflict' ? CONFLICT_TEXT : ''}</em>
            </div>
            {loadError && <div className="zb-card zb-pad">We couldn’t load your settings: {loadError}</div>}

            <Section title="Profile">
              <label className="zb-setting">
                <span>Name</span>
                <input className="zb-field" placeholder="Your name" disabled={!!loadError} value={doc.userName || ''} onChange={(e) => set('userName', e.target.value)} />
              </label>
              <div className="zb-setting"><span>Email</span><b>{email}</b></div>
            </Section>

            <PeopleSettings />

            <Section title="Preferences">
              <label className="zb-setting">
                <span>Show percentages of income</span>
                <input type="checkbox" disabled={!!loadError} checked={doc.showPercentages !== false} onChange={(e) => set('showPercentages', e.target.checked)} />
              </label>
              <label className="zb-setting">
                <span>Auto-assign transactions<small>Puts new bank transactions on the budget item you last used for that vendor.</small></span>
                <input type="checkbox" disabled={!!loadError} checked={!!doc.autoAssignEnabled} onChange={(e) => set('autoAssignEnabled', e.target.checked)} />
              </label>
              <div className="zb-setting"><span>Appearance</span><ThemeToggle /></div>
            </Section>

            <Section title="Data">
              <div className="zb-setting">
                <span>Connected banks</span>
                <Link className="zb-link" href="/accounts">{bank.loading ? 'Manage' : `${banks} connected · Manage`}</Link>
              </div>
              <div className="zb-setting">
                <span>This month’s budget</span>
                <button type="button" className="zb-link" disabled={!doc.budgets?.[month]} onClick={() => downloadCsv(`zero-budget-${month}.csv`, budgetCsv(doc, month, bank.plaidTxns))}>Download CSV</button>
              </div>
            </Section>

            <Section title="Passkeys">
              <PasskeySettings />
            </Section>

            <Section title="Account">
              <div className="zb-setting">
                <Link className="zb-link" href="/privacy">Privacy policy</Link>
                <button type="button" className="zb-link danger" onClick={signOut}>Sign out</button>
              </div>
              <div className="zb-setting">
                <span>{deleteError || 'Permanently delete your account and its data.'}</span>
                <button type="button" className="zb-link danger" onClick={() => setConfirming(true)}>Delete account</button>
              </div>
            </Section>
            {confirming && (
              <Confirm
                title="Delete account?"
                message="This permanently deletes your sign-in. If you own this budget, it also deletes the budget, your bank connections and the sign-ins of anyone you added. It can’t be undone."
                confirmLabel="Delete account"
                onConfirm={() => {
                  setDeleteError('');
                  deleteAccount().catch((e) => setDeleteError(e.message));
                }}
                onClose={() => setConfirming(false)}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}

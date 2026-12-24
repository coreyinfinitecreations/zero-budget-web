'use client';

import { useState } from 'react';
import Sidebar from '../../components/Sidebar';
import TopLoadingBar from '../../components/TopLoadingBar';
import Modal, { Confirm } from '../../components/Modal';
import { formatMoneyCents, roundMoney, sanitizeMoneyDraft } from '../../lib/budget';
import { CONFLICT_TEXT, useBudgetDoc } from '../../lib/useBudgetDoc';

export default function GoalsPage() {
  const { doc, setDoc, ready, email, loadError, saveState, signOut } = useBudgetDoc();
  const [form, setForm] = useState(null); // { id?, name, target, saved }
  const [amounts, setAmounts] = useState({});
  const [confirm, setConfirm] = useState(null);
  const goals = doc.goals || [];
  const totalSaved = goals.reduce((s, g) => s + (Number(g.saved) || 0), 0);

  const setGoals = (fn) => setDoc((prev) => ({ ...prev, goals: fn(prev.goals || []) }));

  const submit = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    const target = roundMoney(Number(form.target) || 0);
    if (!name || target <= 0) return;
    const fields = { name, target, saved: roundMoney(Number(form.saved) || 0) };
    setGoals((list) =>
      form.id ? list.map((g) => (g.id === form.id ? { ...g, ...fields } : g)) : [...list, { id: Date.now(), ...fields }]
    );
    setForm(null);
  };

  const move = (id, sign) => {
    const amount = Number(amounts[id]) || 0;
    if (amount <= 0) return;
    setGoals((list) =>
      list.map((g) => (g.id === id ? { ...g, saved: Math.max(0, roundMoney((Number(g.saved) || 0) + sign * amount)) } : g))
    );
    setAmounts((a) => ({ ...a, [id]: '' }));
  };

  return (
    <div className="app-shell">
      <Sidebar active="goals" email={email} onSignOut={signOut} />
      <main className="main zb-main">
        {!ready ? (
          <TopLoadingBar />
        ) : (
          <div className="zb-page">
            <div className="zb-pagehead">
              <h1><strong>Goals</strong></h1>
              {!loadError && (
                <button type="button" className="zb-btn" onClick={() => setForm({ name: '', target: '', saved: '' })}>
                  ⊕ Add Goal
                </button>
              )}
            </div>
            {loadError ? (
              <div className="zb-card zb-pad">We couldn’t load your goals: {loadError}</div>
            ) : (
              <>
                <div className="zb-left">
                  <span><b className="pos">{formatMoneyCents(totalSaved)}</b> saved toward your goals</span>
                  <em>{saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Couldn’t save' : saveState === 'conflict' ? CONFLICT_TEXT : ''}</em>
                </div>
                {goals.length === 0 && (
                  <div className="zb-card zb-pad">
                    <h2>Pick a focus goal</h2>
                    <p>Add something you’re saving for, like a starter emergency fund, and track your progress here.</p>
                  </div>
                )}
                {goals.map((g) => {
                  const saved = Number(g.saved) || 0;
                  const target = Number(g.target) || 0;
                  const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
                  return (
                    <section className="zb-group" key={g.id}>
                      <header className="zb-group-head">
                        <div className="zb-group-name"><span>{g.name}</span></div>
                        <span className="zb-col"><b>{formatMoneyCents(target)}</b>Goal</span>
                        <span className="zb-col"><b>{formatMoneyCents(Math.max(0, target - saved))}</b>To go</span>
                      </header>
                      <div className="zb-group-body zb-pad">
                        <div className="zb-goal-line">
                          <span>{formatMoneyCents(saved)} saved</span>
                          <span>{Math.floor(pct)}%{pct >= 100 ? ' 🎉' : ''}</span>
                        </div>
                        <div className="zb-bar big"><i style={{ width: `${pct}%` }} /></div>
                        <div className="zb-row">
                          <input className="zb-field" type="text" inputMode="decimal" placeholder="$0.00" aria-label={`Amount for ${g.name}`} value={amounts[g.id] || ''} onChange={(e) => setAmounts((a) => ({ ...a, [g.id]: sanitizeMoneyDraft(e.target.value) }))} />
                          <button type="button" className="zb-btn" onClick={() => move(g.id, 1)}>Add</button>
                          <button type="button" className="zb-btn ghost" onClick={() => move(g.id, -1)}>Withdraw</button>
                        </div>
                      </div>
                      <footer className="zb-group-foot plain">
                        <button type="button" className="zb-link" onClick={() => setForm({ id: g.id, name: g.name, target: String(target), saved: String(saved) })}>Edit goal</button>
                        <button type="button" className="zb-link danger" onClick={() => setConfirm({ title: 'Delete goal?', message: `“${g.name}” will be removed.`, confirmLabel: 'Delete', onConfirm: () => setGoals((list) => list.filter((x) => x.id !== g.id)) })}>Delete</button>
                      </footer>
                    </section>
                  );
                })}
              </>
            )}
          </div>
        )}
      </main>

      {form && (
        <Modal title={form.id ? 'Edit Goal' : 'Add Goal'} onClose={() => setForm(null)}>
          <form onSubmit={submit}>
            <div className="zb-modal-body">
              <input className="zb-field" autoFocus placeholder="Goal name" aria-label="Goal name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className="zb-field" inputMode="decimal" placeholder="Target amount" aria-label="Target amount" value={form.target} onChange={(e) => setForm({ ...form, target: sanitizeMoneyDraft(e.target.value) })} />
              <input className="zb-field" inputMode="decimal" placeholder="Already saved" aria-label="Already saved" value={form.saved} onChange={(e) => setForm({ ...form, saved: sanitizeMoneyDraft(e.target.value) })} />
            </div>
            <div className="zb-modal-foot">
              <span />
              <button type="button" className="zb-link" onClick={() => setForm(null)}>Cancel</button>
              <button type="submit" className="zb-btn">Save</button>
            </div>
          </form>
        </Modal>
      )}
      {confirm && <Confirm {...confirm} onClose={() => setConfirm(null)} />}
    </div>
  );
}

'use client';

import { useState } from 'react';
import Sidebar from '../../components/Sidebar';
import TopLoadingBar from '../../components/TopLoadingBar';
import Modal, { Confirm } from '../../components/Modal';
import { formatMoneyCents, formatMonthLabel, getMonthKey, newId, roundMoney, sanitizeMoneyDraft } from '../../lib/budget';
import { dayLabel, daysUntil, groupUpcoming, monthlySetAside, todayIso, whenLabel } from '../../lib/upcoming';
import { CONFLICT_TEXT, useBudgetDoc } from '../../lib/useBudgetDoc';

const BLANK = { name: '', amount: '', date: '', who: '', saved: '', flexible: false, details: '' };

export default function UpcomingPage() {
  const { doc, setDoc, ready, email, loadError, saveState, signOut } = useBudgetDoc();
  const [form, setForm] = useState(null); // BLANK shape, plus id when editing
  const [drafts, setDrafts] = useState({}); // unsent note text, by expense id
  const [confirm, setConfirm] = useState(null);

  const today = todayIso();
  const list = doc.upcoming || [];
  const { groups, done } = groupUpcoming(list, today);
  const open = list.filter((x) => !x.done);
  const total = open.reduce((s, x) => s + x.amount, 0);
  const soon = open.filter((x) => daysUntil(x.date, today) <= 30).reduce((s, x) => s + x.amount, 0);
  const people = [...new Set(list.map((x) => x.who).filter(Boolean))].sort();

  const setList = (fn) => setDoc((prev) => ({ ...prev, upcoming: fn(prev.upcoming || []) }));
  const patch = (id, fn) => setList((items) => items.map((x) => (x.id === id ? { ...x, ...fn(x) } : x)));

  const edit = (x) =>
    setForm({
      ...BLANK,
      ...x,
      amount: x.amount ? String(x.amount) : '',
      saved: x.saved ? String(x.saved) : '',
    });

  const submit = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name || !form.date) return;
    const fields = {
      name,
      date: form.date,
      amount: roundMoney(Number(form.amount) || 0),
      saved: roundMoney(Number(form.saved) || 0),
      who: form.who.trim(),
      flexible: form.flexible,
      details: form.details.trim(),
    };
    if (form.id) patch(form.id, () => fields);
    else setList((items) => [...items, { id: newId('upcoming'), ...fields, done: false, notes: [] }]);
    setForm(null);
  };

  const addNote = (e, id) => {
    e.preventDefault();
    const text = (drafts[id] || '').trim();
    if (!text) return;
    const note = { id: newId('note'), by: email, at: new Date().toISOString(), text };
    patch(id, (x) => ({ notes: [...(x.notes || []), note] }));
    setDrafts((d) => ({ ...d, [id]: '' }));
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const setMoney = (key) => (e) => setForm({ ...form, [key]: sanitizeMoneyDraft(e.target.value) });

  const card = (x) => {
    const days = daysUntil(x.date, today);
    const monthly = monthlySetAside(x, today);
    return (
      <article className={`zb-card zb-up${x.done ? ' done' : ''}`} key={x.id}>
        <div className="zb-up-head">
          <input
            type="checkbox"
            checked={!!x.done}
            aria-label={`Mark ${x.name} as done`}
            onChange={(e) => {
              const checked = e.target.checked;
              patch(x.id, () => ({ done: checked }));
            }}
          />
          <div className="zb-up-title">
            <h3>{x.name}</h3>
            <p>
              {dayLabel(x.date)}
              {!x.done && <span className={days < 0 ? 'late' : days <= 14 ? 'soon' : ''}> · {whenLabel(days)}</span>}
            </p>
          </div>
          <b className="zb-up-amount">{x.amount ? formatMoneyCents(x.amount) : 'Cost unknown'}</b>
        </div>

        <div className="zb-up-tags">
          {x.who && <span>For {x.who}</span>}
          <span>{x.flexible ? 'Can wait' : 'Needs to happen'}</span>
          {x.saved > 0 && <span className="good">{formatMoneyCents(x.saved)} set aside</span>}
        </div>

        {x.details && <p className="zb-up-details">{x.details}</p>}
        {!x.done && x.amount > 0 && (
          <p className="zb-muted">
            {monthly.left === 0
              ? 'Fully set aside.'
              : monthly.months <= 1
                ? `${formatMoneyCents(monthly.left)} still to set aside.`
                : `Set aside ${formatMoneyCents(monthly.perMonth)} a month to be ready.`}
          </p>
        )}

        <div className="zb-up-notes">
          {(x.notes || []).map((n) => (
            <div className="zb-up-note" key={n.id}>
              <small>
                <b title={n.by}>{n.by === email ? 'You' : (n.by || '').split('@')[0]}</b>
                {' · '}
                {new Date(n.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              </small>
              <span>{n.text}</span>
              <button type="button" className="zb-icon" aria-label="Delete note" onClick={() => setConfirm({ title: 'Delete note?', message: n.text, confirmLabel: 'Delete', onConfirm: () => patch(x.id, (item) => ({ notes: item.notes.filter((m) => m.id !== n.id) })) })}>
                ×
              </button>
            </div>
          ))}
          <form className="zb-up-add" onSubmit={(e) => addNote(e, x.id)}>
            <input className="zb-field" placeholder="Add a note for the household" aria-label={`Add a note to ${x.name}`} value={drafts[x.id] || ''} onChange={(e) => setDrafts((d) => ({ ...d, [x.id]: e.target.value }))} />
            <button type="submit" className="zb-link" disabled={!(drafts[x.id] || '').trim()}>Post</button>
          </form>
        </div>

        <div className="zb-up-actions">
          <button type="button" className="zb-link" onClick={() => edit(x)}>Edit</button>
          <button type="button" className="zb-link danger" onClick={() => setConfirm({ title: 'Delete expense?', message: `${x.name} and its notes will be removed for everyone on this account.`, confirmLabel: 'Delete', onConfirm: () => setList((items) => items.filter((i) => i.id !== x.id)) })}>
            Delete
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="app-shell">
      <Sidebar active="upcoming" email={email} onSignOut={signOut} />
      <main className="main zb-main">
        {!ready ? (
          <TopLoadingBar />
        ) : (
          <div className="zb-page">
            <div className="zb-pagehead">
              <h1><strong>Upcoming</strong></h1>
              {!loadError && (
                <button type="button" className="zb-btn" onClick={() => setForm(BLANK)}>
                  ⊕ Add Expense
                </button>
              )}
            </div>
            {loadError ? (
              <div className="zb-card zb-pad">We couldn’t load your upcoming expenses: {loadError}</div>
            ) : (
              <>
                <div className="zb-up-summary zb-card">
                  <span><b>{formatMoneyCents(soon)}</b>Due in 30 days or overdue</span>
                  <span><b>{formatMoneyCents(total)}</b>All upcoming</span>
                  <em>{saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Couldn’t save' : saveState === 'conflict' ? CONFLICT_TEXT : ''}</em>
                </div>
                {open.length === 0 && (
                  <div className="zb-card zb-pad">
                    <h2>Nothing coming up</h2>
                    <p>Add expenses your household should think about, like a dentist visit, car tires or school fees.</p>
                  </div>
                )}
                {groups.map((g) => (
                  <section key={g.key}>
                    <h2 className="zb-up-month">
                      {g.key === 'overdue' ? 'Past the planned date' : formatMonthLabel(g.key)}
                      <span>{formatMoneyCents(g.total)}</span>
                    </h2>
                    {g.items.map(card)}
                  </section>
                ))}
                {done.length > 0 && (
                  <details className="zb-up-done">
                    <summary>Done ({done.length})</summary>
                    {done.map(card)}
                  </details>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {form && (
        <Modal title={form.id ? 'Edit expense' : 'Add upcoming expense'} onClose={() => setForm(null)}>
          <form onSubmit={submit}>
            <div className="zb-modal-body zb-up-form">
              <label>
                What is it?
                <input className="zb-field" autoFocus required placeholder="Dentist procedure" value={form.name} onChange={set('name')} />
              </label>
              <div className="zb-up-pair">
                <label>
                  Planned date
                  <input className="zb-field" type="date" required value={form.date} onChange={set('date')} />
                </label>
                <label>
                  Expected cost
                  <input className="zb-field" inputMode="decimal" placeholder="Leave blank if unsure" value={form.amount} onChange={setMoney('amount')} />
                </label>
              </div>
              <div className="zb-up-pair">
                <label>
                  Who is it for?
                  <input className="zb-field" list="up-people" placeholder="Optional" value={form.who} onChange={set('who')} />
                  <datalist id="up-people">
                    {people.map((p) => <option key={p} value={p} />)}
                  </datalist>
                </label>
                <label>
                  Already set aside
                  <input className="zb-field" inputMode="decimal" placeholder="Optional" value={form.saved} onChange={setMoney('saved')} />
                </label>
              </div>
              <label>
                How flexible is the date?
                <select className="zb-field" value={form.flexible ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, flexible: e.target.value === 'yes' })}>
                  <option value="no">Needs to happen</option>
                  <option value="yes">Can wait</option>
                </select>
              </label>
              <label>
                Details
                <textarea className="zb-field" rows={3} placeholder="Provider, phone number, insurance, quote…" value={form.details} onChange={set('details')} />
              </label>
              {form.date && form.date < today && !form.id && <p className="zb-muted">That date has already passed.</p>}
              {form.date && !form.id && getMonthKey(new Date()) === form.date.slice(0, 7) && <p className="zb-muted">This is due this month, so consider adding it to this month’s budget too.</p>}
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

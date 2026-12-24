'use client';

import { useEffect, useState } from 'react';
import { usersApi } from '../lib/api';
import Modal, { Confirm } from './Modal';

const BLANK = { name: '', email: '', password: '' };

// The owner adds people who sign in with their own email and see this same account.
export default function PeopleSettings() {
  const [people, setPeople] = useState(null); // { canManage, users }
  const [form, setForm] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = () => usersApi.list().then(setPeople).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await load();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => usersApi.add(form))) setForm(null);
  };
  const field = (key, props) => (
    <input className="zb-field" required value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
  );

  if (people && !people.canManage) return null;
  return (
    <section className="zb-group">
      <header className="zb-group-head"><div className="zb-group-name"><span>People</span></div></header>
      <div className="zb-group-body">
        {people?.users.map((u) => (
          <div className="zb-setting" key={u.id}>
            <span>{u.name} · {u.email}</span>
            <button type="button" className="zb-link danger" disabled={busy} onClick={() => setRemoving(u)}>Remove</button>
          </div>
        ))}
        <div className="zb-setting">
          <span>{(!form && error) || 'People you add can see and change everything in this account.'}</span>
          <button type="button" className="zb-link" disabled={!people} onClick={() => { setError(''); setForm(BLANK); }}>Add a person</button>
        </div>
      </div>

      {form && (
        <Modal title="Add a person" onClose={() => setForm(null)}>
          <form onSubmit={submit}>
            <div className="zb-modal-body">
              {field('name', { autoFocus: true, placeholder: 'Name', 'aria-label': 'Name', autoComplete: 'off' })}
              {field('email', { type: 'email', placeholder: 'Email address', 'aria-label': 'Email address', autoComplete: 'off' })}
              {field('password', { type: 'password', placeholder: 'Password (8 or more characters)', 'aria-label': 'Password', autoComplete: 'new-password', minLength: 8 })}
              {error && <p className="error">{error}</p>}
            </div>
            <div className="zb-modal-foot">
              <span />
              <button type="button" className="zb-link" onClick={() => setForm(null)}>Cancel</button>
              <button type="submit" className="zb-btn" disabled={busy}>{busy ? 'Adding…' : 'Add'}</button>
            </div>
          </form>
        </Modal>
      )}
      {removing && (
        <Confirm
          title="Remove person?"
          message={`${removing.name || removing.email} won’t be able to sign in any more. Your budget stays as it is.`}
          confirmLabel="Remove"
          onConfirm={() => run(() => usersApi.remove(removing.id))}
          onClose={() => setRemoving(null)}
        />
      )}
    </section>
  );
}

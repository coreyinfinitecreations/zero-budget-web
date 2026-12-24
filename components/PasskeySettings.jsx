'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

// Add and remove the passkeys that can sign in to this account.
export default function PasskeySettings() {
  const [keys, setKeys] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    const { data, error: err } = await supabase.auth.passkey.list();
    if (err) setError(err.message);
    else setKeys(data || []);
  };
  useEffect(() => {
    load();
  }, []);

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      const { error: err } = await fn();
      if (err) throw err;
      await load();
    } catch (err) {
      setError(err.message || 'That didn’t work.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {keys.map((k) => (
        <div className="zb-setting" key={k.id}>
          <span>{k.friendly_name || 'Passkey'} · added {new Date(k.created_at).toLocaleDateString('en-US')}</span>
          <button type="button" className="zb-link danger" disabled={busy} onClick={() => window.confirm('Remove this passkey?') && run(() => supabase.auth.passkey.delete({ passkeyId: k.id }))}>
            Remove
          </button>
        </div>
      ))}
      <div className="zb-setting">
        <span>{error || 'Sign in with Face ID, Touch ID or your device lock.'}</span>
        <button type="button" className="zb-link" disabled={busy} onClick={() => run(() => supabase.auth.registerPasskey())}>
          Add a passkey
        </button>
      </div>
    </>
  );
}

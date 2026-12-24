'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from './supabase';
import { stateApi } from './api';
import { normalizeBudgets, reconcileTransactions } from './budget';

const EMPTY = { budgets: {}, goals: [], transactions: [], assignedPlaidTxIds: [], vendorMemory: {}, txMeta: {} };

// Saves still on the wire, so the next page doesn't load stale data.
let inflight = Promise.resolve();

// Auth check + the per-user document, saved back (debounced) when it changes.
export function useBudgetDoc() {
  const router = useRouter();
  const [doc, setDoc] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [loadError, setLoadError] = useState('');
  const [saveState, setSaveState] = useState('saved');
  const savedRef = useRef(null); // last document known to match the server
  const latestRef = useRef(null);
  const timerRef = useRef(null);

  const flush = useCallback(() => {
    clearTimeout(timerRef.current);
    const next = latestRef.current;
    if (!next || next === savedRef.current) return;
    savedRef.current = next;
    inflight = inflight
      .then(() => stateApi.save(next))
      .then(() => setSaveState('saved'))
      .catch(() => {
        savedRef.current = null;
        setSaveState('error');
      });
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.replace('/login');
        return;
      }
      if (!active) return;
      setEmail(data.session.user?.email || '');
      try {
        await inflight;
        const { data: remote } = await stateApi.get();
        if (!active) return;
        const budgets = normalizeBudgets(remote?.budgets || {});
        const loaded = {
          ...EMPTY,
          ...remote, // keep fields this version doesn't know about
          budgets,
          transactions: reconcileTransactions(budgets, remote?.transactions || []),
        };
        savedRef.current = loaded;
        setDoc(loaded);
      } catch (e) {
        // Never save over data we couldn't read.
        if (active) setLoadError(e.message);
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!savedRef.current || doc === savedRef.current) return undefined;
    latestRef.current = doc;
    setSaveState('saving');
    timerRef.current = setTimeout(flush, 800);
    return () => clearTimeout(timerRef.current);
  }, [doc, flush]);

  // Don't lose an edit made just before switching pages or closing the tab.
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  const signOut = useCallback(async () => {
    flush();
    await inflight;
    await supabase.auth.signOut();
    router.replace('/login');
  }, [flush, router]);

  return { doc, setDoc, ready, email, loadError, saveState, signOut };
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from './supabase';
import { meApi, stateApi } from './api';
import { normalizeBudgets, reconcileTransactions } from './budget';

const EMPTY = { budgets: {}, goals: [], transactions: [], assignedPlaidTxIds: [], vendorMemory: {}, txMeta: {} };

export const CONFLICT_TEXT = 'Changed on another device. Showing the latest, so check your last edit.';

// Saves still on the wire, so the next page doesn't load stale data.
let inflight = Promise.resolve();
// When the server's copy was last changed, so a save can't overwrite someone else's.
let version = null;
// Goes up on every load, so saves queued before a reload are dropped.
let generation = 0;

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
    const mine = generation;
    inflight = inflight
      .then(() => (mine === generation ? stateApi.save(next, version) : null))
      .then((res) => {
        if (!res) return;
        version = res.updatedAt || null;
        setSaveState('saved');
      })
      .catch(async (e) => {
        if (e.status === 409) {
          try {
            await loadRef.current();
            setSaveState('conflict');
            return;
          } catch {
            // fall through: couldn't load the newer copy either
          }
        }
        savedRef.current = null;
        setSaveState('error');
      });
  }, []);

  // Replace what's on screen with the server's copy.
  const loadRef = useRef(null);
  loadRef.current = async (isActive = () => true) => {
    const { data: remote, updatedAt } = await stateApi.get();
    if (!isActive()) return;
    version = updatedAt || null;
    generation += 1;
    const budgets = normalizeBudgets(remote?.budgets || {});
    const loaded = {
      ...EMPTY,
      ...remote, // keep fields this version doesn't know about
      budgets,
      transactions: reconcileTransactions(budgets, remote?.transactions || []),
    };
    clearTimeout(timerRef.current);
    savedRef.current = loaded;
    latestRef.current = loaded;
    setDoc(loaded);
  };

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
        await loadRef.current(() => active);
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

  // Pick up changes made on another device when this tab comes back into view.
  useEffect(() => {
    const unchanged = () => savedRef.current && (!latestRef.current || latestRef.current === savedRef.current);
    const onShow = () => {
      if (document.visibilityState !== 'visible' || !unchanged()) return;
      inflight.then(() => loadRef.current(unchanged)).catch(() => {});
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);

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

  const deleteAccount = useCallback(async () => {
    // Finish pending saves first, so none lands after the account is gone.
    flush();
    await inflight;
    await meApi.remove();
    await supabase.auth.signOut({ scope: 'local' });
    router.replace('/login');
  }, [flush, router]);

  return { doc, setDoc, ready, email, loadError, saveState, signOut, deleteAccount };
}

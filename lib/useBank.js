'use client';

import { useCallback, useEffect, useState } from 'react';
import { accountsApi, manualAccountsApi, plaidApi, transactionsApi } from './api';
import { roundMoney } from './budget';

// Normalize a Plaid (server) transaction into the panel's common shape.
function fromPlaid(t) {
  return {
    id: t.id,
    vendor: t.merchant_name || t.name || 'Transaction',
    amount: roundMoney(Math.abs(Number(t.amount) || 0)),
    type: Number(t.amount) < 0 ? 'income' : 'expense',
    // Bank dates are calendar days: pin to local noon so they don't slip a day.
    date: (t.date ? new Date(`${String(t.date).slice(0, 10)}T12:00:00`) : new Date()).toISOString(),
    source: 'plaid',
    accountId: t.account_id || null,
    plaidCategory: Array.isArray(t.category) ? t.category.filter(Boolean).join(' › ') : '',
  };
}

export function accountLabel(account) {
  if (!account) return 'Bank';
  return [account.institution || account.name, account.mask ? `••${account.mask}` : null]
    .filter(Boolean)
    .join(' ');
}

// Connected accounts and their posted transactions.
export function useBank() {
  const [accounts, setAccounts] = useState([]);
  const [manualAccounts, setManualAccounts] = useState([]);
  const [plaidTxns, setPlaidTxns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState('');

  const pull = useCallback(async () => {
    const { transactions } = await transactionsApi.list({ limit: 500 });
    if (Array.isArray(transactions)) {
      setPlaidTxns(transactions.filter((t) => t.source === 'plaid' && !t.pending).map(fromPlaid));
    }
  }, []);

  const sync = useCallback(async () => {
    setSyncing(true);
    setStatus('');
    try {
      await plaidApi.syncTransactions();
    } catch (e) {
      setStatus(`Couldn’t sync from your bank: ${e.message}`);
    }
    try {
      await pull();
    } catch (e) {
      setStatus(`Couldn’t load bank transactions: ${e.message}`);
    }
    setSyncing(false);
  }, [pull]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [c, m] = await Promise.all([accountsApi.list(), manualAccountsApi.list()]);
        if (!active) return;
        setAccounts(c?.accounts || []);
        setManualAccounts(m?.accounts || []);
        if (c?.accounts?.length) await sync();
        else await pull();
      } catch (e) {
        if (active) setStatus(`Couldn’t load bank transactions: ${e.message}`);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [sync, pull]);

  return { accounts, manualAccounts, plaidTxns, loading, syncing, status, sync };
}

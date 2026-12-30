// Transaction bookkeeping shared by the web app and the iOS app. Keep the two
// copies identical: both read and write the same per-user document.
//
// doc = { budgets, transactions, assignedPlaidTxIds, vendorMemory, txMeta }
//
// item.splitAmounts[key] = this line's share, only for transactions split 2+ ways.
//   It lives on the item so app versions that don't know about splits keep it.
// txMeta[key] = { note, checkNo }
// autoAssignEnabled = true puts bank transactions on the line their vendor last used.
// autoSkip = bank transaction ids someone sent back to New, so they stay there.

export function roundMoney(n) {
  return Math.round((Number(n) || 0) * 100) / 100 || 0;
}

export const txKey = (tx) => `${tx.source === 'plaid' ? 'plaid' : 'manual'}:${tx.id}`;

const same = (a, b) => String(a) === String(b);

// ── Budget page sections ─────────────────────────────────────────────────────
export function sectionOf(cat) {
  if (!cat) return 'spending';
  if (cat.type === 'income') return 'income';
  const tag = `${cat.id} ${cat.name}`.toLowerCase();
  if (tag.includes('giving')) return 'giving';
  if (tag.includes('saving')) return 'savings';
  if (tag.includes('debt')) return 'debt';
  return 'spending';
}

export const SECTION_DEFS = {
  income: { id: 'income', name: 'Income', type: 'income', targetPercent: null },
  giving: { id: 'giving', name: 'Giving', type: 'expense', targetPercent: 10 },
  savings: { id: 'savings', name: 'Savings', type: 'expense', targetPercent: 10 },
  debt: { id: 'debt', name: 'Debt', type: 'expense', targetPercent: 15 },
};

// What is left on a line. Savings lines are funds, so they include the balance
// carried in from earlier months.
export function itemRemaining(cat, item) {
  const start = sectionOf(cat) === 'savings' ? Number(item.startBalance) || 0 : 0;
  return roundMoney(start + (Number(item.planned) || 0) - (Number(item.spent) || 0));
}

// ── Debt lines ───────────────────────────────────────────────────────────────
// `debtBalance` is what was owed going into the month, so what is owed now is that
// less this month's payments. `debtTotal` is the original balance.
export function debtBalanceNow(item) {
  return roundMoney(Math.max(0, (Number(item.debtBalance) || 0) - (Number(item.spent) || 0)));
}

// Months left at this payment, counting monthly interest. null when there is
// nothing to estimate, Infinity when the payment does not cover the interest.
export function monthsToPayOff(balance, payment, apr) {
  if (!(balance > 0) || !(payment > 0)) return null;
  const rate = (Number(apr) || 0) / 1200;
  if (!rate) return Math.ceil(roundMoney(balance) / payment);
  if (payment <= balance * rate) return Infinity;
  return Math.ceil(-Math.log(1 - (rate * balance) / payment) / Math.log(1 + rate));
}

// Everything the item panel shows about a debt. `month` is "YYYY-MM".
export function debtSummary(item, month) {
  const current = debtBalanceNow(item);
  const total = Number(item.debtTotal) || 0;
  const minimum = Number(item.minPayment) || 0;
  const planned = Number(item.planned) || 0;
  const months = monthsToPayOff(current, planned || minimum, item.apr);
  let payoff = null;
  if (months === Infinity) payoff = 'Payment does not cover interest';
  else if (months > 600) payoff = 'Over 50 years';
  else if (months) {
    const [y, m] = month.split('-').map(Number);
    const date = new Date(y, m - 1 + months).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    payoff = `${date} · ${months} ${months === 1 ? 'month' : 'months'}`;
  } else if (item.debtBalance != null && current === 0) payoff = 'Paid off';
  return {
    current,
    payoff,
    paidPercent: total > 0 && item.debtBalance != null ? Math.round((Math.max(0, total - current) / total) * 100) : null,
    belowMinimum: planned < minimum,
  };
}

// The next month's copy of a line item's balance fields.
export function carriedFields(cat, item) {
  if (sectionOf(cat) === 'savings') return { startBalance: itemRemaining(cat, item) };
  if (sectionOf(cat) === 'debt' && item.debtBalance != null) return { debtBalance: debtBalanceNow(item) };
  return {};
}

// Expenses can't go to income lines. Income can go anywhere (a refund goes back
// on the expense line it came from).
export function canDrop(tx, cat) {
  if (!tx || !cat) return false;
  return tx.type === 'income' || cat.type !== 'income';
}

// ── Lookups ──────────────────────────────────────────────────────────────────
function findItem(budgets, month, categoryId, itemId) {
  const cat = (budgets?.[month] || []).find((c) => same(c.id, categoryId));
  const item = cat?.items.find((i) => same(i.id, itemId));
  return item ? { cat, item } : null;
}

// ── Goals linked to a budget item ────────────────────────────────────────────
// goal.link = { categoryId, itemId, since }. What was tracked to the item counts,
// month by month from `since` on; planned amounts don't.
// goal.saved is what was put aside outside the item.
const linkValue = (l) => `${l.categoryId}::${l.itemId}`;

export function goalProgress(doc, goal, thisMonth) {
  const outside = roundMoney(goal.saved);
  if (!goal.link) return { saved: outside, outside, line: null };
  const { categoryId, itemId, since } = goal.link;
  const found = Object.keys(doc.budgets || {})
    .filter((m) => m <= thisMonth)
    .sort()
    .map((month) => ({ month, line: findItem(doc.budgets, month, categoryId, itemId) }))
    .filter((x) => x.line);
  const line = found.length ? found[found.length - 1].line : null;
  if (!line) return { saved: outside, outside, line: null };
  const amount = found.reduce((sum, x) => sum + (x.month >= since ? Number(x.line.item.spent) || 0 : 0), 0);
  return { saved: Math.max(0, roundMoney(outside + amount)), outside, line };
}

// Goals with `saved` including their linked item, ready to show.
export const goalsWithProgress = (doc, thisMonth) =>
  (doc.goals || []).map((g) => {
    const { saved, line } = goalProgress(doc, g, thisMonth);
    return { ...g, saved, linkedName: line ? line.item.name || 'Untitled' : null };
  });

// Groups of items a goal can be linked to: this month's (or the latest) budget,
// without income and without items another goal already uses.
export function linkableGroups(doc, goalId, thisMonth) {
  const month = Object.keys(doc.budgets || {}).filter((m) => m <= thisMonth).sort().pop();
  const taken = new Set((doc.goals || []).filter((g) => g.link && !same(g.id, goalId)).map((g) => linkValue(g.link)));
  return (doc.budgets?.[month] || [])
    .filter((c) => c.type !== 'income')
    .map((c) => ({ ...c, items: c.items.filter((i) => i.name && !taken.has(linkValue({ categoryId: c.id, itemId: i.id }))) }))
    .filter((c) => c.items.length);
}

// Every budget line a transaction is currently counted on.
export function partsOf(doc, tx, preferMonth) {
  const key = txKey(tx);
  const lines = [];
  Object.entries(doc.budgets || {}).forEach(([month, cats]) =>
    (cats || []).forEach((c) =>
      (c.items || []).forEach((i) => {
        const share = i.splitAmounts?.[key];
        if (share != null) lines.push({ month, categoryId: c.id, itemId: i.id, amount: roundMoney(share), split: true });
        else if (tx.source === 'plaid' && (i.plaidTxIds || []).some((id) => same(id, tx.id))) {
          lines.push({ month, categoryId: c.id, itemId: i.id, amount: roundMoney(tx.amount) });
        }
      })
    )
  );
  if (tx.source === 'plaid') return lines;

  const t = (doc.transactions || []).find((x) => same(x.id, tx.id));
  if (!t?.tracked || !t.assignedTo) return [];
  if (lines.length) return lines;
  const { categoryId, itemId } = t.assignedTo;
  // Older assignments carry no month and item ids repeat across months, so
  // prefer the transaction's own month, then the month being viewed.
  const txMonth = String(t.date || '').slice(0, 7);
  const month = [t.assignedTo.month, txMonth, preferMonth, ...Object.keys(doc.budgets || {})].find(
    (m) => m && findItem(doc.budgets, m, categoryId, itemId)
  );
  return month ? [{ month, categoryId, itemId, amount: roundMoney(t.amount) }] : [];
}

// ── Mutations (all pure: they return a new doc) ──────────────────────────────
function mapItem(budgets, month, categoryId, itemId, fn) {
  if (!budgets[month]) return budgets;
  return {
    ...budgets,
    [month]: budgets[month].map((c) =>
      same(c.id, categoryId)
        ? { ...c, items: c.items.map((i) => (same(i.id, itemId) ? fn(i, c) : i)) }
        : c
    ),
  };
}

// How a transaction moves "spent" (or "received") on a line.
const signed = (tx, cat, amount) => ((tx.type === 'income') === (cat.type === 'income') ? amount : -amount);

export function untrack(doc, tx, preferMonth) {
  let budgets = doc.budgets || {};
  const key = txKey(tx);
  partsOf(doc, tx, preferMonth).forEach((p) => {
    budgets = mapItem(budgets, p.month, p.categoryId, p.itemId, (i, c) => {
      const next = {
        ...i,
        spent: roundMoney((Number(i.spent) || 0) - signed(tx, c, p.amount)),
        plaidTxIds: (i.plaidTxIds || []).filter((id) => tx.source !== 'plaid' || !same(id, tx.id)),
      };
      if (next.splitAmounts?.[key] != null) {
        const { [key]: _drop, ...rest } = next.splitAmounts;
        next.splitAmounts = rest;
      }
      return next;
    });
  });
  const plaid = tx.source === 'plaid';
  return {
    ...doc,
    budgets,
    transactions: plaid
      ? doc.transactions || []
      : (doc.transactions || []).map((t) =>
          same(t.id, tx.id) ? { ...t, tracked: false, assignedTo: null } : t
        ),
    assignedPlaidTxIds: plaid
      ? (doc.assignedPlaidTxIds || []).filter((id) => !same(id, tx.id))
      : doc.assignedPlaidTxIds || [],
  };
}

// Put a transaction on one line, or split it across several. `parts` is
// [{ categoryId, itemId, amount }]; a single part may omit the amount.
export function track(doc, tx, month, parts) {
  const base = untrack(doc, tx, month);
  const clean = parts
    .map((p) => ({
      categoryId: p.categoryId,
      itemId: p.itemId,
      amount: roundMoney(parts.length === 1 ? tx.amount : p.amount),
    }))
    .filter((p) => p.amount > 0 && findItem(base.budgets, month, p.categoryId, p.itemId));
  if (!clean.length) return base;

  const plaid = tx.source === 'plaid';
  const key = txKey(tx);
  let budgets = base.budgets;
  clean.forEach((p) => {
    budgets = mapItem(budgets, month, p.categoryId, p.itemId, (i, c) => ({
      ...i,
      spent: roundMoney((Number(i.spent) || 0) + signed(tx, c, p.amount)),
      plaidTxIds: plaid ? [...new Set([...(i.plaidTxIds || []), tx.id])] : i.plaidTxIds || [],
      ...(clean.length > 1 ? { splitAmounts: { ...(i.splitAmounts || {}), [key]: p.amount } } : {}),
    }));
  });

  const first = clean[0];
  const vendor = String(tx.vendor || '').trim().toLowerCase();
  const vendorMemory =
    vendor && clean.length === 1
      ? { ...(base.vendorMemory || {}), [vendor]: { categoryId: first.categoryId, itemId: String(first.itemId) } }
      : base.vendorMemory || {};

  return {
    ...base,
    budgets,
    vendorMemory,
    transactions: plaid
      ? base.transactions
      : base.transactions.map((t) =>
          same(t.id, tx.id)
            ? {
                ...t,
                tracked: true,
                deleted: false,
                assignedTo: { categoryId: first.categoryId, itemId: first.itemId, month },
              }
            : t
        ),
    assignedPlaidTxIds: plaid
      ? [...new Set([...base.assignedPlaidTxIds, tx.id])]
      : base.assignedPlaidTxIds,
  };
}

// Remember that a person chose to leave this bank transaction in New.
function skipAuto(doc, tx) {
  if (tx.source !== 'plaid') return doc;
  return { ...doc, autoSkip: [...new Set([...(doc.autoSkip || []), String(tx.id)])] };
}

export const sendToNew = (doc, tx, preferMonth) => skipAuto(untrack(doc, tx, preferMonth), tx);

// Put this month's new bank transactions on the line their vendor was last
// assigned to. Returns the same doc when there is nothing to do.
export function autoAssign(doc, plaidTxns, month) {
  if (!doc.autoAssignEnabled || !doc.budgets?.[month]) return doc;
  const done = new Set([...(doc.assignedPlaidTxIds || []), ...(doc.autoSkip || [])].map(String));
  return plaidTxns.reduce((d, tx) => {
    if (done.has(String(tx.id)) || String(tx.date).slice(0, 7) !== month) return d;
    const m = doc.vendorMemory?.[String(tx.vendor || '').trim().toLowerCase()];
    const line = m && findItem(d.budgets, month, m.categoryId, m.itemId);
    if (!line || !canDrop(tx, line.cat) || partsOf(d, tx, month).length) return d;
    return track(d, tx, month, [{ categoryId: line.cat.id, itemId: line.item.id }]);
  }, doc);
}

// Move to the Deleted tab (restorable).
export function archive(doc, tx, preferMonth) {
  const base = untrack(doc, tx, preferMonth);
  if (tx.source === 'plaid') {
    return { ...base, assignedPlaidTxIds: [...new Set([...base.assignedPlaidTxIds, tx.id])] };
  }
  return {
    ...base,
    transactions: base.transactions.map((t) => (same(t.id, tx.id) ? { ...t, deleted: true } : t)),
  };
}

export function restore(doc, tx) {
  if (tx.source === 'plaid') {
    return skipAuto(
      { ...doc, assignedPlaidTxIds: (doc.assignedPlaidTxIds || []).filter((id) => !same(id, tx.id)) },
      tx
    );
  }
  return {
    ...doc,
    transactions: (doc.transactions || []).map((t) => (same(t.id, tx.id) ? { ...t, deleted: false } : t)),
  };
}

export function setTxMeta(doc, tx, meta) {
  const txMeta = { ...(doc.txMeta || {}) };
  if (meta?.note || meta?.checkNo) txMeta[txKey(tx)] = { note: meta.note || '', checkNo: meta.checkNo || '' };
  else delete txMeta[txKey(tx)];
  return { ...doc, txMeta };
}

// Create a manual transaction (parts optional).
export function addManual(doc, fields, month, parts = [], meta) {
  const tx = {
    id: fields.id ?? Date.now(),
    vendor: fields.vendor,
    amount: roundMoney(fields.amount),
    type: fields.type,
    date: fields.date,
    accountName: fields.accountName || '',
    tracked: false,
    assignedTo: null,
  };
  let next = { ...doc, transactions: [tx, ...(doc.transactions || [])] };
  if (meta) next = setTxMeta(next, tx, meta);
  return parts.length ? track(next, { ...tx, source: 'manual' }, month, parts) : next;
}

// Save edits to an existing transaction and (re)place it on budget lines.
// `tx` is the transaction before editing. Bank rows keep their bank fields.
export function saveTx(doc, tx, patch, month, parts, meta) {
  let next = untrack(doc, tx, month);
  let updated = tx;
  if (tx.source !== 'plaid') {
    const fields = {
      vendor: patch.vendor,
      amount: roundMoney(patch.amount),
      type: patch.type,
      date: patch.date,
      accountName: patch.accountName || '',
    };
    updated = { ...tx, ...fields };
    next = {
      ...next,
      transactions: next.transactions.map((t) => (same(t.id, tx.id) ? { ...t, ...fields, deleted: false } : t)),
    };
  }
  if (meta) next = setTxMeta(next, updated, meta);
  if (parts?.length) return track(next, updated, month, parts);
  // No line chosen: it goes back to New.
  return restore(next, updated);
}

// Before deleting lines (item, group, month, reset), send every transaction
// counted on them back to New. `matches(categoryId, itemId)` picks the lines.
export function releaseLines(doc, month, matches, plaidTxns = []) {
  let next = doc;
  const byId = new Map(plaidTxns.map((t) => [String(t.id), t]));

  (doc.budgets?.[month] || []).forEach((c) =>
    (c.items || []).forEach((i) => {
      if (!matches(c.id, i.id)) return;
      (i.plaidTxIds || []).forEach((id) => {
        const tx = byId.get(String(id)) || { id, source: 'plaid', amount: 0, type: c.type === 'income' ? 'income' : 'expense' };
        next = untrack(next, tx, month);
      });
    })
  );

  (next.transactions || []).forEach((t) => {
    if (!t.tracked) return;
    const tx = { ...t, source: 'manual' };
    if (partsOf(next, tx, month).some((p) => p.month === month && matches(p.categoryId, p.itemId))) {
      next = untrack(next, tx, month);
    }
  });
  return next;
}

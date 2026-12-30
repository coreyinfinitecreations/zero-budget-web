'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Sidebar from '../../components/Sidebar';
import TopLoadingBar from '../../components/TopLoadingBar';
import Modal, { Confirm } from '../../components/Modal';
import GoalsCard from '../../components/budget/GoalsCard';
import GroupCard from '../../components/budget/GroupCard';
import ItemPanel from '../../components/budget/ItemPanel';
import MonthPicker from '../../components/budget/MonthPicker';
import SummaryTab from '../../components/budget/SummaryTab';
import TransactionModal from '../../components/budget/TransactionModal';
import TransactionsTab from '../../components/budget/TransactionsTab';
import PhoneBudget from '../../components/budget/PhoneBudget';
import TransactionTray from '../../components/budget/TransactionTray';
import { useIsPhone } from '../../lib/useIsPhone';
import {
  DEFAULT_CATEGORIES,
  computeTotals,
  deriveCategories,
  formatMoneyCents,
  formatMonthLabel,
  getMonthKey,
  latestMonthBefore,
  newId,
  normalizeVendor,
} from '../../lib/budget';
import * as ledger from '../../lib/ledger';
import { budgetCsv, downloadCsv } from '../../lib/exportCsv';
import { CONFLICT_TEXT, useBudgetDoc } from '../../lib/useBudgetDoc';
import { accountLabel, useBank } from '../../lib/useBank';

const { txKey, sectionOf, SECTION_DEFS } = ledger;

export default function Page() {
  return (
    <Suspense>
      <BudgetPage />
    </Suspense>
  );
}

function BudgetPage() {
  const { doc, setDoc, ready, email, loadError, saveState, signOut } = useBudgetDoc();
  const bank = useBank();
  const [month, setMonth] = useState(getMonthKey(new Date()));
  const [panel, setPanel] = useState('transactions'); // 'summary' | 'transactions'
  const [selected, setSelected] = useState(null); // { catId, itemId }
  const [addedId, setAddedId] = useState(null); // item just added, so its name gets the cursor
  const [modal, setModal] = useState(null); // { edit } | { preset }
  const [confirm, setConfirm] = useState(null);
  const [showSpent, setShowSpent] = useState(false);
  const [drag, setDrag] = useState(null); // { kind, txs, catId, itemId }
  const [over, setOver] = useState(null);
  const [trayChoice, setTrayChoice] = useState(null); // phone: null = show when something needs tracking
  const view = useSearchParams().get('view') || 'budget'; // phone tabs
  const phone = useIsPhone();
  const dragRef = useRef(null);

  const exists = !!doc.budgets?.[month];
  const categories = doc.budgets?.[month] || [];
  const totals = useMemo(() => computeTotals(categories, doc.goals), [categories, doc.goals]);
  const today = getMonthKey(new Date());

  // ── Transactions ───────────────────────────────────────────────────────────
  const { lists, partsByKey } = useMemo(() => {
    const manual = (doc.transactions || []).map((t) => ({ ...t, source: 'manual' }));
    const dismissed = new Set(doc.assignedPlaidTxIds || []);
    const parts = new Map();
    const out = { new: [], tracked: [], deleted: [] };
    [...manual, ...bank.plaidTxns].forEach((t) => {
      const plaid = t.source === 'plaid';
      if (!plaid && t.deleted) return out.deleted.push(t);
      const p = ledger.partsOf(doc, t, month);
      parts.set(txKey(t), p);
      if (p.some((x) => x.month === month)) out.tracked.push(t);
      else if (!p.length) {
        if (plaid && dismissed.has(t.id)) out.deleted.push(t);
        else if (plaid || !t.tracked) out.new.push(t);
      }
      return null;
    });
    return { lists: out, partsByKey: parts };
  }, [doc, bank.plaidTxns, month]);

  useEffect(() => {
    if (ready && !loadError) setDoc((prev) => ledger.autoAssign(prev, bank.plaidTxns, month));
  }, [ready, loadError, doc, bank.plaidTxns, month, setDoc]);

  const accountsById = useMemo(() => Object.fromEntries(bank.accounts.map((a) => [a.id, a])), [bank.accounts]);
  const sourceOf = (tx) =>
    tx.source === 'plaid' ? accountLabel(accountsById[tx.accountId]) : tx.accountName || 'Manual';
  const lineOf = (p) => {
    const cat = categories.find((c) => c.id === p.categoryId);
    const item = cat?.items.find((i) => String(i.id) === String(p.itemId));
    return item ? { cat, item } : null;
  };
  const lineNames = (tx) =>
    (partsByKey.get(txKey(tx)) || [])
      .filter((p) => p.month === month)
      .map((p) => lineOf(p)?.item.name || 'Untitled')
      .join(' + ');

  const suggest = (tx) => {
    const m = doc.vendorMemory?.[normalizeVendor(tx.vendor)];
    const found = m && lineOf(m);
    // Only for the month on screen, so a suggestion can't book into another month.
    if (!found || !ledger.canDrop(tx, found.cat) || String(tx.date).slice(0, 7) !== month) return null;
    return { categoryId: found.cat.id, itemId: found.item.id, name: found.item.name || 'Untitled' };
  };

  const assign = (txs, categoryId, itemId) =>
    setDoc((prev) => txs.reduce((d, tx) => ledger.track(d, tx, month, [{ categoryId, itemId }]), prev));
  const untrack = (tx) => setDoc((prev) => ledger.sendToNew(prev, tx, month));
  const archive = (tx) => setDoc((prev) => ledger.archive(prev, tx, month));
  const restore = (tx) => setDoc((prev) => ledger.restore(prev, tx));
  const openTx = (tx) => {
    const parts = (partsByKey.get(txKey(tx)) || []).filter((p) => p.month === month);
    setModal({ edit: { tx, parts, meta: doc.txMeta?.[txKey(tx)] } });
  };

  const saveTx = (fields, parts, meta) =>
    setDoc((prev) => {
      if (modal?.edit) {
        const { tx } = modal.edit;
        // Don't disturb a transaction tracked in another month unless a line was picked.
        const elsewhere = ledger.partsOf(prev, tx, month).some((p) => p.month !== month);
        if (elsewhere && !parts.length) return ledger.setTxMeta(prev, tx, meta);
        return ledger.saveTx(prev, tx, fields, month, parts, meta);
      }
      return ledger.addManual(prev, fields, month, parts, meta);
    });

  const goals = useMemo(() => ledger.goalsWithProgress(doc, today), [doc, today]);
  const setFocusGoal = (id) => setDoc((prev) => ({ ...prev, focusGoalId: id }));
  const goalsCard = <GoalsCard goals={goals} focusGoalId={doc.focusGoalId} onFocusGoal={setFocusGoal} />;

  // ── Budget edits ───────────────────────────────────────────────────────────
  const setCategories = (fn) =>
    setDoc((prev) => ({
      ...prev,
      budgets: { ...prev.budgets, [month]: fn(prev.budgets?.[month] || deriveCategories(prev.budgets, month)) },
    }));
  const mapCategory = (catId, fn) => setCategories((cats) => cats.map((c) => (c.id === catId ? fn(c) : c)));

  const actions = {
    addedId,
    openItem: (catId, itemId) => {
      setAddedId(null);
      setSelected({ catId, itemId });
    },
    updateItem: (catId, itemId, field, value) =>
      mapCategory(catId, (c) => ({ ...c, items: c.items.map((i) => (i.id === itemId ? { ...i, [field]: value } : i)) })),
    addItem: (catId) => {
      const id = newId();
      setAddedId(id);
      mapCategory(catId, (c) => ({ ...c, items: [...c.items, { id, name: '', planned: 0, spent: 0, plaidTxIds: [] }] }));
    },
    deleteItem: (catId, itemId) => {
      const run = () => {
        setDoc((prev) => {
          const next = ledger.releaseLines(prev, month, (c, i) => c === catId && i === itemId, bank.plaidTxns);
          return {
            ...next,
            budgets: {
              ...next.budgets,
              [month]: next.budgets[month].map((c) => (c.id === catId ? { ...c, items: c.items.filter((i) => i.id !== itemId) } : c)),
            },
          };
        });
        setSelected(null);
      };
      const item = categories.find((c) => c.id === catId)?.items.find((i) => i.id === itemId);
      if (!item?.name && !item?.planned && !item?.spent) run();
      else
        setConfirm({
          title: 'Delete item?',
          message: `“${item.name || 'Untitled'}” will be removed from ${formatMonthLabel(month)}. Its transactions go back to New.`,
          confirmLabel: 'Delete',
          onConfirm: run,
        });
    },
    renameCategory: (catId, name) => mapCategory(catId, (c) => ({ ...c, name })),
    askDeleteCategory: (cat) =>
      setConfirm({
        title: 'Delete group?',
        message: `“${cat.name}” and its items will be removed from ${formatMonthLabel(month)}. Their transactions go back to New.`,
        confirmLabel: 'Delete',
        onConfirm: () =>
          setDoc((prev) => {
            const next = ledger.releaseLines(prev, month, (c) => c === cat.id, bank.plaidTxns);
            return { ...next, budgets: { ...next.budgets, [month]: next.budgets[month].filter((c) => c.id !== cat.id) } };
          }),
      }),
  };

  const addGroup = () =>
    setCategories((cats) => [...cats, { id: newId('cat'), name: 'New Group', type: 'expense', targetPercent: 5, items: [] }]);

  // A fixed section (Giving, Savings, Debt) the month doesn't have yet.
  const addSection = (section) => {
    const id = newId();
    setAddedId(id);
    setCategories((cats) =>
      cats.some((c) => c.id === section) ? cats : [...cats, { ...SECTION_DEFS[section], items: [{ id, name: '', planned: 0, spent: 0, plaidTxIds: [] }] }]
    );
  };

  const startMonth = (copy) =>
    setDoc((prev) => ({
      ...prev,
      budgets: {
        ...prev.budgets,
        [month]: copy ? deriveCategories(prev.budgets, month) : DEFAULT_CATEGORIES.map((c) => ({ ...c, items: [] })),
      },
    }));

  const resetBudget = () =>
    setConfirm({
      title: 'Reset budget?',
      message: `This removes the ${formatMonthLabel(month)} budget. Its transactions go back to New. This can’t be undone.`,
      confirmLabel: 'Reset Budget',
      onConfirm: () => {
        setDoc((prev) => {
          const next = ledger.releaseLines(prev, month, () => true, bank.plaidTxns);
          const budgets = { ...next.budgets };
          delete budgets[month];
          return { ...next, budgets };
        });
        setSelected(null);
      },
    });

  // ── Drag and drop (transactions, item order, group order) ──────────────────
  const begin = (e, payload) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', payload.kind); // Firefox needs data to start a drag
    dragRef.current = payload;
    // Changing the page during dragstart cancels the drag in Chrome.
    setTimeout(() => setDrag(payload), 0);
  };
  const end = () => {
    dragRef.current = null;
    setDrag(null);
    setOver(null);
  };
  const isTx = (d) => d?.kind === 'tx' || d?.kind === 'tracked';

  const dnd = {
    over,
    draggingTracked: drag?.kind === 'tracked',
    startTx: (e, txs) => begin(e, { kind: 'tx', txs }),
    startTracked: (e, tx) => begin(e, { kind: 'tracked', txs: [tx] }),
    startItem: (e, catId, itemId) => begin(e, { kind: 'item', catId, itemId }),
    startCategory: (e, catId) => begin(e, { kind: 'cat', catId }),
    end,
    canTake: (cat) => isTx(drag) && drag.txs.some((t) => ledger.canDrop(t, cat)),
    overItem: (e, cat, itemId) => {
      const d = dragRef.current;
      if (!d) return;
      const ok = isTx(d) ? d.txs.some((t) => ledger.canDrop(t, cat)) : d.kind === 'item' && d.catId === cat.id;
      if (!ok) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(`${cat.id}:${itemId}`);
    },
    leave: (e, key) => {
      if (!e.currentTarget.contains(e.relatedTarget) && over === key) setOver(null);
    },
    dropItem: (e, cat, itemId) => {
      const d = dragRef.current;
      if (!d || d.kind === 'cat') return;
      e.preventDefault();
      e.stopPropagation();
      if (isTx(d)) assign(d.txs.filter((t) => ledger.canDrop(t, cat)), cat.id, itemId);
      else if (d.catId === cat.id && d.itemId !== itemId) {
        mapCategory(cat.id, (c) => {
          const items = [...c.items];
          const to = items.findIndex((i) => i.id === itemId);
          const [moved] = items.splice(items.findIndex((i) => i.id === d.itemId), 1);
          items.splice(to, 0, moved);
          return { ...c, items };
        });
      }
      end();
    },
    overCategory: (e, cat) => {
      const d = dragRef.current;
      if (d?.kind !== 'cat' || sectionOf(cat) !== 'spending') return;
      e.preventDefault();
      setOver(`cat:${cat.id}`);
    },
    dropCategory: (e, cat) => {
      const d = dragRef.current;
      if (d?.kind !== 'cat' || sectionOf(cat) !== 'spending') return;
      e.preventDefault();
      if (d.catId !== cat.id) {
        setCategories((cats) => {
          const next = [...cats];
          const to = next.findIndex((c) => c.id === cat.id);
          const [moved] = next.splice(next.findIndex((c) => c.id === d.catId), 1);
          next.splice(to, 0, moved);
          return next;
        });
      }
      end();
    },
    dropUntrack: (e) => {
      const d = dragRef.current;
      if (d?.kind !== 'tracked') return;
      e.preventDefault();
      untrack(d.txs[0]);
      end();
    },
  };

  const transactionList = (
    <TransactionsTab lists={{ new: lists.new, tracked: lists.tracked, deleted: lists.deleted }} bank={bank} sourceOf={sourceOf} lineNames={lineNames} suggest={suggest} onOpen={openTx} onAssign={(tx, s) => assign([tx], s.categoryId, s.itemId)} onArchive={archive} onRestore={restore} onUntrack={untrack} dnd={dnd} />
  );

  const addTransaction = () => setModal({ preset: detail ? { value: `${selected.catId}::${selected.itemId}`, type: detail.cat.type === 'income' ? 'income' : 'expense' } : null });

  // ── Render ─────────────────────────────────────────────────────────────────
  const detail = selected && lineOf({ categoryId: selected.catId, itemId: selected.itemId });
  const activity = detail
    ? lists.tracked
        .flatMap((tx) =>
          (partsByKey.get(txKey(tx)) || [])
            .filter((p) => p.month === month && p.categoryId === selected.catId && String(p.itemId) === String(selected.itemId))
            .map((p) => ({ tx, amount: p.amount, split: p.split }))
        )
        .sort((a, b) => new Date(b.tx.date) - new Date(a.tx.date))
    : [];

  const inSection = (s) => categories.filter((c) => sectionOf(c) === s);
  const card = (cat, nested) => (
    <GroupCard
      key={cat.id}
      cat={cat}
      month={month}
      nested={nested}
      percent={doc.showPercentages !== false && totals.plannedIncome > 0 && cat.type !== 'income'
        ? Math.round((cat.items.reduce((s, i) => s + (Number(i.planned) || 0), 0) / totals.plannedIncome) * 100)
        : null}
      showSpent={showSpent}
      onToggleColumn={() => setShowSpent((v) => !v)}
      selectedKey={selected ? `${selected.catId}:${selected.itemId}` : null}
      dnd={dnd}
      actions={actions}
    />
  );
  const section = (s) =>
    inSection(s).length ? (
      inSection(s).map((c) => card(c, false))
    ) : (
      <button type="button" className="zb-add-card" onClick={() => addSection(s)}>
        ⊕ Add {SECTION_DEFS[s].name}
      </button>
    );

  const left = Math.round(totals.remaining * 100) / 100;
  const prevMonth = latestMonthBefore(doc.budgets, month);

  return (
    <div className="app-shell">
      <Sidebar active={phone ? view : 'budget'} email={email} onSignOut={signOut} />

      <main className="main zb-main">
        {!ready ? (
          <TopLoadingBar />
        ) : loadError ? (
          <div className="zb-card zb-pad">
            <h2>We couldn’t load your budget</h2>
            <p>{loadError}</p>
            <button type="button" className="zb-btn" onClick={() => window.location.reload()}>Try again</button>
          </div>
        ) : phone ? (
          phoneView()
        ) : (
          <>
            <MonthPicker month={month} budgets={doc.budgets} onChange={(m) => { setMonth(m); setSelected(null); }} />
            {month < today && (
              <div className="zb-banner">
                You are viewing a past month
                <button type="button" className="zb-btn" onClick={() => setMonth(today)}>Today</button>
              </div>
            )}

            <div className="zb-columns">
              <div className="zb-budget">
                {!exists ? (
                  <>
                    {goalsCard}
                    <div className="zb-card zb-pad zb-setup">
                      <h2>Let’s build your {formatMonthLabel(month)} budget</h2>
                      <p>{prevMonth ? `Start from ${formatMonthLabel(prevMonth)}, or begin with a blank budget.` : 'Start with a blank budget and add your items.'}</p>
                      {prevMonth && <button type="button" className="zb-btn" onClick={() => startMonth(true)}>Copy {formatMonthLabel(prevMonth)}</button>}
                      <button type="button" className={prevMonth ? 'zb-link' : 'zb-btn'} onClick={() => startMonth(false)}>Start fresh</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="zb-left">
                      {left === 0 ? (
                        <span>Every dollar is budgeted 🎉</span>
                      ) : (
                        <span>
                          <b className={left < 0 ? 'neg' : 'pos'}>{formatMoneyCents(Math.abs(left))}</b>{' '}
                          {left < 0 ? 'over budget' : 'left to budget'}
                        </span>
                      )}
                      <em>{saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Couldn’t save' : saveState === 'conflict' ? CONFLICT_TEXT : ''}</em>
                    </div>

                    {goalsCard}
                    {section('income')}
                    {section('giving')}
                    {section('savings')}
                    <div className="zb-spending">
                      <h2>Spending</h2>
                      {inSection('spending').map((c) => card(c, true))}
                      <button type="button" className="zb-add-card" onClick={addGroup}>⊕ Add Spending Group</button>
                    </div>
                    {section('debt')}

                    <div className="zb-budget-foot">
                      <button type="button" className="zb-link danger" onClick={resetBudget}>Reset Budget</button>
                      <button type="button" className="zb-link" onClick={() => downloadCsv(`zero-budget-${month}.csv`, budgetCsv(doc, month, bank.plaidTxns))}>Download CSV</button>
                    </div>
                  </>
                )}
              </div>

              <aside className="zb-right">
                {detail ? (
                  <ItemPanel cat={detail.cat} item={detail.item} month={month} activity={activity} onClose={() => setSelected(null)} actions={actions} onOpenTx={openTx} onUntrack={untrack} dnd={dnd} />
                ) : phone ? (
                  <div className="zb-card">
                    <SummaryTab categories={categories} income={totals.plannedIncome} showPercentages={doc.showPercentages !== false} />
                  </div>
                ) : (
                  <>
                    <div className="zb-switch">
                      <button type="button" className={panel === 'summary' ? 'on' : ''} onClick={() => setPanel('summary')}>◔ Summary</button>
                      <button type="button" className={panel === 'transactions' ? 'on' : ''} onClick={() => setPanel('transactions')}>
                        $ Transactions{lists.new.length > 0 && <em>{lists.new.length}</em>}
                      </button>
                    </div>
                    <div className="zb-card">
                      {panel === 'summary' ? (
                        <SummaryTab categories={categories} income={totals.plannedIncome} showPercentages={doc.showPercentages !== false} />
                      ) : (
                        transactionList
                      )}
                    </div>
                  </>
                )}
              </aside>
            </div>

            <button type="button" className="zb-fab" aria-label="Add transaction" onClick={addTransaction}>
                +
              </button>
          </>
        )}
      </main>

      {modal && (
        <TransactionModal
          edit={modal.edit}
          preset={modal.preset}
          categories={categories}
          month={formatMonthLabel(month)}
          bank={bank}
          sourceOf={sourceOf}
          rule={modal.edit ? suggestRule(modal.edit.tx) : null}
          onForgetRule={(vendor) =>
            setDoc((prev) => {
              const vendorMemory = { ...prev.vendorMemory };
              delete vendorMemory[normalizeVendor(vendor)];
              return { ...prev, vendorMemory };
            })
          }
          onSave={saveTx}
          onDelete={archive}
          onClose={() => setModal(null)}
        />
      )}
      {confirm && <Confirm {...confirm} onClose={() => setConfirm(null)} />}
    </div>
  );

  function phoneView() {
    const trayOpen = exists && view === 'budget' && (trayChoice ?? lists.new.length > 0);
    const recent = [...lists.new].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
    if (view === 'transactions')
      return (
        <div className="zp zp-page">
          <header className="zp-header"><h1>Transactions</h1><button type="button" className="zp-head-btn" onClick={addTransaction} aria-label="Add transaction">+</button></header>
          <div className="zp-card zp-list">{transactionList}</div>
        </div>
      );
    if (view === 'insights')
      return (
        <div className="zp zp-page">
          <header className="zp-header"><h1>Insights</h1></header>
          <div className="zp-card"><SummaryTab categories={categories} income={totals.plannedIncome} showPercentages={doc.showPercentages !== false} /></div>
          <Link href="/cashflow" className="zp-card zp-nav">Monthly cash flow →</Link>
        </div>
      );
    if (view === 'today')
      return (
        <div className="zp zp-page">
          <header className="zp-header"><h1>Today</h1></header>
          <div className="zp-card">
            <h2>{formatMoneyCents(Math.abs(totals.remaining))} {totals.remaining < 0 ? 'over budget' : 'left to budget'}</h2>
            <p>{formatMonthLabel(month)}</p>
          </div>
          <Link href="/budget" className="zp-card zp-nav">{lists.new.length ? `${lists.new.length} to track →` : 'You’re all caught up →'}</Link>
          {recent.map((tx) => (
            <button type="button" key={txKey(tx)} className="zp-card zp-recent" onClick={() => openTx(tx)}>
              <span>{tx.vendor}</span>
              <b>{tx.type === 'income' ? '+' : '-'}{formatMoneyCents(tx.amount)}</b>
            </button>
          ))}
          <Link href="/upcoming" className="zp-card zp-nav">Upcoming expenses →</Link>
          <Link href="/goals" className="zp-card zp-nav">Goals →</Link>
          <Link href="/settings" className="zp-card zp-nav">Settings →</Link>
        </div>
      );
    return (
      <>
        <PhoneBudget
          month={month}
          setMonth={(m) => { setMonth(m); setSelected(null); setTrayChoice(null); }}
          budgets={doc.budgets || {}}
          exists={exists}
          categories={categories}
          totals={totals}
          goals={goals}
          focusGoalId={doc.focusGoalId}
          onFocusGoal={setFocusGoal}
          onToggleTray={() => setTrayChoice(!trayOpen)}
          onAdd={addTransaction}
          actions={actions}
          onAddSection={addSection}
          onAddGroup={addGroup}
          onMoveGroup={(id, by) =>
            setCategories((cats) => {
              // Swap with the neighbouring spending group.
              const spending = cats.filter((c) => sectionOf(c) === 'spending');
              const other = spending[spending.findIndex((c) => c.id === id) + by];
              if (!other) return cats;
              const mine = cats.find((c) => c.id === id);
              return cats.map((c) => (c.id === id ? other : c.id === other.id ? mine : c));
            })
          }
          onStart={startMonth}
          previousLabel={prevMonth ? formatMonthLabel(prevMonth) : null}
          onReset={resetBudget}
          onDownload={() => downloadCsv(`zero-budget-${month}.csv`, budgetCsv(doc, month, bank.plaidTxns))}
        />
        {detail && (
          <div className="zp-sheet">
            <ItemPanel cat={detail.cat} item={detail.item} month={month} activity={activity} onClose={() => setSelected(null)} actions={actions} onOpenTx={openTx} onUntrack={untrack} dnd={dnd} />
          </div>
        )}
        {trayOpen && !detail && (
          <TransactionTray
            txns={lists.new}
            categories={categories}
            suggest={suggest}
            onOpen={openTx}
            onAssign={(tx, catId, itemId) => assign([tx], catId, itemId)}
            onDelete={archive}
            onClose={() => setTrayChoice(false)}
          />
        )}
      </>
    );
  }

  function suggestRule(tx) {
    const m = doc.vendorMemory?.[normalizeVendor(tx.vendor)];
    const found = m && lineOf(m);
    return found ? { name: found.item.name || 'Untitled' } : null;
  }
}

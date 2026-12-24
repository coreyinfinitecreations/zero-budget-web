'use client';

import { useState } from 'react';
import { formatMoneyCents } from '../../lib/budget';
import { txKey } from '../../lib/ledger';

export function TxRow({ tx, sub, onOpen, onDragStart, onDragEnd, onDelete, checkbox, children }) {
  const d = new Date(tx.date);
  const income = tx.type === 'income';
  return (
    <div className="zb-tx" draggable={!!onDragStart} onDragStart={(e) => onDragStart?.(e, tx)} onDragEnd={onDragEnd} onClick={() => onOpen(tx)}>
      {checkbox}
      <div className={`zb-coin${income ? ' income' : ''}`}>
        <span>{d.toLocaleDateString('en-US', { month: 'short' })}</span>
        <b>{d.getDate()}</b>
      </div>
      <div className="zb-tx-mid">
        <button type="button" className="zb-tx-vendor">{tx.vendor}</button>
        <div className="zb-tx-sub">{sub}</div>
        {children}
      </div>
      <span className={`zb-tx-amt${income ? ' pos' : ''}`}>
        {income ? '+' : '−'}
        {formatMoneyCents(tx.amount)}
      </span>
      {onDelete && (
        <button type="button" className="zb-tx-trash" aria-label={`Delete ${tx.vendor}`} title="Delete" onClick={(e) => { e.stopPropagation(); onDelete(tx); }}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5" />
          </svg>
        </button>
      )}
    </div>
  );
}

function byMonth(txns) {
  const map = new Map();
  [...txns]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .forEach((t) => {
      const label = new Date(t.date).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      if (!map.has(label)) map.set(label, []);
      map.get(label).push(t);
    });
  return [...map.entries()];
}

export default function TransactionsTab({ lists, bank, sourceOf, lineNames, suggest, onOpen, onAssign, onArchive, onRestore, onUntrack, dnd }) {
  const [tab, setTab] = useState('new');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(() => new Set());

  const q = query.trim().toLowerCase();
  const visible = lists[tab].filter(
    (t) => !q || t.vendor.toLowerCase().includes(q) || formatMoneyCents(t.amount).includes(q)
  );
  const picked = lists.new.filter((t) => selected.has(txKey(t)));

  const toggle = (tx) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(txKey(tx))) next.delete(txKey(tx));
      else next.add(txKey(tx));
      return next;
    });

  // Dragging a checked row drags every checked row with it.
  const startDrag = (e, tx) => dnd.startTx(e, selected.has(txKey(tx)) ? picked : [tx]);

  return (
    <div
      className={`zb-transactions${dnd.draggingTracked ? ' can-untrack' : ''}`}
      onDragOver={(e) => dnd.draggingTracked && e.preventDefault()}
      onDrop={(e) => dnd.dropUntrack(e)}
    >
      <div className="zb-tabs">
        {[['new', 'New'], ['tracked', 'Tracked'], ['deleted', 'Deleted']].map(([id, label]) => (
          <button type="button" key={id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); setSelected(new Set()); }}>
            {label}
            {id === 'new' && lists.new.length > 0 && <em>{lists.new.length}</em>}
          </button>
        ))}
      </div>

      <input className="zb-search" type="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />

      {dnd.draggingTracked && <div className="zb-hint">Drop here to move back to New</div>}
      {bank.status && <div className="zb-error">{bank.status}</div>}

      {tab === 'new' && picked.length > 0 && (
        <div className="zb-selectbar">
          <span>{picked.length} selected · drag onto a budget item</span>
          <button type="button" className="zb-link" onClick={() => { picked.forEach(onArchive); setSelected(new Set()); }}>Delete</button>
          <button type="button" className="zb-link" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {visible.length === 0 && (
        <div className="zb-empty">{bank.loading ? 'Loading transactions…' : q ? 'No matches' : 'No transactions'}</div>
      )}

      {byMonth(visible).map(([label, rows]) => (
        <div key={label}>
          <h3 className="zb-txmonth">{label}</h3>
          {rows.map((tx) => {
            const key = txKey(tx);
            const hint = tab === 'new' ? suggest(tx) : null;
            return (
              <TxRow
                key={key}
                tx={tx}
                onOpen={onOpen}
                onDragStart={tab === 'deleted' ? undefined : tab === 'new' ? startDrag : (e, t) => dnd.startTracked(e, t)}
                onDragEnd={dnd.end}
                onDelete={tab === 'new' ? onArchive : undefined}
                sub={tab === 'tracked' ? lineNames(tx) : sourceOf(tx)}
                checkbox={
                  tab === 'new' && (
                    <input type="checkbox" checked={selected.has(key)} aria-label={`Select ${tx.vendor}`} onClick={(e) => e.stopPropagation()} onChange={() => toggle(tx)} />
                  )
                }
              >
                <div className="zb-tx-actions" onClick={(e) => e.stopPropagation()}>
                  {hint && (
                    <button type="button" className="zb-chip" onClick={() => onAssign(tx, hint)}>
                      Track to {hint.name} ✓
                    </button>
                  )}
                  {tab === 'tracked' && <button type="button" className="zb-link hide" onClick={() => onUntrack(tx)}>Move to New</button>}
                  {tab === 'deleted' && <button type="button" className="zb-link" onClick={() => onRestore(tx)}>Restore</button>}
                </div>
              </TxRow>
            );
          })}
        </div>
      ))}

      {bank.accounts.length > 0 && (
        <button type="button" className="zb-link zb-sync" onClick={bank.sync} disabled={bank.syncing}>
          {bank.syncing ? 'Syncing…' : 'Sync bank transactions'}
        </button>
      )}
    </div>
  );
}

'use client';

import TrashIcon from '../TrashIcon';
import { dueDaysOf, formatMoneyCents, ordinal } from '../../lib/budget';
import { itemRemaining, sectionOf } from '../../lib/ledger';
import MoneyField from './MoneyField';

const short = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
};

// How much of a line's money is still available (0–1), for the progress bar.
function fraction(cat, item, showSpent) {
  const planned = (Number(item.planned) || 0) + (sectionOf(cat) === 'savings' ? Number(item.startBalance) || 0 : 0);
  if (planned <= 0) return 0;
  const part = showSpent ? Number(item.spent) || 0 : planned - (Number(item.spent) || 0);
  return Math.max(0, Math.min(1, part / planned));
}

export default function GroupCard({
  cat,
  month,
  nested,
  percent,
  showSpent,
  onToggleColumn,
  selectedKey,
  dnd,
  actions,
}) {
  const isIncome = cat.type === 'income';
  const columnLabel = isIncome ? (showSpent ? 'Received' : 'Remaining') : showSpent ? 'Spent' : 'Remaining';
  const columnValue = (item) => (showSpent ? Number(item.spent) || 0 : itemRemaining(cat, item));
  const totalPlanned = cat.items.reduce((s, i) => s + (Number(i.planned) || 0), 0);
  const total = cat.items.reduce((s, i) => s + columnValue(i), 0);

  return (
    <section
      className={`zb-group${nested ? ' nested' : ''}${dnd.over === `cat:${cat.id}` ? ' cat-over' : ''}`}
      onDragOver={(e) => dnd.overCategory(e, cat)}
      onDrop={(e) => dnd.dropCategory(e, cat)}
    >
      <header className="zb-group-head">
        <div className="zb-group-name">
          {nested && (
            <span className="zb-grip" draggable onDragStart={(e) => dnd.startCategory(e, cat.id)} onDragEnd={dnd.end} title="Drag to reorder">
              ⠿
            </span>
          )}
          <input value={cat.name} size={Math.max(cat.name.length, 4)} aria-label="Group name" onChange={(e) => actions.renameCategory(cat.id, e.target.value)} />
          {percent != null && <span className="zb-pct">{percent}%</span>}
          {nested && (
            <button type="button" className="zb-icon hide" onClick={() => actions.askDeleteCategory(cat)} title="Delete group">
              ×
            </button>
          )}
        </div>
        <span className="zb-col">
          {nested ? '' : <b>{formatMoneyCents(totalPlanned)}</b>}
          Planned
        </span>
        <button type="button" className="zb-col toggle" onClick={onToggleColumn}>
          {nested ? '' : <b>{formatMoneyCents(total)}</b>}
          {columnLabel} ⌄
        </button>
      </header>

      <div className="zb-group-body">
        {cat.items.map((item) => {
          const key = `${cat.id}:${item.id}`;
          const value = columnValue(item);
          const due = dueDaysOf(item);
          return (
            <div
              key={item.id}
              data-drop={key}
              className={`zb-line${selectedKey === key ? ' selected' : ''}${dnd.over === key ? ' dragover' : ''}${dnd.canTake(cat) ? ' droppable' : ''}`}
              onClick={() => actions.openItem(cat.id, item.id)}
              onDragOver={(e) => dnd.overItem(e, cat, item.id)}
              onDragLeave={(e) => dnd.leave(e, key)}
              onDrop={(e) => dnd.dropItem(e, cat, item.id)}
            >
              <div className="zb-line-row">
                <span className="zb-grip" draggable onClick={(e) => e.stopPropagation()} onDragStart={(e) => dnd.startItem(e, cat.id, item.id)} onDragEnd={dnd.end} title="Drag to reorder">
                  ⠿
                </span>
                <div className="zb-line-name">
                  {sectionOf(cat) === 'savings' && <span className="zb-fund" title="Fund">◔</span>}
                  <input
                    value={item.name}
                    placeholder="Name this item"
                    autoFocus={item.id === actions.addedId}
                    size={Math.max((item.name || 'Name this item').length, 6)}
                    aria-label="Item name"
                    onClick={(e) => e.stopPropagation()}
                    onFocus={() => actions.openItem(cat.id, item.id)}
                    onChange={(e) => actions.updateItem(cat.id, item.id, 'name', e.target.value)}
                  />
                  {due.length > 0 && (
                    <small>
                      {isIncome ? 'Expected' : 'Due'}: {due.map((d) => `${short(month)} ${ordinal(d)}`).join(', ')}
                    </small>
                  )}
                </div>
                <button type="button" className="zb-icon zb-tx-trash hide" title="Delete item" aria-label={`Delete ${item.name || 'item'}`} onClick={(e) => { e.stopPropagation(); actions.deleteItem(cat.id, item.id); }}>
                  <TrashIcon />
                </button>
                <MoneyField label="Planned" value={item.planned} onCommit={(v) => actions.updateItem(cat.id, item.id, 'planned', v)} />
                <span className={`zb-value${value < 0 && !(isIncome && !showSpent) ? ' neg' : ''}`}>
                  {isIncome && !showSpent && value < 0 ? `+${formatMoneyCents(-value)}` : formatMoneyCents(value)}
                </span>
              </div>
              <div className={`zb-bar${value < 0 && !isIncome && !showSpent ? ' over' : ''}`}>
                <i style={{ width: `${fraction(cat, item, showSpent || isIncome) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      <footer className="zb-group-foot">
        <button type="button" className="zb-link" onClick={() => actions.addItem(cat.id)}>
          ⊕ {isIncome ? 'Add Income' : cat.id === 'debt' ? 'Add Debt' : 'Add Item'}
        </button>
        {nested && (
          <>
            <b>{formatMoneyCents(totalPlanned)}</b>
            <b>{formatMoneyCents(total)}</b>
          </>
        )}
      </footer>
    </section>
  );
}

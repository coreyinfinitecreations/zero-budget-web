'use client';

import { dueDaysOf, formatMoneyCents, ordinal } from '../../lib/budget';
import { itemRemaining, sectionOf } from '../../lib/ledger';
import CalendarPicker from '../CalendarPicker';
import MoneyField from './MoneyField';
import { TxRow } from './TransactionsTab';

export default function ItemPanel({ cat, item, month, activity, onClose, actions, onOpenTx, onUntrack, dnd }) {
  const isIncome = cat.type === 'income';
  const fund = sectionOf(cat) === 'savings';
  const remaining = itemRemaining(cat, item);
  const [dollars, cents] = formatMoneyCents(Math.abs(remaining)).split('.');
  const available = (Number(item.planned) || 0) + (fund ? Number(item.startBalance) || 0 : 0);
  const due = dueDaysOf(item);

  return (
    <div className="zb-card zb-detail">
      <div className={`zb-detail-head${remaining < 0 && !isIncome ? ' over' : ''}`}>
        <button type="button" className="zb-x" onClick={onClose} aria-label="Close">×</button>
        <h2>{item.name || 'Untitled'}</h2>
        <span>{isIncome ? (remaining < 0 ? 'Extra' : 'Left to receive') : remaining < 0 ? 'Overspent' : 'Remaining'}</span>
        <div className="zb-big">
          {dollars}
          <sup>{cents}</sup>
        </div>
        <span>
          {formatMoneyCents(item.spent)} {isIncome ? 'received' : fund ? 'spent' : 'spent'} of {formatMoneyCents(available)}
        </span>
      </div>

      <div className="zb-detail-row">
        <span>Planned this month</span>
        <MoneyField label="Planned" value={item.planned} onCommit={(v) => actions.updateItem(cat.id, item.id, 'planned', v)} />
      </div>
      {fund && (
        <div className="zb-detail-row">
          <span>Starting balance</span>
          <MoneyField label="Starting balance" value={item.startBalance || 0} onCommit={(v) => actions.updateItem(cat.id, item.id, 'startBalance', v)} />
        </div>
      )}

      <details className="zb-detail-section">
        <summary>
          {isIncome ? 'Expected date' : 'Due date'}
          <em>{due.length ? due.map(ordinal).join(', ') : 'None'}</em>
        </summary>
        <CalendarPicker currentMonth={month} item={item} isIncome={isIncome} onUpdate={(field, v) => actions.updateItem(cat.id, item.id, field, v)} />
      </details>

      <textarea className="zb-note" placeholder="Add a note" value={item.note || ''} onChange={(e) => actions.updateItem(cat.id, item.id, 'note', e.target.value)} />

      <h3 className="zb-txmonth">Activity this month</h3>
      {activity.length === 0 && <div className="zb-empty">No transactions yet</div>}
      {activity.map(({ tx, amount, split }) => (
        <TxRow key={`${tx.source}:${tx.id}`} tx={{ ...tx, amount }} sub={split ? `Split · ${formatMoneyCents(tx.amount)} total` : ''} onOpen={() => onOpenTx(tx)} onDragStart={(e) => dnd.startTracked(e, tx)} onDragEnd={dnd.end}>
          <div className="zb-tx-actions">
            <button type="button" className="zb-link hide" onClick={(e) => { e.stopPropagation(); onUntrack(tx); }}>Move to New</button>
          </div>
        </TxRow>
      ))}
      {activity.length > 0 && <div className="zb-hint quiet">Drag a transaction onto another item to move it.</div>}

      <button type="button" className="zb-link danger zb-delete-item" onClick={() => actions.deleteItem(cat.id, item.id)}>
        Delete item
      </button>
    </div>
  );
}

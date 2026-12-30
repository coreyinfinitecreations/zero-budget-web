'use client';

import { dueDaysOf, formatMoneyCents, ordinal, roundMoney } from '../../lib/budget';
import { debtSummary, itemRemaining, sectionOf } from '../../lib/ledger';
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
  const debt = sectionOf(cat) === 'debt' ? debtSummary(item, month) : null;
  const set = (field) => (v) => actions.updateItem(cat.id, item.id, field, v);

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
      {debt && (
        <>
          <div className="zb-detail-row">
            <span>
              Minimum payment
              {debt.belowMinimum && <small className="zb-warn">Planned is below this</small>}
            </span>
            <MoneyField label="Minimum payment" value={item.minPayment || 0} onCommit={set('minPayment')} />
          </div>
          <div className="zb-detail-row">
            <span>Current balance</span>
            {/* Stored as the balance going into the month, so tracked payments lower it. */}
            <MoneyField label="Current balance" value={debt.current} onCommit={(v) => set('debtBalance')(roundMoney(v + (Number(item.spent) || 0)))} />
          </div>
          <div className="zb-detail-row">
            <span>Original balance</span>
            <MoneyField label="Original balance" value={item.debtTotal || 0} onCommit={set('debtTotal')} />
          </div>
          <div className="zb-detail-row">
            <span>Interest rate (APR)</span>
            <MoneyField label="Interest rate" value={item.apr || 0} onCommit={set('apr')} format={(v) => `${Number(v) || 0}%`} />
          </div>
          {debt.paidPercent !== null && (
            <div className="zb-detail-row">
              <span>Paid off</span>
              <b>{debt.paidPercent}%</b>
            </div>
          )}
          {debt.payoff && (
            <div className="zb-detail-row">
              <span>Estimated payoff</span>
              <b>{debt.payoff}</b>
            </div>
          )}
        </>
      )}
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

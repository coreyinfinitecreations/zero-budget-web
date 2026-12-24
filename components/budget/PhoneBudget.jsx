'use client';

import Link from 'next/link';
import { useState } from 'react';
import Modal from '../Modal';
import MoneyField from './MoneyField';
import MonthPicker from './MonthPicker';
import { dueDaysOf, formatMoneyCents, getMonthKey, ordinal } from '../../lib/budget';
import { itemRemaining, sectionOf, SECTION_DEFS } from '../../lib/ledger';

const COLUMNS = [['planned', 'Planned'], ['spent', 'Spent'], ['remaining', 'Remaining']];
const num = (v) => Number(v) || 0;
const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0);
const valueOf = (cat, item, column) =>
  column === 'planned' ? num(item.planned) : column === 'spent' ? num(item.spent) : itemRemaining(cat, item);

// Planned and Spent fill as money is used; Remaining shows what is left.
function fraction(cat, item, column) {
  const planned = num(item.planned) + (sectionOf(cat) === 'savings' ? num(item.startBalance) : 0);
  if (planned <= 0) return 0;
  const part = column === 'remaining' && cat.type !== 'income' ? planned - num(item.spent) : num(item.spent);
  return Math.max(0, Math.min(1, part / planned));
}

function Group({ cat, month, column, actions, onSeeMore }) {
  const short = new Date(`${month}-01T12:00:00`).toLocaleDateString('en-US', { month: 'short' });
  const income = cat.type === 'income';
  return (
    <section className="zp-section">
      <header>
        <div>
          <h2>{cat.name}</h2>
          <button type="button" className="zp-more" onClick={onSeeMore}>See more →</button>
        </div>
        <b>{formatMoneyCents(sum(cat.items, (i) => valueOf(cat, i, column)))}</b>
      </header>
      <div className="zp-lines">
        {cat.items.map((item) => {
          const value = valueOf(cat, item, column);
          const due = dueDaysOf(item);
          const over = column === 'remaining' && value < 0 && !income;
          return (
            <div key={item.id} data-drop={`${cat.id}:${item.id}`} className="zp-line" onClick={() => actions.openItem(cat.id, item.id)}>
              <div className="zp-row">
                <span className={item.name ? '' : 'empty'}>
                  {item.name || 'Name this item'}
                  {due.length > 0 && (
                    <small>{income ? 'Expected' : 'Due'}: {due.map((d) => `${short} ${ordinal(d)}`).join(', ')}</small>
                  )}
                </span>
                {column === 'planned' ? (
                  <span className="zp-amount" onClick={(e) => e.stopPropagation()}>
                    <MoneyField value={item.planned} onCommit={(v) => actions.updateItem(cat.id, item.id, 'planned', v)} label={`Planned for ${item.name}`} />
                  </span>
                ) : (
                  <span className={`zp-value${over ? ' over' : ''}`}>
                    {income && column === 'remaining' && value < 0 ? `+${formatMoneyCents(-value)}` : formatMoneyCents(value)}
                  </span>
                )}
              </div>
              <div className={`zp-bar${over ? ' over' : ''}`}>
                <i style={{ width: `${fraction(cat, item, column) * 100}%` }} />
              </div>
            </div>
          );
        })}
        <button type="button" className="zp-add" onClick={() => actions.addItem(cat.id)}>
          ⊕ {income ? 'Add Income' : cat.id === 'debt' ? 'Add Debt' : 'Add Item'}
        </button>
      </div>
    </section>
  );
}

export default function PhoneBudget({
  month, setMonth, budgets, exists, categories, totals, goals, focusGoalId, onFocusGoal,
  onToggleTray, onAdd, actions, onAddSection, onAddGroup, onMoveGroup, onStart, previousLabel, onReset, onDownload,
}) {
  const [column, setColumn] = useState('planned');
  const [groupId, setGroupId] = useState(null);
  const [picking, setPicking] = useState(false);
  const left = Math.round(totals.remaining * 100) / 100;
  const focus = goals.find((g) => g.id === focusGoalId);
  const listed = focus ? [focus, ...goals.filter((g) => g !== focus)] : goals;
  const group = categories.find((c) => c.id === groupId);
  const income = categories.filter((c) => c.type === 'income');
  const received = sum(income, (c) => sum(c.items, (i) => num(i.spent)));
  const ring = totals.plannedIncome > 0 ? Math.min(1, received / totals.plannedIncome) : 0;
  const hasCashflow = categories.some((c) => c.items.some((i) => dueDaysOf(i).length));
  const inSection = (s) => categories.filter((c) => sectionOf(c) === s);
  const card = (cat) => <Group key={cat.id} cat={cat} month={month} column={column} actions={actions} onSeeMore={() => setGroupId(cat.id)} />;
  const section = (s) =>
    inSection(s).length ? (
      inSection(s).map(card)
    ) : (
      <button type="button" className="zp-add-card" onClick={() => onAddSection(s)}>⊕ Add {SECTION_DEFS[s].name}</button>
    );

  return (
    <div className="zp">
      <header className="zp-header">
        <div className="zp-title">
          <MonthPicker month={month} budgets={budgets} onChange={setMonth} />
          {exists && (
            <>
              <button type="button" className="zp-head-btn" onClick={onToggleTray} aria-label="Transactions to track">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 20V4M4 8l4-4 4 4M16 4v16M12 16l4 4 4-4" />
                </svg>
              </button>
              <button type="button" className="zp-head-btn" onClick={onAdd} aria-label="Add transaction">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 4v16M4 12h16" />
                </svg>
              </button>
            </>
          )}
        </div>
        {exists && (
          <div className="zp-seg">
            {COLUMNS.map(([id, label]) => (
              <button type="button" key={id} className={column === id ? 'on' : ''} onClick={() => setColumn(id)}>{label}</button>
            ))}
          </div>
        )}
      </header>

      {exists && (
        <div className="zp-left">
          {left === 0 ? (
            <span>Every dollar is budgeted 🎉</span>
          ) : (
            <span>
              <b className={left < 0 ? 'over' : ''}>{formatMoneyCents(Math.abs(left))}</b> {left < 0 ? 'over budget' : 'left to budget'}
            </span>
          )}
        </div>
      )}

      {month < getMonthKey(new Date()) && (
        <div className="zp-past">
          You are viewing a past month
          <button type="button" className="zp-more" onClick={() => setMonth(getMonthKey(new Date()))}>Today</button>
        </div>
      )}

      {!exists ? (
        <div className="zp-card zp-start">
          <h2>Let’s build your budget</h2>
          {previousLabel && <button type="button" className="zp-solid" onClick={() => onStart(true)}>Copy {previousLabel}</button>}
          <button type="button" className="zp-more" onClick={() => onStart(false)}>Start fresh</button>
        </div>
      ) : (
        <>
          <div className="zp-tiles">
            <Link href="/budget?view=insights" className="zp-card">
              <span className="zp-ring" style={{ '--p': `${ring * 360}deg` }}><i>$</i></span>
              <span>Planned<br />Income</span>
              <strong>{formatMoneyCents(totals.plannedIncome)}</strong>
            </Link>
            <div className="zp-card">
              <svg className="zp-flow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 11a8 8 0 0 0-14-5M4 13a8 8 0 0 0 14 5M6 2v4h4M18 22v-4h-4M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5" />
              </svg>
              <span>Monthly<br />Cash Flow</span>
              <Link href="/cashflow" className="zp-outline">{hasCashflow ? 'View' : 'Set Up'}</Link>
            </div>
          </div>

          <section className="zp-section">
            <header>
              <div>
                <h2>Goals</h2>
                <Link href="/goals" className="zp-more">See more →</Link>
              </div>
            </header>
            <div className="zp-lines zp-goal">
              {listed.map((g) => (
                <div key={g.id} className="zp-goal-row">
                  <h3>{g.name}{focus === g && <small>Focus goal</small>}</h3>
                  <p>{formatMoneyCents(num(g.saved))} saved of {formatMoneyCents(num(g.target))}{g.linkedName ? ` · ${g.linkedName}` : ''}</p>
                  <div className="zp-bar"><i style={{ width: `${num(g.target) > 0 ? Math.min(100, (num(g.saved) / num(g.target)) * 100) : 0}%` }} /></div>
                </div>
              ))}
              {goals.length === 0 ? (
                <>
                  <h3>Add your first goal</h3>
                  <p>Track something you’re saving for while you budget.</p>
                  <Link href="/goals" className="zp-more">Create a goal →</Link>
                </>
              ) : (
                <button type="button" className="zp-more" onClick={() => setPicking(true)}>{focus ? 'Change focus goal' : 'Set my focus goal'}</button>
              )}
            </div>
          </section>

          {section('income')}
          {section('giving')}
          {section('savings')}
          {inSection('spending').map(card)}
          <button type="button" className="zp-add-card" onClick={onAddGroup}>⊕ Add Spending Group</button>
          {section('debt')}
          <div className="zp-foot">
            <button type="button" className="zp-more danger" onClick={onReset}>Reset Budget</button>
            <button type="button" className="zp-more" onClick={onDownload}>Download CSV</button>
          </div>
        </>
      )}

      {picking && (
        <Modal title="Focus goal" onClose={() => setPicking(false)}>
          <div className="zb-modal-body">
            {goals.map((g) => (
              <button type="button" key={g.id} className="zp-choice" onClick={() => { onFocusGoal(g.id); setPicking(false); }}>
                {g.name}<span>{formatMoneyCents(num(g.saved))} of {formatMoneyCents(num(g.target))}</span>
              </button>
            ))}
            {goals.length === 0 && <p>You don’t have any goals yet.</p>}
            <Link href="/goals" className="zp-more">{goals.length ? 'Manage goals →' : 'Create a goal →'}</Link>
          </div>
        </Modal>
      )}

      {group && (
        <Modal title={group.name || 'Group'} onClose={() => setGroupId(null)}>
          <div className="zb-modal-body">
            <input className="zp-input" aria-label="Group name" value={group.name} onChange={(e) => actions.renameCategory(group.id, e.target.value)} />
            {COLUMNS.map(([id, label]) => (
              <div className="zp-total" key={id}>
                {label}<b>{formatMoneyCents(sum(group.items, (i) => valueOf(group, i, id)))}</b>
              </div>
            ))}
            <button type="button" className="zp-more" onClick={() => actions.addItem(group.id)}>⊕ Add item</button>
            {sectionOf(group) === 'spending' && (
              <>
                <button type="button" className="zp-more" onClick={() => onMoveGroup(group.id, -1)}>Move group up</button>
                <button type="button" className="zp-more" onClick={() => onMoveGroup(group.id, 1)}>Move group down</button>
                <button type="button" className="zp-more danger" onClick={() => { setGroupId(null); actions.askDeleteCategory(group); }}>Delete group</button>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

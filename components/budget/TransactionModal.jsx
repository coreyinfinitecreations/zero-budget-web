'use client';

import { useState } from 'react';
import { formatMoneyCents, roundMoney, sanitizeMoneyDraft } from '../../lib/budget';
import { canDrop, txKey } from '../../lib/ledger';
import { accountLabel } from '../../lib/useBank';
import Modal from '../Modal';

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// Add a transaction, or edit one (`edit` = { tx, parts, meta }).
export default function TransactionModal({ edit, preset, categories, month, bank, sourceOf, rule, onForgetRule, onSave, onDelete, onClose }) {
  const tx = edit?.tx;
  const locked = tx?.source === 'plaid'; // bank facts can't be changed
  const [type, setType] = useState(tx?.type || preset?.type || 'expense');
  const [amount, setAmount] = useState(tx ? String(tx.amount) : '');
  const [date, setDate] = useState(tx ? String(tx.date).slice(0, 10) : today());
  const [vendor, setVendor] = useState(tx?.vendor || '');
  const [accountName, setAccountName] = useState(tx?.accountName || '');
  const [parts, setParts] = useState(() =>
    edit
      ? edit.parts.map((p) => ({ value: `${p.categoryId}::${p.itemId}`, amount: String(p.amount) }))
      : preset?.value
        ? [{ value: preset.value, amount: '' }]
        : []
  );
  const [more, setMore] = useState(!!(edit?.meta?.note || edit?.meta?.checkNo));
  const [note, setNote] = useState(edit?.meta?.note || '');
  const [checkNo, setCheckNo] = useState(edit?.meta?.checkNo || '');
  const [another, setAnother] = useState(false);
  const [touched, setTouched] = useState(false);

  const total = roundMoney(Number(amount) || 0);
  const groups = categories.filter((c) => c.items.length > 0 && canDrop({ type }, c));
  const allowed = new Set(groups.flatMap((c) => c.items.map((i) => `${c.id}::${i.id}`)));
  const lines = parts.filter((p) => allowed.has(p.value));
  const split = lines.length > 1;
  const assigned = roundMoney(lines.reduce((s, p) => s + (Number(p.amount) || 0), 0));
  const left = roundMoney(total - assigned);
  const valid = total > 0 && vendor.trim() && date && (!split || (left === 0 && lines.every((p) => Number(p.amount) > 0)));
  const nameOf = (value) => {
    const [c, i] = value.split('::');
    const cat = categories.find((x) => x.id === c);
    return cat?.items.find((x) => String(x.id) === i)?.name || 'Untitled';
  };

  const addPart = (value) => {
    if (!value || lines.some((p) => p.value === value)) return;
    const next = [...lines, { value, amount: '' }];
    if (next.length === 2) next[0] = { ...next[0], amount: '' };
    setParts(next);
  };

  const submit = (e) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    onSave(
      {
        vendor: vendor.trim(),
        amount: total,
        type,
        // keep the stored timestamp when the day didn't change
        date: tx && String(tx.date).slice(0, 10) === date ? tx.date : new Date(`${date}T12:00:00`).toISOString(),
        accountName,
      },
      lines.map((p) => {
        const [categoryId, itemId] = p.value.split('::');
        const item = categories.find((c) => c.id === categoryId).items.find((i) => String(i.id) === itemId);
        return { categoryId, itemId: item.id, amount: split ? Number(p.amount) : total };
      }),
      { note: note.trim(), checkNo: checkNo.trim() }
    );
    if (!edit && another) {
      setAmount('');
      setVendor('');
      setParts([]);
      setNote('');
      setCheckNo('');
      setTouched(false);
    } else onClose();
  };

  const title = edit ? 'Edit Transaction' : type === 'income' ? 'Add Income' : 'Add Expense';

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="zb-modal-body">
          <div className="zb-seg">
            {[['expense', '− Expense'], ['income', '+ Income']].map(([id, label]) => (
              <button type="button" key={id} disabled={locked} className={type === id ? 'on' : ''} onClick={() => setType(id)}>
                {label}
              </button>
            ))}
          </div>

          <input className="zb-amount" type="text" inputMode="decimal" placeholder="$0.00" aria-label="Amount" autoFocus={!edit} readOnly={locked} value={amount} onChange={(e) => setAmount(sanitizeMoneyDraft(e.target.value))} />
          {touched && !(total > 0) && <div className="zb-error">Please enter an amount for this transaction.</div>}

          <div className="zb-row">
            <input className="zb-field date" type="date" aria-label="Date" readOnly={locked} value={date} onChange={(e) => setDate(e.target.value)} />
            <input className="zb-field" placeholder="Where did you spend this money?" aria-label="Merchant" readOnly={locked} value={vendor} onChange={(e) => setVendor(e.target.value)} />
          </div>
          {touched && !vendor.trim() && <div className="zb-error">Please enter a merchant.</div>}

          {locked ? (
            <div className="zb-muted">
              {sourceOf(tx)}
              {tx.plaidCategory ? ` · ${tx.plaidCategory}` : ''}
            </div>
          ) : (
            <select className="zb-field" aria-label="Account" value={accountName} onChange={(e) => setAccountName(e.target.value)}>
              <option value="">Choose Account</option>
              {[...bank.accounts.map(accountLabel), ...bank.manualAccounts.map((a) => a.name)].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
              {accountName && ![...bank.accounts.map(accountLabel), ...bank.manualAccounts.map((a) => a.name)].includes(accountName) && (
                <option value={accountName}>{accountName}</option>
              )}
            </select>
          )}

          <h3>Budget Items</h3>
          {split &&
            lines.map((p, n) => (
              <div className="zb-row zb-split" key={p.value}>
                <span>{nameOf(p.value)}</span>
                <input className="zb-field" type="text" inputMode="decimal" placeholder="$0.00" aria-label={`Amount for ${nameOf(p.value)}`} value={p.amount} onChange={(e) => setParts(lines.map((x, i) => (i === n ? { ...x, amount: sanitizeMoneyDraft(e.target.value) } : x)))} />
                <button type="button" className="zb-icon" onClick={() => setParts(lines.filter((_, i) => i !== n))} aria-label="Remove">×</button>
              </div>
            ))}
          {!split && lines.length === 1 && (
            <div className="zb-row zb-split">
              <span>{nameOf(lines[0].value)}</span>
              <button type="button" className="zb-icon" onClick={() => setParts([])} aria-label="Remove">×</button>
            </div>
          )}
          {split && (
            <div className={left === 0 ? 'zb-muted' : 'zb-error'}>
              {left === 0 ? 'Fully split' : `${formatMoneyCents(Math.abs(left))} ${left > 0 ? 'left to split' : 'over the total'}`}
            </div>
          )}
          <select className="zb-field" aria-label="Budget item" value="" onChange={(e) => addPart(e.target.value)}>
            <option value="">{lines.length ? 'Add a Split' : 'Choose Budget Item(s)'}</option>
            {groups.map((c) => (
              <optgroup key={c.id} label={c.name}>
                {c.items.map((i) => (
                  <option key={i.id} value={`${c.id}::${i.id}`}>{i.name || 'Untitled'}</option>
                ))}
              </optgroup>
            ))}
          </select>
          {groups.length === 0 && <div className="zb-muted">No items in {month} yet.</div>}

          {rule && (
            <div className="zb-muted">
              “{tx.vendor}” is suggested for <b>{rule.name}</b>.{' '}
              <button type="button" className="zb-link" onClick={() => onForgetRule(tx.vendor)}>Stop suggesting</button>
            </div>
          )}

          <button type="button" className="zb-link" onClick={() => setMore((m) => !m)}>
            More Options {more ? '⌃' : '⌄'}
          </button>
          {more && (
            <>
              <input className="zb-field" placeholder="Check #" value={checkNo} onChange={(e) => setCheckNo(e.target.value)} />
              <textarea className="zb-field" placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
            </>
          )}
        </div>
        <div className="zb-modal-foot">
          {edit ? (
            <button type="button" className="zb-link danger" onClick={() => { onDelete(tx); onClose(); }}>Delete</button>
          ) : (
            <label>
              <input type="checkbox" checked={another} onChange={(e) => setAnother(e.target.checked)} /> Create another transaction
            </label>
          )}
          <button type="button" className="zb-link" onClick={onClose}>Cancel</button>
          <button type="submit" className={`zb-btn${valid ? '' : ' off'}`}>
            {edit ? 'Save' : type === 'income' ? 'Add Income' : 'Add Expense'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

'use client';

import { useState } from 'react';
import { formatMoneyCents, roundMoney, sanitizeMoneyDraft } from '../../lib/budget';

// A money value that turns into a text field when clicked.
export default function MoneyField({ value, onCommit, label, format = formatMoneyCents }) {
  const [draft, setDraft] = useState(null);

  if (draft === null) {
    return (
      <button
        type="button"
        className="zb-money"
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          setDraft(value ? String(value) : '');
        }}
      >
        {format(value)}
      </button>
    );
  }

  const commit = () => {
    onCommit(roundMoney(Number(draft) || 0));
    setDraft(null);
  };

  return (
    <input
      autoFocus
      className="zb-money editing"
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={draft}
      onClick={(e) => e.stopPropagation()}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(sanitizeMoneyDraft(e.target.value))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        else if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}

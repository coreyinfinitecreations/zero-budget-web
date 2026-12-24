'use client';

import { useState } from 'react';
import { formatMoney, formatMoneyCents } from '../../lib/budget';
import { itemRemaining } from '../../lib/ledger';

const COLORS = ['#f59f00', '#2774d1', '#12a594', '#8e5bd9', '#e8590c', '#d6336c', '#5c940d', '#1098ad', '#e03131', '#5f3dc4', '#495057', '#c2255c'];
const TABS = ['planned', 'spent', 'remaining'];

export default function SummaryTab({ categories, income, showPercentages }) {
  const [tab, setTab] = useState('planned');
  const rows = categories
    .filter((c) => c.type !== 'income')
    .map((c, i) => ({
      id: c.id,
      name: c.name,
      color: COLORS[i % COLORS.length],
      amount: c.items.reduce(
        (s, item) =>
          s + (tab === 'planned' ? Number(item.planned) || 0 : tab === 'spent' ? Number(item.spent) || 0 : itemRemaining(c, item)),
        0
      ),
    }));
  const total = rows.reduce((s, r) => s + Math.max(0, r.amount), 0);
  const R = 70;
  const C = 2 * Math.PI * R;
  let offset = 0;

  return (
    <div className="zb-summary">
      <svg viewBox="0 0 180 180" className="zb-donut" role="img" aria-label={`${tab} by budget group`}>
        <circle cx="90" cy="90" r={R} fill="none" stroke="var(--track)" strokeWidth="24" />
        {total > 0 &&
          rows.map((r) => {
            const len = (Math.max(0, r.amount) / total) * C;
            const el = (
              <circle key={r.id} cx="90" cy="90" r={R} fill="none" stroke={r.color} strokeWidth="24" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} transform="rotate(-90 90 90)" />
            );
            offset += len;
            return el;
          })}
        <text x="90" y="86" textAnchor="middle" className="zb-donut-label">INCOME</text>
        <text x="90" y="106" textAnchor="middle" className="zb-donut-value">{formatMoney(income)}</text>
      </svg>
      <div className="zb-tabs">
        {TABS.map((t) => (
          <button type="button" key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t.toUpperCase()}
          </button>
        ))}
      </div>
      <ul className="zb-legend">
        {rows.map((r) => (
          <li key={r.id}>
            <i style={{ background: r.color }} />
            <span>{r.name}</span>
            <b className={r.amount < 0 ? 'neg' : ''}>{formatMoneyCents(r.amount)}</b>
            {showPercentages && <em>({total > 0 ? Math.round((Math.max(0, r.amount) / total) * 100) : 0}%)</em>}
          </li>
        ))}
      </ul>
    </div>
  );
}

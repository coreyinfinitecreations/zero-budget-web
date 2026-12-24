'use client';

import { useEffect, useRef, useState } from 'react';
import { formatMonthLabel, getMonthKey, shiftMonth } from '../../lib/budget';

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function MonthPicker({ month, budgets, onChange }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const ref = useRef(null);
  const today = getMonthKey(new Date());
  const [name, y] = formatMonthLabel(month).split(' ');

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="zb-monthbar">
      <div className="zb-month" ref={ref}>
        <button
          type="button"
          className="zb-month-title"
          aria-expanded={open}
          onClick={() => {
            setYear(Number(month.slice(0, 4)));
            setOpen((o) => !o);
          }}
        >
          <strong>{name}</strong> {y} <span className="zb-caret">⌄</span>
        </button>
        {open && (
          <div className="zb-popover zb-monthpop">
            <div className="zb-year">
              <button type="button" onClick={() => setYear(year - 1)} aria-label="Previous year">‹</button>
              <strong>{year}</strong>
              <button type="button" onClick={() => setYear(year + 1)} aria-label="Next year">›</button>
            </div>
            <div className="zb-monthgrid">
              {NAMES.map((n, i) => {
                const key = `${year}-${String(i + 1).padStart(2, '0')}`;
                return (
                  <button
                    type="button"
                    key={key}
                    className={`${budgets[key] ? 'has' : ''} ${key === month ? 'on' : ''}`}
                    onClick={() => {
                      onChange(key);
                      setOpen(false);
                    }}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
            {month === today ? (
              <div className="zb-monthnote">You’re on the current month</div>
            ) : (
              <button
                type="button"
                className="zb-link zb-monthnote"
                onClick={() => {
                  onChange(today);
                  setOpen(false);
                }}
              >
                Go to current month
              </button>
            )}
          </div>
        )}
      </div>
      <div className="zb-arrows">
        <button type="button" onClick={() => onChange(shiftMonth(month, -1))} aria-label="Previous month">‹</button>
        <button type="button" onClick={() => onChange(shiftMonth(month, 1))} aria-label="Next month">›</button>
      </div>
    </div>
  );
}

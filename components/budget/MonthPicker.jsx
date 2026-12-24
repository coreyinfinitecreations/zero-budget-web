'use client';

import { useEffect, useRef, useState } from 'react';
import { formatMonthLabel, getMonthKey, shiftMonth } from '../../lib/budget';

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Thin outline chevron, drawn so it centres with the text (text glyphs sit on the baseline).
const PATHS = { down: 'm6 9 6 6 6-6', left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6' };
function Chevron({ dir, className = '' }) {
  return (
    <svg className={`zb-chevron ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[dir]} />
    </svg>
  );
}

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
          <span>
            <strong>{name}</strong> {y}
          </span>
          <Chevron dir="down" className="zb-caret" />
        </button>
        {open && (
          <div className="zb-popover zb-monthpop">
            <div className="zb-year">
              <button type="button" onClick={() => setYear(year - 1)} aria-label="Previous year"><Chevron dir="left" /></button>
              <strong>{year}</strong>
              <button type="button" onClick={() => setYear(year + 1)} aria-label="Next year"><Chevron dir="right" /></button>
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
        <button type="button" onClick={() => onChange(shiftMonth(month, -1))} aria-label="Previous month"><Chevron dir="left" /></button>
        <button type="button" onClick={() => onChange(shiftMonth(month, 1))} aria-label="Next month"><Chevron dir="right" /></button>
      </div>
    </div>
  );
}

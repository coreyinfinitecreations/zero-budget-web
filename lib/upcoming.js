// Upcoming expenses are kept in the shared budget document as `upcoming`, so
// everyone on the account sees the same list. Dates are "YYYY-MM-DD" strings.

import { roundMoney } from './budget';

const parse = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function todayIso(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function daysUntil(iso, today) {
  return Math.round((parse(iso) - parse(today)) / 86400000);
}

export function dayLabel(iso) {
  return parse(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function whenLabel(days) {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

// What to put away each month from this one up to the month before it's due.
export function monthlySetAside(item, today) {
  const left = Math.max(0, roundMoney(item.amount - (item.saved || 0)));
  const due = parse(item.date);
  const now = parse(today);
  const months = Math.max(0, (due.getFullYear() - now.getFullYear()) * 12 + due.getMonth() - now.getMonth());
  return { left, months, perMonth: Math.ceil((left / Math.max(1, months)) * 100) / 100 };
}

// Open expenses by planned month (anything past its date first), then finished ones.
export function groupUpcoming(list, today) {
  const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
  const groups = [];
  for (const item of sorted.filter((x) => !x.done)) {
    const key = item.date < today ? 'overdue' : item.date.slice(0, 7);
    let group = groups.find((g) => g.key === key);
    if (!group) groups.push((group = { key, items: [], total: 0 }));
    group.items.push(item);
    group.total = roundMoney(group.total + item.amount);
  }
  return { groups, done: sorted.filter((x) => x.done).reverse() };
}

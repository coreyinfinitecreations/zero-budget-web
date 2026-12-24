import { formatMonthLabel } from './budget';
import { itemRemaining, partsOf, sectionOf } from './ledger';

const cell = (v) => {
  let s = String(v ?? '');
  // stop spreadsheet apps treating bank text as a formula
  if (/^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// One month's budget lines, then the transactions tracked to them.
export function budgetCsv(doc, month, plaidTxns = []) {
  const cats = doc.budgets?.[month] || [];
  const rows = [['Month', 'Section', 'Group', 'Item', 'Planned', 'Spent/Received', 'Remaining']];
  cats.forEach((c) =>
    c.items.forEach((i) =>
      rows.push([formatMonthLabel(month), sectionOf(c), c.name, i.name, i.planned, i.spent, itemRemaining(c, i)])
    )
  );
  const names = new Map();
  cats.forEach((c) => c.items.forEach((i) => names.set(`${c.id}:${i.id}`, `${c.name} / ${i.name}`)));
  rows.push([], ['Date', 'Merchant', 'Type', 'Amount', 'Budget item']);
  [
    ...(doc.transactions || []).filter((t) => !t.deleted).map((t) => ({ ...t, source: 'manual' })),
    ...plaidTxns,
  ].forEach((t) =>
    partsOf(doc, t, month)
      .filter((p) => p.month === month)
      .forEach((p) =>
        rows.push([String(t.date).slice(0, 10), t.vendor, t.type, p.amount, names.get(`${p.categoryId}:${p.itemId}`)])
      )
  );
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function downloadCsv(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

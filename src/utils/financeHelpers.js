export function formatNaira(amount) {
  const n = Number(amount || 0);
  if (!Number.isFinite(n)) return '₦0.00';
  const sign = n < 0 ? '-' : '';
  return `${sign}₦${Math.abs(n).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTransport(option) {
  if (option === 'one_way') return 'One-way';
  if (option === 'two_way') return 'Two-way';
  return 'No Transport';
}

export function formatPaymentMethod(method) {
  const map = {
    cash: 'Cash',
    bank_transfer: 'Bank Transfer',
    pos: 'POS Terminal',
    cheque: 'Cheque',
    other: 'Other',
  };
  return map[method] || method || '—';
}

export function invoiceStatusBadge(status) {
  const map = {
    paid: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    partial: 'bg-amber-50 text-amber-800 border-amber-200',
    issued: 'bg-sky-50 text-sky-800 border-sky-200',
    draft: 'bg-slate-100 text-slate-700 border-slate-300',
    void: 'bg-rose-50 text-rose-800 border-rose-200',
  };
  return map[status] || 'bg-slate-100 text-slate-700 border-slate-300';
}

export function invoiceStatusLabel(status) {
  const map = {
    paid: 'Paid in Full',
    partial: 'Partially Paid',
    issued: 'Issued / Unpaid',
    draft: 'Draft',
    void: 'Void',
  };
  return map[status] || status || '—';
}

export function receiptStatusBadge(status) {
  const map = {
    paid: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    partial: 'bg-amber-50 text-amber-800 border-amber-200',
    recorded: 'bg-sky-50 text-sky-800 border-sky-200',
    reversed: 'bg-rose-50 text-rose-800 border-rose-200',
  };
  return map[status] || 'bg-slate-100 text-slate-700 border-slate-300';
}

export function receiptStatusLabel(status) {
  const map = {
    paid: 'FULLY PAID',
    partial: 'PARTIAL PAYMENT',
    recorded: 'PAYMENT RECORDED',
    reversed: 'REVERSED',
  };
  return map[status] || String(status || 'RECORDED').toUpperCase();
}

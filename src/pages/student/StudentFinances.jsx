import { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import InvoiceDocument from '../../components/InvoiceDocument.jsx';
import ReceiptDocument from '../../components/ReceiptDocument.jsx';
import api from '../../services/api.js';
import {
  formatNaira,
  formatPaymentMethod,
  invoiceStatusBadge,
  invoiceStatusLabel,
  receiptStatusBadge,
  receiptStatusLabel,
} from '../../utils/financeHelpers.js';

export default function StudentFinances() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('invoices');
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/finance/my-summary')
      .then((res) => setData(res.data))
      .catch((e) => setError(e.response?.data?.error || 'Unable to load your financial records.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <PortalLayout title="Fees, Invoices & Receipts" breadcrumb="Student Portal / Finances">
        <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </PortalLayout>
    );
  }

  if (error || !data) {
    return (
      <PortalLayout title="Fees, Invoices & Receipts" breadcrumb="Student Portal / Finances">
        <div className="p-6 bg-white border border-rose-200 rounded-lg text-sm text-rose-700">
          {error || 'Unable to load financial information.'}
        </div>
      </PortalLayout>
    );
  }

  const { summary, invoices, payments, receipts, schoolConfig } = data;

  return (
    <PortalLayout title="Fees, Invoices & Receipts" breadcrumb="Student Portal / Finances">
      <div className="space-y-6">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Total Billed Fees</p>
            <p className="font-mono text-2xl font-bold text-slate-900 mt-2 tabular-nums">
              {formatNaira(summary.totalExpected)}
            </p>
            <p className="text-xs text-slate-500 mt-1">{invoices.length} issued invoice(s)</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Total Paid</p>
            <p className="font-mono text-2xl font-bold text-[#0A5C36] mt-2 tabular-nums">
              {formatNaira(summary.totalPaid)}
            </p>
            <p className="text-xs text-slate-500 mt-1">{receipts.length} receipt(s) issued</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Outstanding Balance</p>
            <p
              className={`font-mono text-2xl font-bold mt-2 tabular-nums ${
                summary.totalOutstanding > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {formatNaira(summary.totalOutstanding)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {summary.totalOutstanding > 0 ? 'Pay at school bursary or via bank transfer' : 'All issued fees cleared'}
            </p>
          </div>
        </section>

        {selectedInvoice && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-600">INVOICE PREVIEW — {selectedInvoice.invoiceNumber}</p>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Close Preview
              </button>
            </div>
            <InvoiceDocument
              invoice={selectedInvoice}
              schoolConfig={schoolConfig}
              payments={payments.filter((p) => String(p.invoiceId) === String(selectedInvoice._id))}
            />
          </div>
        )}

        {selectedReceipt && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-600">RECEIPT PREVIEW — {selectedReceipt.receiptNumber}</p>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Close Preview
              </button>
            </div>
            <ReceiptDocument receipt={selectedReceipt} schoolConfig={schoolConfig} />
          </div>
        )}

        <div className="inline-flex gap-1 p-1 bg-white border border-slate-200 rounded-md">
          {[
            { key: 'invoices', label: `Invoices (${invoices.length})` },
            { key: 'payments', label: `Payment History (${payments.length})` },
            { key: 'receipts', label: `Receipts (${receipts.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setSelectedInvoice(null);
                setSelectedReceipt(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded ${
                tab === t.key ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'invoices' ? (
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {invoices.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No fee invoices have been issued to your account yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-6 font-semibold">Invoice Ref</th>
                      <th className="py-3 px-4 font-semibold">Session / Term</th>
                      <th className="py-3 px-4 font-semibold text-right">Total Due</th>
                      <th className="py-3 px-4 font-semibold text-right">Paid</th>
                      <th className="py-3 px-4 font-semibold text-right">Balance</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-6 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {invoices.map((inv) => (
                      <tr key={inv._id}>
                        <td className="py-3 px-6 font-mono text-xs font-semibold text-slate-900">{inv.invoiceNumber}</td>
                        <td className="py-3 px-4 text-slate-700">
                          {inv.snapshotSessionName} · {inv.snapshotTermName}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNaira(inv.totalExpected)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0A5C36]">{formatNaira(inv.amountPaid)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">{formatNaira(inv.balance)}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${invoiceStatusBadge(inv.status)}`}>
                            {invoiceStatusLabel(inv.status)}
                          </span>
                        </td>
                        <td className="py-3 px-6 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReceipt(null);
                              setSelectedInvoice(inv);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                          >
                            <Eye className="w-3.5 h-3.5" /> View / PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : tab === 'payments' ? (
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {payments.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No payments have been recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-6 font-semibold">Date &amp; Ref</th>
                      <th className="py-3 px-4 font-semibold">Transaction Ref</th>
                      <th className="py-3 px-4 font-semibold">Method</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      <th className="py-3 px-6 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {payments.map((p) => (
                      <tr key={p._id}>
                        <td className="py-3 px-6 text-xs font-mono">
                          <span className="font-semibold block text-slate-900">{p.paymentReference}</span>
                          <span className="text-slate-500">{p.paymentDate}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600">{p.transactionReference || p.description || '—'}</td>
                        <td className="py-3 px-4 text-xs text-slate-700">{formatPaymentMethod(p.paymentMethod)}</td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                            p.amount < 0 ? 'text-rose-700' : 'text-[#0A5C36]'
                          }`}
                        >
                          {formatNaira(p.amount)}
                        </td>
                        <td className="py-3 px-6 text-xs font-semibold">
                          {p.entryType === 'reversal' ? 'Reversal' : p.isReversed ? 'Reversed' : 'Confirmed'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {receipts.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No payment receipts available yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-6 font-semibold">Receipt No.</th>
                      <th className="py-3 px-4 font-semibold">Invoice &amp; Date</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount Paid</th>
                      <th className="py-3 px-4 font-semibold text-right">Balance After</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-6 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {receipts.map((r) => (
                      <tr key={r._id}>
                        <td className="py-3 px-6 font-mono text-xs font-semibold text-slate-900">{r.receiptNumber}</td>
                        <td className="py-3 px-4 text-xs">
                          <span className="font-medium text-slate-900 block">{r.invoiceNumber || 'Direct Payment'}</span>
                          <span className="font-mono text-slate-500">{r.paymentDate}</span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#0A5C36] tabular-nums">
                          {formatNaira(r.currentPayment)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatNaira(r.outstandingBalance)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded border ${receiptStatusBadge(
                              r.paymentStatus
                            )}`}
                          >
                            {receiptStatusLabel(r.paymentStatus)}
                          </span>
                        </td>
                        <td className="py-3 px-6 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoice(null);
                              setSelectedReceipt(r);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                          >
                            <Eye className="w-3.5 h-3.5" /> View / PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </PortalLayout>
  );
}

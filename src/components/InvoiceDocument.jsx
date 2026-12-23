import { Download, Printer } from 'lucide-react';
import { SchoolCrest } from './BrandMark.jsx';
import {
  enrollmentTypeBadge,
  formatEnrollmentType,
  formatNaira,
  formatTransport,
  invoiceStatusBadge,
  invoiceStatusLabel,
} from '../utils/financeHelpers.js';
import { downloadInvoicePDF } from '../utils/pdfFinance.js';

export default function InvoiceDocument({ invoice, schoolConfig, payments = [] }) {
  if (!invoice) return null;

  const studentName = invoice.snapshotStudentName || invoice.studentId?.fullName || 'Student';
  const studentCode = invoice.snapshotStudentId || invoice.studentId?.studentId || '—';
  const className = `${invoice.snapshotClassName || invoice.classId?.name || ''}${
    invoice.snapshotArmName ? ` (${invoice.snapshotArmName})` : ''
  }`;
  const sessionTerm = `${invoice.snapshotSessionName || invoice.sessionId?.name || ''} · ${
    invoice.snapshotTermName || invoice.termId?.name || ''
  }`;

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-md"
        >
          <Printer className="w-4 h-4" />
          Print Invoice
        </button>
        <button
          type="button"
          onClick={() => downloadInvoicePDF(invoice, schoolConfig)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0A5C36] hover:bg-[#0E7344] rounded-md"
        >
          <Download className="w-4 h-4" />
          Download PDF
        </button>
      </div>

      <article className="report-card-sheet bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="bg-[#0A5C36] text-white px-6 py-6 border-b-4 border-[#B68D40]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <SchoolCrest className="w-12 h-12 shrink-0" />
              <div>
                <h2 className="font-serif text-2xl font-bold tracking-tight">
                  {schoolConfig?.schoolName || 'Crestview Academy'}
                </h2>
                <p className="text-xs text-slate-200 mt-0.5">
                  {schoolConfig?.address || 'Plot 12, Crestview Road, Ikeja, Lagos State, Nigeria'}
                </p>
                <p className="text-xs text-slate-300">
                  {schoolConfig?.phone || ''} {schoolConfig?.email ? `· ${schoolConfig.email}` : ''}
                </p>
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-medium text-[#D4AF6A] tracking-wide">OFFICIAL FEE INVOICE</p>
              <p className="font-mono text-sm font-bold mt-0.5">{invoice.invoiceNumber}</p>
              <span
                className={`inline-block mt-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded border ${invoiceStatusBadge(
                  invoice.status
                )}`}
              >
                {invoiceStatusLabel(invoice.status)}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 px-6 py-5 bg-[#F3F8F4] border-b border-slate-200 text-sm">
          <div>
            <p className="text-xs text-slate-500">Student Name</p>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              <p className="font-semibold text-slate-900">{studentName}</p>
              {invoice.studentType && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${enrollmentTypeBadge(
                    invoice.studentType
                  )}`}
                >
                  {formatEnrollmentType(invoice.studentType)}
                </span>
              )}
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-500">Admission Number</p>
            <p className="font-mono font-semibold text-slate-900 mt-0.5">{studentCode}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Class</p>
            <p className="font-semibold text-slate-900 mt-0.5">{className || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Session / Term</p>
            <p className="font-semibold text-slate-900 mt-0.5">{sessionTerm}</p>
          </div>
        </div>

        <div className="overflow-x-auto px-6 py-6">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-semibold">#</th>
                <th className="py-2.5 px-3 font-semibold">Fee Description</th>
                <th className="py-2.5 px-3 font-semibold">Category</th>
                <th className="py-2.5 pl-3 font-semibold text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(invoice.lineItems || []).map((item, idx) => (
                <tr key={item.id || idx}>
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">{idx + 1}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{item.description || item.name}</td>
                  <td className="py-2.5 px-3 text-xs capitalize text-slate-500">{item.category || 'fee'}</td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-900">
                    {formatNaira(item.amount)}
                  </td>
                </tr>
              ))}
              {Number(invoice.transportationAmount || 0) > 0 && (
                <tr>
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">
                    {(invoice.lineItems || []).length + 1}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">
                    School Transportation ({formatTransport(invoice.transportationOption)})
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-500">Transportation</td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-900">
                    {formatNaira(invoice.transportationAmount)}
                  </td>
                </tr>
              )}
              {(invoice.adjustments || []).map((adj, idx) => (
                <tr key={adj.adjustmentId || idx}>
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">
                    {(invoice.lineItems || []).length + (Number(invoice.transportationAmount || 0) > 0 ? 2 : 1) + idx}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">
                    {adj.label}{' '}
                    <span className="text-xs text-slate-500 capitalize">
                      ({String(adj.type || '').replace('_', ' ')})
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-500">Adjustment</td>
                  <td
                    className={`py-2.5 pl-3 text-right font-mono tabular-nums font-medium ${
                      Number(adj.amount) < 0 ? 'text-emerald-700' : 'text-slate-900'
                    }`}
                  >
                    {formatNaira(adj.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-6 pb-6 flex flex-col md:flex-row justify-between gap-6">
          <div className="text-xs text-slate-600 space-y-1 max-w-md">
            {invoice.dueDate && (
              <p>
                Payment Due Date: <strong className="font-mono text-slate-900">{invoice.dueDate}</strong>
              </p>
            )}
            {invoice.notes && <p className="text-slate-600">{invoice.notes}</p>}
            {payments.length > 0 && (
              <div className="pt-3">
                <p className="font-semibold text-slate-700 mb-1">Recorded Transactions</p>
                <div className="space-y-1">
                  {payments.map((p) => (
                    <div key={p._id} className="flex justify-between gap-4 font-mono text-[11px]">
                      <span>
                        {p.paymentDate} · {p.paymentReference}
                        {p.entryType === 'reversal' ? ' (Reversal)' : p.isReversed ? ' (Reversed)' : ''}
                      </span>
                      <span className={p.amount < 0 ? 'text-rose-700' : 'text-emerald-700'}>
                        {formatNaira(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="w-full md:w-80 bg-[#F3F8F4] border border-slate-200 rounded-md p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Fees Subtotal</span>
              <span className="font-mono tabular-nums">{formatNaira(invoice.feeSubtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Transportation</span>
              <span className="font-mono tabular-nums">{formatNaira(invoice.transportationAmount)}</span>
            </div>
            {Number(invoice.additionalChargeTotal || 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-600">Additional Charges</span>
                <span className="font-mono tabular-nums">{formatNaira(invoice.additionalChargeTotal)}</span>
              </div>
            )}
            {Number(invoice.discountTotal || 0) > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discounts / Exemptions</span>
                <span className="font-mono tabular-nums">-{formatNaira(invoice.discountTotal)}</span>
              </div>
            )}
            <div className="pt-2 border-t border-slate-300 flex justify-between font-semibold">
              <span>Total Expected</span>
              <span className="font-mono tabular-nums">{formatNaira(invoice.totalExpected)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Previous Payments</span>
              <span className="font-mono tabular-nums">{formatNaira(invoice.amountPaid)}</span>
            </div>
            <div className="pt-2 border-t border-slate-300 flex justify-between font-bold text-[#0A5C36] text-base">
              <span>Outstanding Balance</span>
              <span className="font-mono tabular-nums">{formatNaira(invoice.balance)}</span>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}

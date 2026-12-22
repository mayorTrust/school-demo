import { Download, Printer } from 'lucide-react';
import { SchoolCrest } from './BrandMark.jsx';
import {
  formatNaira,
  formatPaymentMethod,
  receiptStatusBadge,
  receiptStatusLabel,
} from '../utils/financeHelpers.js';
import { downloadReceiptPDF } from '../utils/pdfFinance.js';

export default function ReceiptDocument({ receipt, schoolConfig }) {
  if (!receipt) return null;

  const school = receipt.snapshotSchool || schoolConfig || {};
  const student = receipt.snapshotStudent || {};

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-md"
        >
          <Printer className="w-4 h-4" />
          Print Receipt
        </button>
        <button
          type="button"
          onClick={() => downloadReceiptPDF(receipt, schoolConfig)}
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
                  {school.schoolName || 'Crestview Academy'}
                </h2>
                <p className="text-xs text-slate-200 mt-0.5">
                  {school.address || 'Plot 12, Crestview Road, Ikeja, Lagos State, Nigeria'}
                </p>
                <p className="text-xs text-slate-300">
                  {school.phone || ''} {school.email ? `· ${school.email}` : ''}
                </p>
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-medium text-[#D4AF6A] tracking-wide">OFFICIAL PAYMENT RECEIPT</p>
              <p className="font-mono text-sm font-bold mt-0.5">{receipt.receiptNumber}</p>
              <span
                className={`inline-block mt-1.5 px-2.5 py-0.5 text-[11px] font-bold rounded border ${receiptStatusBadge(
                  receipt.paymentStatus
                )}`}
              >
                {receiptStatusLabel(receipt.paymentStatus)}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 px-6 py-5 bg-[#F3F8F4] border-b border-slate-200 text-sm">
          <div>
            <p className="text-xs text-slate-500">Student Name</p>
            <p className="font-semibold text-slate-900 mt-0.5">{student.fullName || 'Student'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Admission Number</p>
            <p className="font-mono font-semibold text-slate-900 mt-0.5">{student.studentId || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Class</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {student.className || '—'}
              {student.armName ? ` (${student.armName})` : ''}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Session / Term</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {receipt.sessionName || '—'} · {receipt.termName || '—'}
            </p>
          </div>
        </div>

        <div className="px-6 py-6 space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500">Payment Date</p>
              <p className="font-mono font-semibold text-slate-900 mt-0.5">{receipt.paymentDate || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Payment Method</p>
              <p className="font-semibold text-slate-900 mt-0.5">{formatPaymentMethod(receipt.paymentMethod)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Payment Purpose</p>
              <p className="font-semibold text-slate-900 mt-0.5">{receipt.purpose || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Transaction / Invoice Ref.</p>
              <p className="font-mono text-xs text-slate-800 mt-0.5">
                {receipt.transactionReference || receipt.invoiceNumber || '—'}
              </p>
            </div>
          </div>

          <div className="border border-slate-200 rounded-md overflow-hidden">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-200">
                <tr className="bg-slate-50">
                  <td className="py-3 px-4 text-slate-600">Amount Expected</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                    {formatNaira(receipt.amountExpected)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 text-slate-600">Previous Payments</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatNaira(receipt.previousPayments)}
                  </td>
                </tr>
                <tr className="bg-[#F3F8F4]">
                  <td className="py-3 px-4 font-semibold text-[#0A5C36]">Current Payment Received</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#0A5C36]">
                    {formatNaira(receipt.currentPayment)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 text-slate-700 font-medium">Total Amount Paid</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                    {formatNaira(receipt.totalAmountPaid)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-slate-900">Outstanding Balance</td>
                  <td
                    className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                      Number(receipt.outstandingBalance || 0) > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatNaira(receipt.outstandingBalance)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {receipt.description && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded p-3">
              <strong>Description:</strong> {receipt.description}
            </p>
          )}

          <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Issued by: <strong className="text-slate-800">{receipt.issuedByName || 'Bursary Office'}</strong>
            </span>
            <span className="font-mono">
              Issued on: {receipt.issuedAt ? new Date(receipt.issuedAt).toLocaleString() : '—'}
            </span>
          </div>
        </div>
      </article>
    </div>
  );
}

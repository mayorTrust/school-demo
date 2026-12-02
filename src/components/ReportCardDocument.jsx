import { Download, Printer } from 'lucide-react';
import { SchoolCrest } from './BrandMark.jsx';
import { downloadReportCardPDF } from '../utils/pdfReportCard.js';

export default function ReportCardDocument({ reportCard, schoolConfig }) {
  if (!reportCard) return null;

  const student = reportCard.studentId || {};
  const cls = reportCard.classId?.name || 'Class';
  const arm = reportCard.armId?.name || '';
  const session = reportCard.sessionId?.name || '2026/2027';
  const term = reportCard.termId?.name || 'First Term';
  const att = reportCard.attendanceSummary || {};
  const rows = reportCard.resultsSnapshot || [];

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4" />
          Print Report Card
        </button>
        <button
          type="button"
          onClick={() => downloadReportCardPDF(reportCard, schoolConfig)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0A5C36] hover:bg-[#0E7344] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Download Official PDF
        </button>
      </div>

      <article className="report-card-sheet bg-white border border-slate-200 rounded-lg overflow-hidden">
        {/* Institutional Header */}
        <div className="bg-[#0A5C36] text-white px-6 py-6 border-b-4 border-[#B68D40]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <SchoolCrest className="w-12 h-12 shrink-0" />
              <div>
                <h2 className="font-serif text-2xl font-bold tracking-tight">
                  {schoolConfig?.schoolName || 'Crestview Academy'}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Motto: {schoolConfig?.motto || 'Integrity, Inquiry, Excellence'} ·{' '}
                  {schoolConfig?.address || 'Ikeja, Lagos State, Nigeria'}
                </p>
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-medium text-[#D4AF6A] tracking-wide">OFFICIAL ACADEMIC TRANSCRIPT</p>
              <p className="text-sm font-semibold mt-0.5">{session} · {term}</p>
            </div>
          </div>
        </div>

        {/* Student Information Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 px-6 py-5 bg-[#F3F8F4] border-b border-slate-200 text-sm">
          <div>
            <p className="text-xs text-slate-500">Student Name</p>
            <p className="font-semibold text-slate-900 mt-0.5">{student.fullName || 'Student'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Student ID</p>
            <p className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">{student.studentId || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Class &amp; Arm</p>
            <p className="font-semibold text-slate-900 mt-0.5">{cls}{arm ? ` (${arm})` : ''}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Overall Average &amp; Standing</p>
            <p className="font-semibold text-[#0A5C36] mt-0.5 tabular-nums">
              {reportCard.averageScore ?? 0}%
              {reportCard.classPosition
                ? ` · Rank ${reportCard.classPosition} of ${reportCard.classSize || '—'}`
                : ''}
            </p>
          </div>
        </div>

        {/* Academic Results Table */}
        <div className="overflow-x-auto px-6 py-6">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-semibold">Subject</th>
                <th className="py-2.5 px-3 font-semibold text-right">CA (20)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Test (20)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Exam (60)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Total (100)</th>
                <th className="py-2.5 px-3 font-semibold text-center">Grade</th>
                <th className="py-2.5 pl-3 font-semibold">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    No subject scores recorded for this term yet.
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={r.subjectId || i} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{r.subjectName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{r.caScore}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{r.testScore}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{r.examScore}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0A5C36]">
                      {r.totalScore}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-900">{r.grade}</td>
                    <td className="py-2.5 pl-3 text-slate-600">{r.remark}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Attendance Summary */}
        <div className="mx-6 mb-6 p-4 bg-[#F3F8F4] border border-slate-200 rounded-md">
          <h3 className="text-xs font-semibold text-slate-500 mb-2">TERM ATTENDANCE SUMMARY</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm tabular-nums">
            <div>
              <span className="text-slate-500 text-xs block">School Days</span>
              <span className="font-mono font-semibold text-slate-900">{att.totalDays || 0}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Present</span>
              <span className="font-mono font-semibold text-emerald-700">{att.present || 0}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Absent</span>
              <span className="font-mono font-semibold text-rose-700">{att.absent || 0}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Late / Excused</span>
              <span className="font-mono font-semibold text-amber-700">
                {(att.late || 0) + (att.excused || 0)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 text-xs block">Attendance Rate</span>
              <span className="font-mono font-bold text-[#0A5C36]">{att.percentage ?? 100}%</span>
            </div>
          </div>
        </div>

        {/* Comments & Promotion Footer */}
        <div className="px-6 pb-6 space-y-4 text-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 border border-slate-200 rounded-md">
              <p className="text-xs font-semibold text-slate-500 mb-1">Class Teacher&apos;s Comment</p>
              <p className="text-slate-800 leading-relaxed">{reportCard.teacherComment || '—'}</p>
            </div>
            <div className="p-4 border border-slate-200 rounded-md">
              <p className="text-xs font-semibold text-slate-500 mb-1">Principal&apos;s Remarks</p>
              <p className="text-slate-800 leading-relaxed">{reportCard.principalComment || '—'}</p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Promotion Status:{' '}
              <strong className="text-slate-900">{reportCard.promotionStatus || 'Promoted'}</strong>
            </span>
            <span>
              Next Term Resumption:{' '}
              <strong className="text-slate-900">{reportCard.nextTermResumptionDate || 'TBA'}</strong>
            </span>
          </div>
        </div>
      </article>
    </div>
  );
}

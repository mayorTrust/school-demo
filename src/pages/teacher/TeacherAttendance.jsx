import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../services/api.js';
import { exportRowsToExcel } from '../../utils/pdfReportCard.js';

export default function TeacherAttendance() {
  const { user, profile } = useAuth();
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [students, setStudents] = useState([]);
  const [entries, setEntries] = useState({});
  const [summaries, setSummaries] = useState([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (user?.role === 'teacher' && profile?.assignedClasses) {
      const list = profile.assignedClasses;
      setClasses(list);
      if (list.length > 0) setClassId(String(list[0]._id || list[0]));
    } else {
      api.get('/classes').then((res) => {
        const list = res.data.classes || [];
        setClasses(list);
        if (list.length > 0) setClassId(String(list[0]._id));
      });
    }
  }, [user, profile]);

  const loadClassRoster = useCallback(async () => {
    if (!classId) return;
    const [stuRes, attRes, sumRes] = await Promise.all([
      api.get(`/students?classId=${classId}&status=active`),
      api.get(`/attendance?classId=${classId}&date=${date}`),
      api.get(`/attendance/summary?classId=${classId}`),
    ]);
    const stuList = stuRes.data || [];
    const existingRecords = attRes.data.records || [];
    const recMap = new Map(existingRecords.map((r) => [String(r.studentId?._id || r.studentId), r]));

    const nextEntries = {};
    for (const s of stuList) {
      const rec = recMap.get(String(s._id));
      nextEntries[String(s._id)] = {
        status: rec?.status || 'present',
        remark: rec?.remark || '',
      };
    }
    setStudents(stuList);
    setEntries(nextEntries);
    setSummaries(sumRes.data.summaries || []);
  }, [classId, date]);

  useEffect(() => {
    loadClassRoster();
  }, [loadClassRoster]);

  const handleSave = async () => {
    setSaving(true);
    setMsg('');
    try {
      const payload = students.map((s) => ({
        studentId: s._id,
        status: entries[String(s._id)]?.status || 'present',
        remark: entries[String(s._id)]?.remark || '',
      }));
      await api.post('/attendance/mark', { classId, date, entries: payload });
      setMsg(`Attendance register saved for ${date}.`);
      loadClassRoster();
    } catch (err) {
      setMsg(err.response?.data?.error || 'Unable to save attendance');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const rows = summaries.map((s) => ({
      StudentID: s.studentCode,
      Name: s.fullName,
      Class: `${s.className} ${s.armName}`,
      DaysRecorded: s.totalDays,
      Present: s.present,
      Absent: s.absent,
      Late: s.late,
      Excused: s.excused,
      AttendanceRate: `${s.percentage}%`,
    }));
    exportRowsToExcel(rows, 'Attendance', `Attendance_Summary_${date}.xlsx`);
  };

  return (
    <PortalLayout title="Class Attendance Management" breadcrumb="Teacher Portal / Attendance">
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {classes.map((c) => (
                  <option key={c._id || c} value={c._id || c}>
                    {c.name || c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Attendance Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-slate-300 rounded-md bg-white hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel
            </button>
            <button
              type="button"
              disabled={saving || students.length === 0}
              onClick={handleSave}
              className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Register'}
            </button>
          </div>
        </div>

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="font-serif text-lg font-bold text-slate-900">Daily Attendance Register ({students.length} students)</h2>
          </div>
          {students.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No active students found in this class.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-6 font-semibold">Student ID</th>
                    <th className="py-3 px-4 font-semibold">Student Name</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-6 font-semibold">Note / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {students.map((s) => {
                    const sid = String(s._id);
                    const row = entries[sid] || { status: 'present', remark: '' };
                    return (
                      <tr key={sid}>
                        <td className="py-3 px-6 font-mono text-xs text-slate-600">{s.studentId}</td>
                        <td className="py-3 px-4 font-medium text-slate-900">{s.fullName}</td>
                        <td className="py-3 px-4">
                          <div className="inline-flex gap-1">
                            {['present', 'absent', 'late', 'excused'].map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() =>
                                  setEntries((prev) => ({ ...prev, [sid]: { ...row, status: st } }))
                                }
                                className={`px-2.5 py-1 text-xs font-semibold rounded capitalize border transition-colors ${
                                  row.status === st
                                    ? st === 'present'
                                      ? 'bg-emerald-700 text-white border-emerald-700'
                                      : st === 'absent'
                                      ? 'bg-rose-700 text-white border-rose-700'
                                      : st === 'late'
                                      ? 'bg-amber-600 text-white border-amber-600'
                                      : 'bg-sky-700 text-white border-sky-700'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-6">
                          <input
                            type="text"
                            value={row.remark}
                            onChange={(e) =>
                              setEntries((prev) => ({ ...prev, [sid]: { ...row, remark: e.target.value } }))
                            }
                            placeholder="Optional remark"
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Term Summary & Low Attendance Alerts */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="font-serif text-lg font-bold text-slate-900">Term Attendance Summary</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 px-6 font-semibold">Student</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Days</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Present</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Absent</th>
                  <th className="py-2.5 px-6 font-semibold text-right">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {summaries.map((sum) => (
                  <tr key={sum.studentId}>
                    <td className="py-2.5 px-6">
                      <span className="font-medium text-slate-900">{sum.fullName}</span>
                      {sum.lowAttendance && (
                        <span className="ml-2 text-xs font-semibold text-rose-700">Low Attendance Alert</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{sum.totalDays}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">{sum.present}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-700">{sum.absent}</td>
                    <td className="py-2.5 px-6 text-right font-mono font-bold tabular-nums">{sum.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}

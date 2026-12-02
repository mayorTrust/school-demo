import { useEffect, useState } from 'react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export default function StudentTimetable() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/timetable')
      .then((res) => setEntries(res.data || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PortalLayout title="Class Weekly Timetable" breadcrumb="Student Portal / Timetable">
      {loading ? (
        <div className="h-52 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {DAYS.map((day) => {
            const dayItems = entries
              .filter((e) => e.dayOfWeek === day)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <div key={day} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="bg-[#0A5C36] text-white px-4 py-3 text-sm font-semibold">{day}</div>
                <div className="divide-y divide-slate-200">
                  {dayItems.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">No periods scheduled.</p>
                  ) : (
                    dayItems.map((item) => (
                      <div key={item._id} className="p-4 space-y-1">
                        <p className="font-mono text-xs text-[#9C762F] font-semibold tabular-nums">
                          {item.startTime} – {item.endTime}
                        </p>
                        <p className="text-sm font-bold text-slate-900">{item.subjectId?.name}</p>
                        <p className="text-xs text-slate-600">{item.teacherId?.fullName || 'Teacher'}</p>
                        <p className="text-xs text-slate-500">{item.room}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </PortalLayout>
  );
}

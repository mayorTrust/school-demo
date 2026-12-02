import { useEffect, useState } from 'react';
import PortalLayout from '../../components/PortalLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../services/api.js';

export default function StudentSubjects() {
  const { profile } = useAuth();
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const classId = profile?.classId?._id || profile?.classId;
    if (!classId) {
      setLoading(false);
      return;
    }
    api
      .get(`/subjects?classId=${classId}`)
      .then((res) => setSubjects(res.data || []))
      .finally(() => setLoading(false));
  }, [profile]);

  return (
    <PortalLayout title="My Enrolled Subjects" breadcrumb="Student Portal / Subjects">
      {loading ? (
        <div className="h-40 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : subjects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          No subjects have been assigned to your class yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {subjects.map((sub) => (
            <div key={sub._id} className="bg-white border border-slate-200 rounded-lg p-6">
              <p className="text-xs font-mono text-slate-500">
                {sub.code} · {sub.department}
              </p>
              <h2 className="font-serif text-xl font-bold text-[#0A5C36] mt-1">{sub.name}</h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">{sub.description}</p>
            </div>
          ))}
        </div>
      )}
    </PortalLayout>
  );
}

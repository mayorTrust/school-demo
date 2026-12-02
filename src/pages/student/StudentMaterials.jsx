import { useEffect, useState } from 'react';
import { BookOpen, Download, ExternalLink } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

export default function StudentMaterials() {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/learning-materials')
      .then((res) => setMaterials(res.data || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PortalLayout title="Learning Materials & Resources" breadcrumb="Student Portal / Materials">
      {loading ? (
        <div className="h-40 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : materials.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          No learning resources have been shared for your class yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {materials.map((m) => (
            <article key={m._id} className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500">
                  {m.subjectId?.name} · {m.teacherId?.fullName || 'Teacher'}
                </p>
                <h2 className="font-serif text-lg font-bold text-[#0A5C36] mt-1">{m.title}</h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{m.description}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100">
                {m.fileUrl ? (
                  <a
                    href={m.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A5C36] hover:text-[#0B7A4B]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download {m.fileName || 'Document'}
                  </a>
                ) : m.externalUrl ? (
                  <a
                    href={m.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B7A4B] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Resource Link
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <BookOpen className="w-3.5 h-3.5" />
                    Classroom Study Guide
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </PortalLayout>
  );
}

import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const WARD_STORAGE_KEY = 'crv_active_ward_id';

export function useActiveWard() {
  const { profile } = useAuth();
  const children = profile?.children || [];
  const [selectedId, setSelectedId] = useState(() => {
    try {
      return sessionStorage.getItem(WARD_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (children.length === 0) return;
    const valid = children.some((c) => String(c._id) === String(selectedId));
    if (!valid) {
      const firstId = String(children[0]._id);
      setSelectedId(firstId);
      try {
        sessionStorage.setItem(WARD_STORAGE_KEY, firstId);
      } catch {
        // Ignore storage restrictions
      }
    }
  }, [children, selectedId]);

  const setActiveWardId = (id) => {
    const clean = String(id);
    setSelectedId(clean);
    try {
      sessionStorage.setItem(WARD_STORAGE_KEY, clean);
    } catch {
      // Ignore storage restrictions
    }
  };

  const activeWard =
    children.find((c) => String(c._id) === String(selectedId)) || children[0] || null;

  return {
    children,
    activeWard,
    activeWardId: activeWard ? String(activeWard._id) : '',
    setActiveWardId,
  };
}

export default function WardSelectorBar({ childrenList = [], activeWard, onSelectWard, rightContent = null }) {
  if (!activeWard && childrenList.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-5 text-sm text-slate-600">
        No student wards are currently linked to your parent account. Please contact the school administration office.
      </div>
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div>
        <p className="text-xs font-mono text-slate-500">
          WARD: {activeWard?.studentId} · {activeWard?.classId?.name || 'Class'}{' '}
          {activeWard?.armId?.name || ''} · {activeWard?.sessionId?.name || '2026/2027'} ·{' '}
          {activeWard?.currentTermId?.name || 'First Term'}
        </p>
        <h2 className="font-serif text-xl font-bold text-[#0A5C36] mt-0.5">{activeWard?.fullName}</h2>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {childrenList.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 mr-1">
              <Users className="w-3.5 h-3.5" />
              Select Child:
            </span>
            {childrenList.map((child) => {
              const active = String(child._id) === String(activeWard?._id);
              return (
                <button
                  key={child._id}
                  type="button"
                  onClick={() => onSelectWard(String(child._id))}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                    active
                      ? 'bg-[#0A5C36] text-white border-[#0A5C36]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-[#F3F8F4]'
                  }`}
                >
                  {child.fullName} ({child.classId?.name || 'Ward'})
                </button>
              );
            })}
          </div>
        )}
        {rightContent}
      </div>
    </section>
  );
}

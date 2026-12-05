import { useEffect, useState } from 'react';
import PortalLayout from '../../components/PortalLayout.jsx';
import ReportCardDocument from '../../components/ReportCardDocument.jsx';
import WardSelectorBar, { useActiveWard } from '../../components/WardSelectorBar.jsx';
import api from '../../services/api.js';

export default function ParentReportCards() {
  const { children, activeWard, activeWardId, setActiveWardId } = useActiveWard();
  const [cards, setCards] = useState([]);
  const [schoolConfig, setSchoolConfig] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeWardId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .get(`/report-cards?studentId=${activeWardId}`)
      .then((res) => {
        const list = res.data.reportCards || [];
        setCards(list);
        setSchoolConfig(res.data.schoolConfig);
        setSelectedId(list[0] ? String(list[0]._id) : '');
      })
      .finally(() => setLoading(false));
  }, [activeWardId]);

  const activeCard = cards.find((c) => String(c._id) === selectedId) || cards[0] || null;

  return (
    <PortalLayout title="Official Ward Report Cards" breadcrumb="Parent Portal / Report Cards">
      <div className="space-y-6">
        <div className="no-print">
          <WardSelectorBar childrenList={children} activeWard={activeWard} onSelectWard={setActiveWardId} />
        </div>

        {loading ? (
          <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
        ) : cards.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
            No published report cards are available for this student yet.
          </div>
        ) : (
          <div className="space-y-6">
            <div className="no-print bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm font-medium text-slate-700">Select Academic Session &amp; Term Report Card:</p>
              <div className="flex flex-wrap gap-2">
                {cards.map((c) => {
                  const active = String(c._id) === String(activeCard?._id);
                  return (
                    <button
                      key={c._id}
                      type="button"
                      onClick={() => setSelectedId(String(c._id))}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors ${
                        active
                          ? 'bg-[#0A5C36] text-white border-[#0A5C36]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {c.sessionId?.name} · {c.termId?.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <ReportCardDocument reportCard={activeCard} schoolConfig={schoolConfig} />
          </div>
        )}
      </div>
    </PortalLayout>
  );
}

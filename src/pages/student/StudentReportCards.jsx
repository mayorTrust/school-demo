import { useEffect, useState } from 'react';
import PortalLayout from '../../components/PortalLayout.jsx';
import ReportCardDocument from '../../components/ReportCardDocument.jsx';
import api from '../../services/api.js';

export default function StudentReportCards() {
  const [cards, setCards] = useState([]);
  const [schoolConfig, setSchoolConfig] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/report-cards')
      .then((res) => {
        const list = res.data.reportCards || [];
        setCards(list);
        setSchoolConfig(res.data.schoolConfig);
        if (list.length > 0) setSelectedId(String(list[0]._id));
      })
      .finally(() => setLoading(false));
  }, []);

  const activeCard = cards.find((c) => String(c._id) === selectedId) || cards[0] || null;

  return (
    <PortalLayout title="My Official Report Cards" breadcrumb="Student Portal / Report Cards">
      {loading ? (
        <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : cards.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          No published report cards are available yet. Once your administrator approves and publishes term results, they
          will appear here.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Term / Session Switcher */}
          <div className="no-print bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm font-medium text-slate-700">
              Select Academic Session &amp; Term Report Card:
            </p>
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
    </PortalLayout>
  );
}

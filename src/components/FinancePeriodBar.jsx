import { RefreshCw, RotateCcw } from 'lucide-react';
import PopupSelect from './PopupSelect.jsx';

export default function FinancePeriodBar({
  sessions = [],
  terms = [],
  classes = [],
  sessionId = '',
  termId = '',
  classId = '',
  onSessionChange,
  onTermChange,
  onClassChange,
  showClass = false,
  classLabel = 'All Classes',
  onRefresh,
  refreshing = false,
  onResetFilters,
  showReset = false,
  actions,
  children,
}) {
  const filteredTerms = sessionId
    ? terms.filter((t) => String(t.sessionId?._id || t.sessionId) === String(sessionId))
    : terms;
  const visibleTerms = filteredTerms.length > 0 ? filteredTerms : terms;

  const sessionOptions = sessions.map((s) => ({
    value: String(s._id),
    label: s.name,
    badge: s.isCurrent ? 'Current' : '',
  }));

  const termOptions = visibleTerms.map((t) => ({
    value: String(t._id),
    label: t.name,
    badge: t.isCurrent ? 'Current' : '',
  }));

  const classOptions = [
    { value: '', label: classLabel },
    ...classes.map((c) => ({
      value: String(c._id),
      label: c.name,
    })),
  ];

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        {/* Structured Flex Filter Fields */}
        <div className="flex flex-wrap items-end gap-3 flex-1">
          <div className="w-full sm:w-auto sm:min-w-[175px] flex-1 sm:flex-initial">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Academic Session</label>
            <PopupSelect
              ariaLabel="Academic Session"
              options={sessionOptions}
              value={sessionId}
              placeholder="Select session"
              onChange={(nextSess) => {
                onSessionChange?.(nextSess);
              }}
            />
          </div>

          <div className="w-full sm:w-auto sm:min-w-[165px] flex-1 sm:flex-initial">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Term</label>
            <PopupSelect
              ariaLabel="Academic Term"
              options={termOptions}
              value={termId}
              placeholder="Select term"
              onChange={(nextTerm) => onTermChange?.(nextTerm)}
            />
          </div>

          {showClass && onClassChange && (
            <div className="w-full sm:w-auto sm:min-w-[155px] flex-1 sm:flex-initial">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
              <PopupSelect
                ariaLabel="Filter by Class"
                options={classOptions}
                value={classId}
                placeholder={classLabel}
                onChange={(val) => onClassChange(val)}
              />
            </div>
          )}

          {/* Extra page-specific filter controls passed as children */}
          {children}
        </div>

        {/* Right-aligned Utility & Primary Actions */}
        {(actions || onRefresh || showReset) && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 lg:pt-0 lg:border-t-0 shrink-0">
            {showReset && onResetFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 text-slate-700 bg-white rounded-md hover:bg-slate-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            )}
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                title="Refresh data"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 text-slate-700 bg-white rounded-md hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Sync</span>
              </button>
            )}
            {actions}
          </div>
        )}
      </div>
    </section>
  );
}

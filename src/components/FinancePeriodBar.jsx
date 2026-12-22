export default function FinancePeriodBar({
  sessions = [],
  terms = [],
  classes = [],
  sessionId,
  termId,
  classId,
  onSessionChange,
  onTermChange,
  onClassChange,
  showClass = false,
  classLabel = 'All Classes',
  children,
}) {
  const filteredTerms = sessionId
    ? terms.filter((t) => String(t.sessionId?._id || t.sessionId) === String(sessionId))
    : terms;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Academic Session</label>
          <select
            value={sessionId}
            onChange={(e) => {
              const nextSess = e.target.value;
              onSessionChange(nextSess);
              const sessTerms = terms.filter((t) => String(t.sessionId?._id || t.sessionId) === String(nextSess));
              if (onTermChange && sessTerms.length > 0) {
                const cur = sessTerms.find((t) => t.isCurrent) || sessTerms[0];
                onTermChange(String(cur._id));
              }
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            {sessions.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} {s.isCurrent ? '(Current)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Term</label>
          <select
            value={termId}
            onChange={(e) => onTermChange(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            {(filteredTerms.length > 0 ? filteredTerms : terms).map((t) => (
              <option key={t._id} value={t._id}>
                {t.name} {t.isCurrent ? '(Current)' : ''}
              </option>
            ))}
          </select>
        </div>

        {showClass && onClassChange && (
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
            <select
              value={classId}
              onChange={(e) => onClassChange(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="">{classLabel}</option>
              {classes.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

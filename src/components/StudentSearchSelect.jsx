import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { calculateAgeFromDob } from '../utils/financeHelpers.js';

export default function StudentSearchSelect({
  students = [],
  value = '',
  onChange,
  placeholder = 'Search student by name or class...',
  required = false,
  className = '',
}) {
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 280, flipUp: false, arrowLeft: 28 });

  const selectedStudent = useMemo(
    () => students.find((s) => String(s._id) === String(value)) || null,
    [students, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students.slice(0, 30);
    return students
      .filter((s) => {
        const name = (s.fullName || `${s.firstName || ''} ${s.lastName || ''}`).toLowerCase();
        const cls = (s.classId?.name || '').toLowerCase();
        const code = (s.studentId || '').toLowerCase();
        return name.includes(q) || cls.includes(q) || code.includes(q);
      })
      .slice(0, 30);
  }, [students, query]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const menuWidth = Math.min(Math.max(rect.width, 280), viewportW - 16);
    const spaceBelow = viewportH - rect.bottom;
    const flipUp = spaceBelow < 260 && rect.top > spaceBelow;

    let left = rect.left;
    if (left + menuWidth > viewportW - 8) {
      left = Math.max(8, viewportW - menuWidth - 8);
    }
    const arrowLeft = Math.max(16, Math.min(menuWidth - 24, rect.left + 28 - left));

    setCoords({
      top: flipUp ? rect.top - 10 : rect.bottom + 10,
      left,
      width: menuWidth,
      flipUp,
      arrowLeft,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onUpdate = () => updatePosition();
    const handleOutside = (e) => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    window.addEventListener('resize', onUpdate);
    window.addEventListener('scroll', onUpdate, true);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      window.removeEventListener('resize', onUpdate);
      window.removeEventListener('scroll', onUpdate, true);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [open]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, open]);

  const handleSelect = (student) => {
    onChange(String(student._id));
    setQuery('');
    setOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange('');
    setQuery('');
    setOpen(true);
  };

  const selectedAge = selectedStudent
    ? calculateAgeFromDob(selectedStudent.dateOfBirth, selectedStudent.age)
    : null;

  return (
    <div ref={triggerRef} className={`relative ${className}`}>
      {required && (
        <input
          type="text"
          tabIndex={-1}
          required
          value={value || ''}
          onChange={() => {}}
          aria-hidden="true"
          className="sr-only"
        />
      )}

      <div
        className={`flex items-center w-full border rounded-md bg-white transition-colors min-h-[38px] ${
          open ? 'border-[#0A5C36] ring-2 ring-[#0A5C36]/15' : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <Search className="w-4 h-4 text-slate-400 ml-3 shrink-0" />
        <input
          type="text"
          value={
            open
              ? query
              : selectedStudent
              ? `${selectedStudent.fullName} · ${selectedStudent.classId?.name || 'Class'}${
                  selectedAge !== null ? ` · Age ${selectedAge}` : ''
                }`
              : ''
          }
          placeholder={placeholder}
          onFocus={() => {
            setQuery('');
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
              setOpen(true);
              return;
            }
            if (!open) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setHighlightIndex((i) => Math.min(filtered.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setHighlightIndex((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter' && filtered[highlightIndex]) {
              e.preventDefault();
              handleSelect(filtered[highlightIndex]);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          className="w-full px-2.5 py-2 text-sm text-slate-900 bg-transparent focus:outline-none truncate"
          aria-label="Search and select student"
          aria-expanded={open}
          role="combobox"
        />
        {value && (
          <button
            type="button"
            onClick={handleClear}
            className="p-1.5 text-slate-400 hover:text-slate-700"
            title="Clear selection"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="p-1.5 pr-2.5 text-slate-400 hover:text-slate-700"
          aria-label="Toggle student list"
        >
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-150 ${open ? 'rotate-180 text-[#0A5C36]' : ''}`}
          />
        </button>
      </div>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.flipUp ? 'translateY(-100%)' : 'none',
            }}
            className="z-[90] bg-white border border-slate-200 rounded-lg shadow-xl ring-1 ring-slate-900/5"
          >
            <span
              style={{ left: coords.arrowLeft }}
              className={`absolute w-2.5 h-2.5 bg-white rotate-45 border-slate-200 pointer-events-none ${
                coords.flipUp ? '-bottom-1.5 border-r border-b' : '-top-1.5 border-t border-l'
              }`}
            />
            <div className="relative z-10 max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-lg bg-white">
              {filtered.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500">
                  No students match &ldquo;{query}&rdquo;.
                </div>
              ) : (
                filtered.map((s, idx) => {
                  const age = calculateAgeFromDob(s.dateOfBirth, s.age);
                  const isSelected = String(s._id) === String(value);
                  const isHighlighted = idx === highlightIndex;
                  return (
                    <button
                      key={s._id}
                      type="button"
                      onMouseEnter={() => setHighlightIndex(idx)}
                      onClick={() => handleSelect(s)}
                      className={`w-full text-left px-3 py-2.5 text-sm flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-[#F3F8F4] text-[#0A5C36] font-semibold'
                          : isHighlighted
                          ? 'bg-slate-50 text-slate-900'
                          : 'text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate">{s.fullName}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {s.classId?.name || 'Unassigned'}
                          {s.armId?.name ? ` ${s.armId.name}` : ''}
                          {s.studentId ? ` · ${s.studentId}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                          {age !== null ? `Age ${age}` : 'Age —'}
                        </span>
                        {isSelected && <Check className="w-4 h-4 text-[#0A5C36]" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

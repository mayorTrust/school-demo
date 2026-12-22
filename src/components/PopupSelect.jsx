import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

/**
 * Accessible tooltip-style floating popup selection menu.
 * Renders via a portal with smart viewport clamping and flip-up positioning so
 * it is never clipped by overflow containers or mobile edges.
 */
export default function PopupSelect({
  options = [],
  value = '',
  onChange,
  placeholder = 'Select an option',
  disabled = false,
  searchable = false,
  searchPlaceholder = 'Filter options...',
  size = 'md',
  className = '',
  menuMinWidth = 200,
  ariaLabel,
}) {
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchInputRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 200, flipUp: false, arrowLeft: 24 });

  const normalizedOptions = useMemo(
    () =>
      (options || []).map((opt) =>
        typeof opt === 'string'
          ? { value: opt, label: opt }
          : {
              value: opt.value ?? '',
              label: opt.label ?? String(opt.value ?? ''),
              sublabel: opt.sublabel || '',
              badge: opt.badge || '',
            }
      ),
    [options]
  );

  const selectedOption = useMemo(
    () => normalizedOptions.find((o) => String(o.value) === String(value)) || null,
    [normalizedOptions, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [normalizedOptions, query]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const menuWidth = Math.min(Math.max(rect.width, menuMinWidth), viewportW - 16);
    const estimatedH = Math.min(280, Math.max(110, normalizedOptions.length * 40 + (searchable ? 48 : 16)));

    const spaceBelow = viewportH - rect.bottom;
    const flipUp = spaceBelow < estimatedH && rect.top > spaceBelow;

    let left = rect.left;
    if (left + menuWidth > viewportW - 8) {
      left = Math.max(8, viewportW - menuWidth - 8);
    }
    const triggerCenter = rect.left + Math.min(rect.width / 2, 36);
    const arrowLeft = Math.max(16, Math.min(menuWidth - 24, triggerCenter - left));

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
    const onScrollOrResize = () => updatePosition();
    const onPointerDown = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, normalizedOptions.length]);

  useEffect(() => {
    if (open) {
      setQuery('');
      const idx = normalizedOptions.findIndex((o) => String(o.value) === String(value));
      setHighlightIdx(idx >= 0 ? idx : 0);
      if (searchable) {
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
    }
  }, [open]);

  const handleSelect = (opt) => {
    onChange(opt.value);
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (!open) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[highlightIdx]) {
      e.preventDefault();
      handleSelect(filtered[highlightIdx]);
      triggerRef.current?.focus();
    }
  };

  const sizeClasses =
    size === 'sm'
      ? 'px-2.5 py-1.5 text-xs min-h-[32px]'
      : 'px-3 py-2 text-sm min-h-[38px]';

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={`w-full flex items-center justify-between gap-2 rounded-md border bg-white text-left transition-colors ${sizeClasses} ${
          disabled
            ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
            : open
            ? 'border-[#0A5C36] ring-2 ring-[#0A5C36]/15 text-slate-900'
            : 'border-slate-300 text-slate-800 hover:border-slate-400'
        }`}
      >
        <span className="truncate font-medium">
          {selectedOption ? selectedOption.label : <span className="text-slate-400 font-normal">{placeholder}</span>}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#0A5C36]' : ''
          }`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            onKeyDown={handleKeyDown}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.flipUp ? 'translateY(-100%)' : 'none',
            }}
            className="z-[90] bg-white border border-slate-200 rounded-lg shadow-xl ring-1 ring-slate-900/5"
          >
            {/* Tooltip-style pointer caret */}
            <span
              style={{ left: coords.arrowLeft }}
              className={`absolute w-2.5 h-2.5 bg-white rotate-45 border-slate-200 pointer-events-none ${
                coords.flipUp
                  ? '-bottom-1.5 border-r border-b'
                  : '-top-1.5 border-t border-l'
              }`}
            />

            {searchable && (
              <div className="p-2 border-b border-slate-100 relative z-10 bg-white rounded-t-lg">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setHighlightIdx(0);
                    }}
                    placeholder={searchPlaceholder}
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[#0A5C36]"
                  />
                </div>
              </div>
            )}

            <div className="relative z-10 max-h-60 overflow-y-auto py-1.5 bg-white rounded-lg">
              {filtered.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500">No matching options</div>
              ) : (
                filtered.map((opt, idx) => {
                  const isSelected = String(opt.value) === String(value);
                  const isActive = idx === highlightIdx;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onClick={() => handleSelect(opt)}
                      className={`w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-[#F3F8F4] text-[#0A5C36] font-semibold'
                          : isActive
                          ? 'bg-slate-50 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate">{opt.label}</span>
                          {opt.badge && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[#F7F1E3] text-[#9C762F] shrink-0">
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        {opt.sublabel && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">{opt.sublabel}</p>
                        )}
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-[#0A5C36] shrink-0" />}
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

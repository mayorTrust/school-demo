// Neutral school crest: shield, open book and rising sun (no religious symbols,
// so it suits Christian, Muslim and traditional-faith families alike).
export function SchoolCrest({ className = 'w-7 h-7' }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M18 3L5 8.5V17.5C5 25.4 10.55 32.15 18 34C25.45 32.15 31 25.4 31 17.5V8.5L18 3Z"
        fill="#0A5C36"
        stroke="#B68D40"
        strokeWidth="1.5"
      />
      {/* rising sun */}
      <path d="M12.5 17.5a5.5 5.5 0 0 1 11 0" stroke="#D4AF6A" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M18 8.5v2.2M11.6 11l1.5 1.5M24.4 11l-1.5 1.5" stroke="#D4AF6A" strokeWidth="1.2" strokeLinecap="round" />
      {/* open book */}
      <path
        d="M10.5 20.5C13 19.2 15.8 19.4 18 21c2.2-1.6 5-1.8 7.5-.5V27c-2.5-1.3-5.3-1.1-7.5.5-2.2-1.6-5-1.8-7.5-.5V20.5Z"
        stroke="#FFFFFF"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path d="M18 21v6.5" stroke="#FFFFFF" strokeWidth="1.2" />
    </svg>
  );
}

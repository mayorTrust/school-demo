import { useState } from 'react';
import { GraduationCap } from 'lucide-react';

export default function ImageWithFallback({ src, alt, className = '', fallbackTitle = 'School Media' }) {
  const [errored, setErrored] = useState(false);

  if (!src || errored) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0A5C36] via-[#0E7344] to-[#12864F] text-white/90 p-6 text-center ${className}`}
        role="img"
        aria-label={alt || fallbackTitle}
      >
        <GraduationCap className="w-8 h-8 mb-2 text-[#D4AF6A]" />
        <span className="text-xs font-medium tracking-wide text-slate-100">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
    />
  );
}

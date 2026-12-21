import React from 'react';

export default function BrandLogo({ variant = 'default', subtitle = '', compact = false }) {
  const isLight = variant === 'light';

  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-md shrink-0 ${
          isLight
            ? 'bg-white/15 border border-[#7FFFD4]/40'
            : 'bg-gradient-to-br from-[#255456] via-[#008B8B] to-[#20B2AA]'
        }`}
      >
        <svg viewBox="0 0 64 64" className="w-7 h-7" fill="none" aria-hidden="true">
          <path d="M32 14L12 24L32 34L52 24L32 14Z" fill="#7FFFD4" />
          <path
            d="M18 29.5V41C18 44.5 24.3 48 32 48C39.7 48 46 44.5 46 41V29.5L32 36.5L18 29.5Z"
            fill="#FFFFFF"
          />
          <circle cx="50" cy="37" r="3.2" fill="#40E0D0" />
          <path d="M50 25V35" stroke="#40E0D0" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>

      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={`font-black text-lg md:text-xl tracking-tight whitespace-nowrap ${
              isLight ? 'text-white' : 'text-[#255456]'
            }`}
          >
            Onl-<span className={isLight ? 'text-[#7FFFD4]' : 'text-[#008B8B]'}>Learning</span>
          </span>
          {subtitle && (
            <span
              className={`text-[10px] font-bold tracking-wider uppercase mt-0.5 whitespace-nowrap ${
                isLight ? 'text-[#AFEEEE]' : 'text-[#5F9EA0]'
              }`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

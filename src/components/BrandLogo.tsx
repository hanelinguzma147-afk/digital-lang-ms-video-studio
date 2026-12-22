interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, className = '' }: BrandLogoProps) {
  return (
    <div className={`flex items-center gap-2.5 select-none shrink-0 ${className}`}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="dlmsGrad" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2dd4bf" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="28" height="28" rx="8" fill="#121822" stroke="url(#dlmsGrad)" strokeWidth="1.6" />
        <path d="M9.5 10.5H14.5C17.8 10.5 20 12.7 20 16C20 19.3 17.8 21.5 14.5 21.5H9.5V10.5Z" stroke="url(#dlmsGrad)" strokeWidth="1.9" strokeLinejoin="round" />
        <path d="M22.5 11.5V20.5" stroke="#2dd4bf" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M13 13.7L16.5 16L13 18.3V13.7Z" fill="#edf1f7" />
      </svg>
      {!compact && (
        <span className="font-display font-bold tracking-tight text-[14px] leading-none text-[#edf1f7] whitespace-nowrap">
          DIGITAL LANG MS
        </span>
      )}
    </div>
  );
}

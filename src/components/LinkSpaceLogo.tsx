import React from 'react';

interface LinkSpaceLogoProps {
  compact?: boolean;
}

export const LinkSpaceLogo: React.FC<LinkSpaceLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="ls-grad" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1769FF" />
            <stop offset="65%" stopColor="#00D9FF" />
            <stop offset="100%" stopColor="#925CFF" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="28"
          height="28"
          rx="8"
          className="fill-slate-900 dark:fill-[#101933] stroke-slate-700/60 dark:stroke-[#1E2B4D]"
          strokeWidth="1.2"
        />
        <ellipse
          cx="16"
          cy="16"
          rx="10.5"
          ry="5.5"
          transform="rotate(-32 16 16)"
          stroke="url(#ls-grad)"
          strokeWidth="1.75"
        />
        <path
          d="M12.5 9.5C12.5 8.67157 13.1716 8 14 8H18C18.8284 8 19.5 8.67157 19.5 9.5V23.2L16 20.4L12.5 23.2V9.5Z"
          fill="url(#ls-grad)"
          fillOpacity="0.92"
        />
      </svg>
      {!compact && (
        <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
          LinkSpace AI
        </span>
      )}
    </div>
  );
};

import { cn } from '../../lib/utils';

interface Props {
  variant?: 'mark' | 'full';
  className?: string;
}

export function TerraShieldLogo({ variant = 'full', className }: Props) {
  return (
    <div className={cn('inline-flex items-center gap-3 select-none', className)}>
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={variant === 'mark' ? 'h-9 w-9 shrink-0' : 'h-10 w-10 shrink-0'}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ts-bal-fill" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EAF4FC" />
            <stop offset="55%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E8F4EC" />
          </linearGradient>
          <linearGradient id="ts-bal-stroke" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563A6" />
            <stop offset="55%" stopColor="#174A73" />
            <stop offset="100%" stopColor="#276749" />
          </linearGradient>
        </defs>
        {/* Outer Defense Shield */}
        <path
          d="M32 5L54 13.5V30.5C54 44.2 44.5 54.6 32 59C19.5 54.6 10 44.2 10 30.5V13.5L32 5Z"
          fill="url(#ts-bal-fill)"
          stroke="url(#ts-bal-stroke)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Earth / Globe */}
        <circle cx="32" cy="31" r="11.5" stroke="#2563A6" strokeWidth="1.7" fill="#EAF4FC" />
        <ellipse cx="32" cy="31" rx="5.2" ry="11.5" stroke="#35A879" strokeWidth="1.35" />
        <path d="M21 31H43" stroke="#174A73" strokeOpacity="0.55" strokeWidth="1.2" />
        <path d="M23.5 25.5H40.5" stroke="#2563A6" strokeOpacity="0.35" strokeWidth="1" />
        <path d="M23.5 36.5H40.5" stroke="#276749" strokeOpacity="0.35" strokeWidth="1" />
        {/* Satellite Orbit */}
        <ellipse
          cx="32"
          cy="31"
          rx="18.2"
          ry="6.6"
          transform="rotate(-28 32 31)"
          stroke="#2563A6"
          strokeWidth="1.7"
          strokeDasharray="3 2"
        />
        {/* AI Signal Node */}
        <circle cx="46.5" cy="22.8" r="2.7" fill="#35A879" />
        <path d="M46.5 17.5C49.5 17.5 51.8 19.8 51.8 22.8" stroke="#2563A6" strokeWidth="1.35" strokeLinecap="round" />
        <path d="M46.5 14.5C51.1 14.5 54.8 18.2 54.8 22.8" stroke="#276749" strokeOpacity="0.65" strokeWidth="1.2" strokeLinecap="round" />
      </svg>

      {variant === 'full' && (
        <div className="leading-tight">
          <div className="flex items-center gap-1.5 font-display text-base font-extrabold tracking-tight">
            <span className="text-[#174A73]">Terra</span>
            <span className="-ml-1.5 text-[#276749]">Shield</span>
            <span className="rounded bg-[#EAF4FC] px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#2563A6] border border-[#69AEE8]/50">
              AI
            </span>
          </div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#718078]">
            Disaster Intelligence
          </p>
        </div>
      )}
    </div>
  );
}

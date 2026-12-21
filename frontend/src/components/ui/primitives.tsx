import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';
import { Sparkline } from '../charts/SvgCharts';
import type { OpenApiSummary } from '../../types/api';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563A6] disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-[#2563A6] text-[#FFFFFF] hover:bg-[#174A73] shadow-[0_4px_14px_rgba(37,99,166,0.24)]',
        secondary:
          'bg-[#276749] text-[#FFFFFF] hover:bg-[#1e523a] shadow-[0_4px_14px_rgba(39,103,73,0.22)]',
        softBlue:
          'bg-[#EAF4FC] text-[#174A73] border border-[#69AEE8]/45 hover:bg-[#dceefa]',
        softMint:
          'bg-[#E8F4EC] text-[#276749] border border-[#8BBFA5]/60 hover:bg-[#d8ede0]',
        outline:
          'bg-[#FFFFFF] text-[#263A36] border border-[#DFE7E3] hover:bg-[#F3F8FD] hover:border-[#69AEE8]',
        ghost: 'bg-transparent text-[#718078] hover:bg-[#E9EEEC] hover:text-[#174A73]',
        destructive:
          'bg-[#FCECEC] text-[#D9534F] border border-[#D9534F]/35 hover:bg-[#f8dede]',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-10 px-4',
        lg: 'h-11 px-5 text-sm',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
  {
    variants: {
      variant: {
        emerald: 'border-[#8BBFA5] bg-[#E8F4EC] text-[#276749]',
        ocean: 'border-[#69AEE8]/60 bg-[#EAF4FC] text-[#174A73]',
        warning: 'border-[#E8B84B]/50 bg-[#FDF6E2] text-[#8B6510]',
        destructive: 'border-[#D9534F]/35 bg-[#FCECEC] text-[#9E2A27]',
        neutral: 'border-[#DFE7E3] bg-[#E9EEEC] text-[#718078]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function Card({
  className,
  accent,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { accent?: 'blue' | 'green' | 'amber' | 'red' }) {
  const accentClass =
    accent === 'blue'
      ? 'border-t-[3px] border-t-[#2563A6]'
      : accent === 'green'
        ? 'border-t-[3px] border-t-[#35A879]'
        : accent === 'amber'
          ? 'border-t-[3px] border-t-[#F08A45]'
          : accent === 'red'
            ? 'border-t-[3px] border-t-[#D9534F]'
            : '';

  return (
    <div
      className={cn(
        'rounded-2xl border border-[#DFE7E3] bg-[#FFFFFF] shadow-[0_6px_22px_rgba(23,74,115,0.05)] transition-shadow duration-200 hover:shadow-[0_10px_28px_rgba(23,74,115,0.09)]',
        accentClass,
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-start justify-between gap-3 border-b border-[#E9EEEC] px-5 py-4',
        className
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('text-base font-bold text-[#174A73]', className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mt-0.5 text-xs text-[#718078]', className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />;
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-10 w-full rounded-lg border border-[#DFE7E3] bg-[#FFFFFF] px-3 text-sm text-[#263A36] placeholder:text-[#AEB8B5] transition-colors focus:border-[#2563A6] focus:ring-2 focus:ring-[#EAF4FC] focus:outline-none',
        className
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full rounded-lg border border-[#DFE7E3] bg-[#FFFFFF] p-3 text-sm text-[#263A36] placeholder:text-[#AEB8B5] transition-colors focus:border-[#2563A6] focus:ring-2 focus:ring-[#EAF4FC] focus:outline-none',
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'h-10 w-full rounded-lg border border-[#DFE7E3] bg-[#FFFFFF] px-3 text-sm text-[#263A36] transition-colors focus:border-[#2563A6] focus:ring-2 focus:ring-[#EAF4FC] focus:outline-none',
        className
      )}
      {...props}
    />
  );
}

export function ProgressBar({ value, indeterminate = false }: { value?: number; indeterminate?: boolean }) {
  const clamped = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-[#E9EEEC]"
      role="progressbar"
      aria-valuenow={indeterminate ? undefined : clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          'h-full rounded-full bg-gradient-to-r from-[#2563A6] via-[#69AEE8] to-[#35A879] transition-all duration-300',
          indeterminate && 'w-2/5 animate-pulse'
        )}
        style={indeterminate ? undefined : { width: `${clamped}%` }}
      />
    </div>
  );
}

/** Bolt-inspired KPI card with real sparkline support (hidden when < 2 points). */
export function KpiCard({
  title,
  value,
  sub,
  icon,
  tone = 'blue',
  spark,
}: {
  title: string;
  value: string | number;
  sub: string;
  icon: React.ReactNode;
  tone?: 'blue' | 'green' | 'amber' | 'red';
  spark?: number[];
}) {
  const styles = {
    blue: {
      card: 'border-t-[3px] border-t-[#2563A6] bg-gradient-to-b from-[#F3F8FD] to-[#FFFFFF]',
      title: 'text-[#174A73]',
      value: 'text-[#2563A6]',
      iconWrap: 'border-[#69AEE8]/45 bg-[#FFFFFF] text-[#2563A6]',
      spark: '#2563A6',
    },
    green: {
      card: 'border-t-[3px] border-t-[#35A879] bg-gradient-to-b from-[#F2F8F3] to-[#FFFFFF]',
      title: 'text-[#276749]',
      value: 'text-[#276749]',
      iconWrap: 'border-[#8BBFA5]/60 bg-[#FFFFFF] text-[#276749]',
      spark: '#35A879',
    },
    amber: {
      card: 'border-t-[3px] border-t-[#F08A45] bg-gradient-to-b from-[#FEF7F1] to-[#FFFFFF]',
      title: 'text-[#9C4B16]',
      value: 'text-[#F08A45]',
      iconWrap: 'border-[#F08A45]/40 bg-[#FFFFFF] text-[#F08A45]',
      spark: '#F08A45',
    },
    red: {
      card: 'border-t-[3px] border-t-[#D9534F] bg-gradient-to-b from-[#FDF4F4] to-[#FFFFFF]',
      title: 'text-[#9E2A27]',
      value: 'text-[#D9534F]',
      iconWrap: 'border-[#D9534F]/40 bg-[#FFFFFF] text-[#D9534F]',
      spark: '#D9534F',
    },
  }[tone];

  return (
    <div
      className={cn(
        'group rounded-2xl border border-[#DFE7E3] p-4 shadow-[0_4px_18px_rgba(23,74,115,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(23,74,115,0.2)]',
        styles.card
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className={cn('text-xs font-semibold', styles.title)}>{title}</p>
          <p className={cn('mt-1.5 text-2xl font-extrabold', styles.value)}>{value}</p>
        </div>
        <div
          className={cn(
            'rounded-xl border p-2 shadow-xs transition-transform duration-200 group-hover:scale-105',
            styles.iconWrap
          )}
        >
          {icon}
        </div>
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <span className="text-[11px] text-[#718078]">{sub}</span>
        {spark && spark.length >= 2 && <Sparkline points={spark} color={styles.spark} />}
      </div>
    </div>
  );
}

/** Read-only OpenAPI Endpoint Inspector adapted from the Bolt reference. */
export function EndpointTable({ spec }: { spec: OpenApiSummary }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#DFE7E3]" tabIndex={0} role="region" aria-label="Confirmed FastAPI endpoints">
      <table className="w-full min-w-[520px] border-collapse text-left text-xs">
        <thead className="border-b border-[#DFE7E3] bg-[#F6F8F7] text-[11px] uppercase tracking-wider text-[#718078]">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-semibold">Method</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">Endpoint Path</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">Operation Summary</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E9EEEC] bg-[#FFFFFF]">
          {spec.routes.map((r) => (
            <tr key={`${r.method}-${r.path}`} className="hover:bg-[#F3F8FD]">
              <td className="px-4 py-2.5">
                <span
                  className={cn(
                    'inline-flex rounded px-2 py-0.5 font-mono text-[10px] font-bold',
                    r.method === 'GET'
                      ? 'bg-[#EAF4FC] text-[#174A73]'
                      : r.method === 'POST'
                        ? 'bg-[#E8F4EC] text-[#276749]'
                        : 'bg-[#FCECEC] text-[#9E2A27]'
                  )}
                >
                  {r.method}
                </span>
              </td>
              <td className="px-4 py-2.5 font-mono text-[#263A36]">{r.path}</td>
              <td className="px-4 py-2.5 text-[#718078]">{r.summary ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

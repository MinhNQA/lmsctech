import React from 'react';

export type StatusTone =
  | 'success'
  | 'danger'
  | 'warning'
  | 'info'
  | 'neutral'
  | 'brand'
  | 'sun';

const TONE_CLASSES: Record<StatusTone, string> = {
  success: 'border-brand-200 bg-brand-50 text-brand-700',
  danger: 'border-rose-200 bg-rose-50 text-rose-700',
  warning: 'border-sun-200 bg-sun-100 text-sun-800',
  info: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  neutral: 'border-slate-200 bg-slate-100 text-slate-700',
  brand: 'border-brand-200 bg-brand-100/80 text-brand-800',
  sun: 'border-sun-200 bg-sun-50 text-sun-800',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  success: 'bg-brand-600',
  danger: 'bg-rose-500',
  warning: 'bg-sun-500',
  info: 'bg-emerald-500',
  neutral: 'bg-slate-400',
  brand: 'bg-brand-600',
  sun: 'bg-sun-400',
};

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  withDot?: boolean;
  className?: string;
}

export function StatusBadge({
  label,
  tone = 'neutral',
  withDot = false,
  className = '',
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {withDot ? (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`}
        />
      ) : null}
      <span>{label}</span>
    </span>
  );
}

import React from 'react';

export type StatusTone =
  | 'success'
  | 'danger'
  | 'warning'
  | 'info'
  | 'neutral'
  | 'ptit';

const TONE_CLASSES: Record<StatusTone, string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  danger: 'border-red-200 bg-red-50 text-red-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  info: 'border-sky-200 bg-sky-50 text-sky-700',
  neutral: 'border-slate-200 bg-slate-100 text-slate-700',
  ptit: 'border-ptit-red-200 bg-ptit-red-50 text-ptit-red-800',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  success: 'bg-emerald-500',
  danger: 'bg-red-500',
  warning: 'bg-amber-500',
  info: 'bg-sky-500',
  neutral: 'bg-slate-400',
  ptit: 'bg-ptit-red-700',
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

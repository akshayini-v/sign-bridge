import React from 'react';

export type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'demo';

interface StatusBadgeProps {
  status: string;
  label: string;
  variant: BadgeVariant;
}

const variantConfig: Record<BadgeVariant, { dot: string; text: string }> = {
  success: { dot: 'bg-emerald-400', text: 'text-emerald-300' },
  warning: { dot: 'bg-amber-400', text: 'text-amber-300' },
  error: { dot: 'bg-red-400', text: 'text-red-300' },
  info: { dot: 'bg-slate-400', text: 'text-slate-300' },
  demo: { dot: 'bg-orange-400', text: 'text-orange-300' },
};

/** Status pill. The text always says the state, so colour is never the only signal. */
const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, variant }) => {
  const config = variantConfig[variant];
  return (
    <span
      role="status"
      aria-label={`${label}: ${status}`}
      className="inline-flex items-center gap-2 rounded-md border border-line bg-navy-950 px-2.5 py-1 text-sm"
    >
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${config.dot}`} />
      <span className="text-slate-400">{label}</span>
      <span className={`font-medium ${config.text}`}>{status}</span>
    </span>
  );
};

export default StatusBadge;

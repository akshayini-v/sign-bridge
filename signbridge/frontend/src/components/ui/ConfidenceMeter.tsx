import React from 'react';
import { clamp } from '../../utils';

interface ConfidenceMeterProps {
  value: number; // 0-1
  label?: string;
}

/** Confidence bar. The percentage is printed next to it, so the bar is never the only signal. */
const ConfidenceMeter: React.FC<ConfidenceMeterProps> = ({ value, label = 'Confidence' }) => {
  const pct = Math.round(clamp(value, 0, 1) * 100);
  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-baseline justify-between text-sm text-slate-300">
        <span>{label}</span>
        <span className="font-semibold tabular-nums text-white">{pct}%</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct} percent`}
        className="h-2 w-full overflow-hidden rounded-full bg-navy-600"
      >
        <div className="h-full rounded-full bg-electric-blue transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

export default ConfidenceMeter;

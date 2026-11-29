import React from 'react';
import GlassCard from './ui/GlassCard';
import ConfidenceMeter from './ui/ConfidenceMeter';
import { useAppStore } from '../store/appStore';
import { useNow } from '../hooks/useNow';
import { formatDuration, formatPercent } from '../utils';

const StatItem: React.FC<{ label: string; value: string | number }> = ({ label, value }) => (
  <div className="rounded-lg border border-line bg-navy-950 p-4">
    <dt className="text-xs text-slate-400">{label}</dt>
    <dd className="mt-1 text-2xl font-bold tabular-nums text-white">{value}</dd>
  </div>
);

const BottomBar: React.FC = () => {
  const recentSigns = useAppStore((s) => s.recentSigns);
  const stats = useAppStore((s) => s.sessionStats);
  const now = useNow(1000);

  const duration = stats.startTime !== null ? (now - stats.startTime) / 1000 : 0;
  const accuracy = stats.totalSigns > 0 ? stats.confidenceSum / stats.totalSigns : 0;

  return (
    <section aria-label="Session overview" className="grid gap-6 lg:grid-cols-[1fr_24rem]">
      <GlassCard className="p-5 md:p-6">
        <h2 className="mb-4 text-base font-medium text-slate-300">Recent recognized signs</h2>
        {recentSigns.length === 0 ? (
          <p className="text-base text-slate-400">Recognized signs will appear here as you sign.</p>
        ) : (
          <ol className="scrollbar-dark flex gap-3 overflow-x-auto pb-2">
            {recentSigns.map((item, index) => (
              <li
                key={item.id}
                className={`shrink-0 rounded-lg border px-4 py-2.5 ${
                  index === 0
                    ? 'animate-word-appear'
                    : 'border-line bg-navy-800'
                }`}
              >
                <span className="block text-lg font-bold text-white">{item.sign.toUpperCase()}</span>
                <span className="text-sm text-slate-300">{formatPercent(item.confidence)} confidence</span>
              </li>
            ))}
          </ol>
        )}
      </GlassCard>

      <GlassCard className="p-5 md:p-6">
        <h2 className="mb-4 text-base font-medium text-slate-300">Session statistics</h2>
        <dl className="grid grid-cols-2 gap-3">
          <StatItem label="Total signs" value={stats.totalSigns} />
          <StatItem label="Session duration" value={formatDuration(duration)} />
        </dl>
        <div className="mt-4">
          <ConfidenceMeter value={accuracy} label="Accuracy (average confidence)" />
        </div>
      </GlassCard>
    </section>
  );
};

export default BottomBar;

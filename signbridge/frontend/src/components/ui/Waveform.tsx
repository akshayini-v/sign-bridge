import React from 'react';

interface WaveformProps {
  active: boolean;
  bars?: number;
}

/** Subtle animated bars shown while text-to-speech is playing. Decorative only. */
const Waveform: React.FC<WaveformProps> = ({ active, bars = 14 }) => (
  <div className="flex h-7 items-end gap-[3px]" aria-hidden="true">
    {Array.from({ length: bars }, (_, i) => (
      <span
        key={i}
        className={`h-full w-[3px] origin-bottom rounded-full ${
          active ? 'animate-waveform' : 'scale-y-[0.25] opacity-40'
        }`}
        style={{ animationDelay: `${(i * 75) % 500}ms`, animationDuration: '900ms' }}
      />
    ))}
  </div>
);

export default Waveform;

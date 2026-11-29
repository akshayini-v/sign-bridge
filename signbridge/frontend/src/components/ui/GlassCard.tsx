import React from 'react';

interface PanelProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

/** Flat dark panel with a thin border. */
const GlassCard: React.FC<PanelProps> = ({ children, className = '', onClick }) => (
  <div onClick={onClick} className={`rounded-xl border border-line bg-surface ${className}`}>
    {children}
  </div>
);

export default GlassCard;

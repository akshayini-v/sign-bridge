import React from 'react';

type Variant = 'primary' | 'secondary' | 'danger';

interface ControlButtonProps {
  icon?: React.ReactNode;
  label: string;
  onClick: () => void;
  variant?: Variant;
  disabled?: boolean;
}

const variantClasses: Record<Variant, string> = {
  primary: 'border-electric-blue bg-electric-blue text-white hover:bg-electric-500',
  secondary: 'border-line bg-navy-800 text-slate-100 hover:bg-navy-700',
  danger: 'border-red-400/50 bg-transparent text-red-200 hover:bg-red-500/10',
};

/** Labelled button for every camera and translation control. */
const ControlButton: React.FC<ControlButtonProps> = ({ icon, label, onClick, variant = 'secondary', disabled = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`inline-flex items-center gap-2 rounded-md border px-4 py-2.5 text-base font-medium disabled:cursor-not-allowed disabled:opacity-40 ${variantClasses[variant]}`}
  >
    {icon && <span aria-hidden="true" className="shrink-0">{icon}</span>}
    <span>{label}</span>
  </button>
);

export default ControlButton;

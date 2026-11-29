import React from 'react';
import { Settings } from 'lucide-react';
import StatusBadge, { BadgeVariant } from './ui/StatusBadge';
import { useAppStore, HandStatus } from '../store/appStore';
import type { CameraStatus } from '../types';

const HAND_BADGE: Record<HandStatus, { text: string; variant: BadgeVariant }> = {
  idle: { text: 'Not loaded', variant: 'info' },
  loading: { text: 'Loading', variant: 'warning' },
  ready: { text: 'Ready', variant: 'success' },
  error: { text: 'Failed', variant: 'error' },
};

const CAMERA_BADGE: Record<CameraStatus, { text: string; variant: BadgeVariant }> = {
  idle: { text: 'Off', variant: 'info' },
  stopped: { text: 'Off', variant: 'info' },
  requesting: { text: 'Requesting access', variant: 'warning' },
  active: { text: 'On', variant: 'success' },
  denied: { text: 'Permission blocked', variant: 'error' },
  error: { text: 'Error', variant: 'error' },
};

interface HeaderProps {
  onOpenSettings: () => void;
}

const Header: React.FC<HeaderProps> = ({ onOpenSettings }) => {
  const handStatus = useAppStore((s) => s.handStatus);
  const cameraStatus = useAppStore((s) => s.cameraStatus);
  const hand = HAND_BADGE[handStatus];
  const camera = CAMERA_BADGE[cameraStatus];

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-navy-900 px-4 py-4 md:px-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">SignBridge</h1>
        <p className="text-sm text-slate-400">Communication without barriers.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge label="Hand model" status={hand.text} variant={hand.variant} />
        <StatusBadge label="Camera" status={camera.text} variant={camera.variant} />
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          title="Settings"
          className="grid h-10 w-10 place-items-center rounded-md border border-line text-slate-200 hover:bg-navy-800"
        >
          <Settings className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
};

export default Header;

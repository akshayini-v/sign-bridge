import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { listCameras, pickDesktopCamera, CameraDevice } from '../services/camera';
import type { FontSize } from '../types';

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
}

const FONT_SIZES: { value: FontSize; label: string }[] = [
  { value: 'sm', label: 'Small' },
  { value: 'md', label: 'Medium' },
  { value: 'lg', label: 'Large' },
  { value: 'xl', label: 'Extra large' },
];

const VOICES = [
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'en-IN', label: 'English (India)' },
];

const SettingsPanel: React.FC<SettingsPanelProps> = ({ open, onClose }) => {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    listCameras().then(setCameras).catch(() => setCameras([]));
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const sensitivityPct = Math.round(settings.confidenceThreshold * 100);
  const automatic = pickDesktopCamera(cameras);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onClick={(e) => e.stopPropagation()}
        className="scrollbar-dark max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-line bg-surface p-6"
      >
        <header className="mb-6 flex items-center justify-between">
          <h2 id="settings-title" className="text-2xl font-semibold text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            autoFocus
            className="grid h-10 w-10 place-items-center rounded-md border border-line hover:bg-navy-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="flex flex-col gap-7">
          <div>
            <label htmlFor="camera" className="mb-2 block text-lg font-medium text-white">Camera</label>
            <select
              id="camera"
              value={settings.cameraId ?? ''}
              onChange={(e) => updateSettings({ cameraId: e.target.value || null })}
              className="w-full rounded-md border border-line bg-navy-950 px-4 py-3 text-base text-white"
            >
              <option value="">
                Automatic (desktop webcam{automatic ? `: ${automatic.label}` : ''})
              </option>
              {cameras.map((camera) => (
                <option key={camera.id} value={camera.id}>
                  {camera.label}
                </option>
              ))}
            </select>
            <p className="mt-2 text-sm text-slate-400">
              Phone and virtual cameras are skipped in automatic mode. The change applies the next time you start the camera.
            </p>
          </div>

          <div>
            <label htmlFor="sensitivity" className="block text-lg font-medium text-white">
              Detection sensitivity: {sensitivityPct}%
            </label>
            <p className="mb-3 mt-1 text-sm text-slate-400">
              Higher values only accept signs the model is very sure about.
            </p>
            <input
              id="sensitivity"
              type="range"
              min={50}
              max={95}
              step={5}
              value={sensitivityPct}
              onChange={(e) => updateSettings({ confidenceThreshold: Number(e.target.value) / 100 })}
              aria-valuetext={`${sensitivityPct} percent`}
              className="w-full accent-electric-blue"
            />
          </div>

          <fieldset>
            <legend className="mb-2 text-lg font-medium text-white">Text size</legend>
            <div className="grid grid-cols-4 gap-2">
              {FONT_SIZES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={settings.fontSize === option.value}
                  onClick={() => updateSettings({ fontSize: option.value })}
                  className={`rounded-md border px-2 py-2.5 text-sm font-medium ${
                    settings.fontSize === option.value
                      ? 'border-electric-blue bg-electric-blue/15 text-white'
                      : 'border-line text-slate-300 hover:bg-navy-800'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="voice" className="mb-2 block text-lg font-medium text-white">Speech language</label>
            <select
              id="voice"
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value })}
              className="w-full rounded-md border border-line bg-navy-950 px-4 py-3 text-base text-white"
            >
              {VOICES.map((voice) => (
                <option key={voice.value} value={voice.value}>{voice.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rate" className="block text-lg font-medium text-white">
              Speech speed: {settings.speechRate.toFixed(1)}x
            </label>
            <input
              id="rate"
              type="range"
              min={0.5}
              max={1.5}
              step={0.1}
              value={settings.speechRate}
              onChange={(e) => updateSettings({ speechRate: Number(e.target.value) })}
              className="mt-3 w-full accent-electric-blue"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <span id="bbox-label" className="block text-lg font-medium text-white">Show detection box</span>
              <span className="text-sm text-slate-400">Outlines the detected hand on the camera feed.</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.showBoundingBoxes}
              aria-labelledby="bbox-label"
              onClick={() => updateSettings({ showBoundingBoxes: !settings.showBoundingBoxes })}
              className={`relative h-7 w-12 shrink-0 rounded-full border ${
                settings.showBoundingBoxes ? 'border-electric-blue bg-electric-blue' : 'border-line bg-navy-950'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                  settings.showBoundingBoxes ? 'left-6' : 'left-0.5'
                }`}
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPanel;

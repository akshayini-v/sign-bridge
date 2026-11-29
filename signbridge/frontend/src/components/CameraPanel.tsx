import React, { RefObject, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, CameraOff, Loader2, Maximize, Minimize, Pause, Play, RotateCcw } from 'lucide-react';
import GlassCard from './ui/GlassCard';
import StatusBadge, { BadgeVariant } from './ui/StatusBadge';
import ControlButton from './ui/ControlButton';
import ConfidenceMeter from './ui/ConfidenceMeter';
import { useAppStore } from '../store/appStore';
import { useNow } from '../hooks/useNow';
import type { CameraStatus, DetectionHistoryItem, DetectionStatus } from '../types';
import type { SignPipeline } from '../hooks/useSignPipeline';
import { formatPercent } from '../utils';

/** A detection older than this is treated as "no sign currently visible". */
const FRESH_MS = 1200;

const CAMERA_BADGE: Record<CameraStatus, { text: string; variant: BadgeVariant }> = {
  idle: { text: 'Off', variant: 'info' },
  stopped: { text: 'Off', variant: 'info' },
  requesting: { text: 'Requesting access', variant: 'warning' },
  active: { text: 'On', variant: 'success' },
  denied: { text: 'Permission blocked', variant: 'error' },
  error: { text: 'Error', variant: 'error' },
};

const STATUS_LABEL: Record<DetectionStatus, string> = {
  added: 'Gesture recognized, added to sentence',
  held: 'Held, not repeated',
  'low-confidence': 'Low confidence, not added',
  unknown: 'Unknown gesture',
};

interface CameraPanelProps {
  videoRef: RefObject<HTMLVideoElement>;
  canvasRef: RefObject<HTMLCanvasElement>;
  pipeline: SignPipeline;
  onStartTranslating: () => void;
}

const CameraPanel: React.FC<CameraPanelProps> = ({ videoRef, canvasRef, pipeline, onStartTranslating }) => {
  const cameraStatus = useAppStore((s) => s.cameraStatus);
  const cameraError = useAppStore((s) => s.cameraError);
  const cameraLabel = useAppStore((s) => s.cameraLabel);
  const translationStatus = useAppStore((s) => s.translationStatus);
  const latest = useAppStore((s) => s.latestDetection);
  const frameSize = useAppStore((s) => s.frameSize);
  const settings = useAppStore((s) => s.settings);
  const detectionHistory = useAppStore((s) => s.detectionHistory);

  const now = useNow(250);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const cameraActive = cameraStatus === 'active';
  const translating = translationStatus === 'translating';
  const fresh = latest !== null && now - latest.receivedAt < FRESH_MS;
  const freshSign = fresh && latest?.recognized ? latest : null;
  const badge = CAMERA_BADGE[cameraStatus];

  const statusText = (() => {
    if (!cameraActive) return 'Camera is off';
    if (!translating) return translationStatus === 'paused' ? 'Translation paused' : 'Press Start Translation';
    if (!fresh || !latest) return 'Scanning for signs';
    return STATUS_LABEL[latest.status];
  })();

  const showBox = Boolean(freshSign?.bbox && frameSize && settings.showBoundingBoxes);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await containerRef.current.requestFullscreen?.();
    }
  };

  return (
    <GlassCard className="flex flex-col gap-5 p-5 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold text-white">Camera</h2>
        <div className="flex flex-wrap items-center gap-3">
          {cameraActive && cameraLabel && <span className="text-sm text-slate-400">{cameraLabel}</span>}
          <StatusBadge label="Camera" status={badge.text} variant={badge.variant} />
        </div>
      </header>

      {/* Camera feed */}
      <div
        ref={containerRef}
        className={`relative overflow-hidden bg-black ${
          isFullscreen ? 'h-screen w-screen' : 'aspect-video rounded-lg border border-line'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          aria-label="Live webcam feed"
          className="h-full w-full object-cover"
          style={{ transform: 'scaleX(-1)' }}
        />
        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

        {cameraActive && translating && (
          <div aria-hidden="true" className="sb-scan-line bg-electric-blue/80" />
        )}

        {/* Detection box. viewBox = frame size sent to the server; slice matches object-cover. */}
        {cameraActive && showBox && freshSign?.bbox && frameSize && (
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox={`0 0 ${frameSize.width} ${frameSize.height}`}
            preserveAspectRatio="xMidYMid slice"
          >
            {(() => {
              const [x1, y1, x2, y2] = freshSign.bbox;
              const w = frameSize.width;
              // Mirror x so the box lines up with the mirrored video.
              const mx1 = w - x2;
              const mx2 = w - x1;
              return (
                <>
                  <rect
                    x={mx1}
                    y={y1}
                    width={mx2 - mx1}
                    height={y2 - y1}
                    fill="none"
                    stroke="#60a5fa"
                    strokeWidth={Math.max(3, w / 160)}
                  />
                  <text
                    x={mx1}
                    y={Math.max(28, y1 - 10)}
                    fill="#ffffff"
                    fontSize={Math.max(22, w / 26)}
                    fontWeight={600}
                    style={{ paintOrder: 'stroke', stroke: '#0b0d10', strokeWidth: 6 }}
                  >
                    {`${freshSign.gesture.toUpperCase()} ${formatPercent(freshSign.confidence)}`}
                  </text>
                </>
              );
            })()}
          </svg>
        )}

        {!cameraActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-navy-950/95 p-6 text-center">
            <div aria-hidden="true">
              {cameraStatus === 'requesting' ? (
                <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
              ) : cameraStatus === 'denied' || cameraStatus === 'error' ? (
                <AlertTriangle className="h-8 w-8 text-red-300" />
              ) : (
                <Camera className="h-8 w-8 text-slate-300" />
              )}
            </div>
            <div className="max-w-md">
              <h3 className="text-xl font-semibold text-white">
                {cameraStatus === 'requesting'
                  ? 'Waiting for camera permission'
                  : cameraStatus === 'denied' || cameraStatus === 'error'
                  ? 'The camera is not available'
                  : 'Camera is off'}
              </h3>
              <p className="mt-2 text-base text-slate-300">
                {cameraStatus === 'denied' || cameraStatus === 'error'
                  ? cameraError
                  : 'SignBridge reads signs from the webcam on this computer. Nothing is recorded or stored.'}
              </p>
            </div>
            {cameraStatus !== 'requesting' && (
              <button
                type="button"
                onClick={onStartTranslating}
                className="inline-flex items-center gap-2 rounded-md bg-electric-blue px-6 py-3 text-lg font-semibold text-white hover:bg-electric-500"
              >
                <Play className="h-5 w-5" aria-hidden="true" />
                {cameraStatus === 'denied' || cameraStatus === 'error' ? 'Try again' : 'Start Translating'}
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={toggleFullscreen}
          disabled={!cameraActive}
          aria-label={isFullscreen ? 'Exit full-screen camera' : 'Enter full-screen camera'}
          className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-md border border-line bg-navy-950/80 text-white hover:bg-navy-900 disabled:opacity-40"
        >
          {isFullscreen ? <Minimize className="h-5 w-5" aria-hidden="true" /> : <Maximize className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {/* Controls */}
      <div role="toolbar" aria-label="Camera and translation controls" className="flex flex-wrap gap-2">
        {cameraActive ? (
          <ControlButton icon={<CameraOff className="h-5 w-5" />} label="Stop Camera" variant="danger" onClick={pipeline.stopCamera} />
        ) : (
          <ControlButton
            icon={<Camera className="h-5 w-5" />}
            label="Start Camera"
            variant="primary"
            onClick={() => void pipeline.startCamera()}
            disabled={cameraStatus === 'requesting'}
          />
        )}
        {translating ? (
          <ControlButton icon={<Pause className="h-5 w-5" />} label="Pause Translation" onClick={pipeline.pauseTranslation} />
        ) : (
          <ControlButton
            icon={<Play className="h-5 w-5" />}
            label="Start Translation"
            variant="primary"
            onClick={pipeline.startTranslation}
            disabled={!cameraActive}
          />
        )}
        <ControlButton icon={<RotateCcw className="h-5 w-5" />} label="Reset Translation" onClick={pipeline.resetTranslation} />
      </div>

      {/* Live readout */}
      <section aria-label="Detection readout" className="grid gap-5 rounded-lg border border-line bg-navy-950 p-4 md:grid-cols-2">
        <dl className="flex flex-col gap-3">
          <div>
            <dt className="text-sm text-slate-400">Detected sign</dt>
            <dd className="text-3xl font-semibold text-white" aria-live="polite">
              {freshSign ? freshSign.gesture.toUpperCase() : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-slate-400">Status</dt>
            <dd className="text-base text-slate-100" aria-live="polite">{statusText}</dd>
          </div>
        </dl>
        <ConfidenceMeter value={freshSign ? freshSign.confidence : 0} />
      </section>

      {/* Detected sign cards */}
      <section aria-label="Detected signs">
        <h3 className="mb-3 text-base font-medium text-slate-300">Detected signs</h3>
        {detectionHistory.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-4 text-slate-400">No signs detected yet.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-3">
            {detectionHistory.slice(0, 3).map((item, index) => (
              <SignCard key={item.id} item={item} highlight={index === 0 && fresh} />
            ))}
          </ul>
        )}
      </section>
    </GlassCard>
  );
};

const SignCard: React.FC<{ item: DetectionHistoryItem; highlight: boolean }> = ({ item, highlight }) => (
  <li className={`rounded-lg border bg-navy-950 p-4 ${highlight ? 'border-electric-blue' : 'border-line'}`}>
    <div className="flex items-start justify-between gap-2">
      <span className="text-xl font-semibold text-white">{item.gesture.toUpperCase()}</span>
      {item.demo_mode && <span className="rounded border border-orange-400/40 px-1.5 py-0.5 text-xs text-orange-200">Demo</span>}
    </div>
    <p className="mt-1 text-sm text-slate-300">Confidence {formatPercent(item.confidence)}</p>
    <p className="mt-2 text-sm text-slate-400">{STATUS_LABEL[item.status]}</p>
  </li>
);

export default CameraPanel;

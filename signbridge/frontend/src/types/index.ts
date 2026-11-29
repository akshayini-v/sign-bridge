// ─────────────────────────── Status unions ───────────────────────────

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'error' | 'stopped';
export type ModelStatus = 'idle' | 'connecting' | 'connected' | 'demo' | 'offline';
export type TranslationStatus = 'idle' | 'translating' | 'paused';
export type TTSStatus = 'idle' | 'speaking';

/**
 * What happened to a single detection:
 * - added          : sign was appended to the sentence
 * - held           : same sign still being held; not appended again
 * - low-confidence : recognised, but below the sensitivity threshold
 * - unknown        : no recognised sign in this frame
 */
export type DetectionStatus = 'added' | 'held' | 'low-confidence' | 'unknown';

export type FontSize = 'sm' | 'md' | 'lg' | 'xl';

// ─────────────────────────── Detection ───────────────────────────

/** One detection result from the backend. bbox is [x1, y1, x2, y2] in pixels of the frame sent. */
export interface DetectionResult {
  gesture: string;
  confidence: number;
  timestamp: string;
  recognized: boolean;
  bbox: [number, number, number, number] | null;
  demo_mode: boolean;
}

export interface DetectionHistoryItem extends DetectionResult {
  id: string;
  status: DetectionStatus;
  receivedAt: number;
}

export interface RecentSign {
  id: string;
  sign: string;
  confidence: number;
  at: number;
}

// ─────────────────────────── Session ───────────────────────────

export interface SessionStats {
  totalSigns: number;
  confidenceSum: number;
  startTime: number | null;
}

// ─────────────────────────── Settings ───────────────────────────

export interface AppSettings {
  confidenceThreshold: number; // 0-1
  fontSize: FontSize;
  language: string;            // BCP-47 voice language, e.g. 'en-US'
  showBoundingBoxes: boolean;
  speechRate: number;          // 0.5 - 1.5
  cameraId: string | null;     // chosen camera; null = automatic desktop webcam
}

// ─────────────────────────── WebSocket messages (server -> client) ───────────────────────────

export type ServerMessage =
  | ({ type: 'detection' } & DetectionResult)
  | { type: 'status'; demo_mode: boolean; loaded?: boolean; detector_type?: string; paused?: boolean }
  | { type: 'paused' | 'resumed' | 'skipped'; timestamp?: string }
  | { type: 'ping'; timestamp: string }
  | { type: 'ack'; command: string; accepted: boolean }
  | { type: 'error'; message: string };

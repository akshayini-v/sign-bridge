import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

/** MediaPipe hand landmarker: finds the 21 landmarks of one hand in each video frame. */

const WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export interface Point {
  x: number; // 0-1 of frame width
  y: number; // 0-1 of frame height
  z: number;
}

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private loading: Promise<void> | null = null;

  get ready(): boolean {
    return this.landmarker !== null;
  }

  init(): Promise<void> {
    if (this.landmarker) return Promise.resolve();
    if (!this.loading) {
      this.loading = (async () => {
        const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
        const options = {
          runningMode: 'VIDEO' as const,
          numHands: 1,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        };
        try {
          this.landmarker = await HandLandmarker.createFromOptions(fileset, {
            ...options,
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          });
        } catch {
          // GPU delegate unavailable: fall back to CPU.
          this.landmarker = await HandLandmarker.createFromOptions(fileset, {
            ...options,
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
          });
        }
      })();
    }
    return this.loading;
  }

  /** Landmarks of the first hand in the current frame, or null when no hand is visible. */
  detect(video: HTMLVideoElement, timestampMs: number): Point[] | null {
    if (!this.landmarker) return null;
    const result = this.landmarker.detectForVideo(video, timestampMs);
    return result.landmarks[0] ?? null;
  }
}

/**
 * Turns 21 landmarks into 63 numbers that do not depend on where the hand is
 * or how far it is from the camera: translate to the wrist, then scale.
 */
export function toFeatures(points: Point[]): number[] {
  const wrist = points[0];
  const relative = points.map((p) => ({ x: p.x - wrist.x, y: p.y - wrist.y, z: p.z - wrist.z }));
  let scale = 0;
  for (const p of relative) scale = Math.max(scale, Math.hypot(p.x, p.y));
  if (scale === 0) scale = 1;
  return relative.flatMap((p) => [p.x / scale, p.y / scale, p.z / scale]);
}

/** Bounding box in video pixels: [x1, y1, x2, y2] with a small margin. */
export function handBox(points: Point[], width: number, height: number): [number, number, number, number] {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const pad = 0.05;
  return [
    Math.max(0, (Math.min(...xs) - pad) * width),
    Math.max(0, (Math.min(...ys) - pad) * height),
    Math.min(width, (Math.max(...xs) + pad) * width),
    Math.min(height, (Math.max(...ys) + pad) * height),
  ];
}

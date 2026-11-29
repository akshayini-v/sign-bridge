/** CameraManager: webcam access, desktop camera selection, and JPEG frame capture. */

export type CameraErrorCode = 'unsupported' | 'denied' | 'not-found' | 'busy' | 'unknown';

export class CameraError extends Error {
  readonly code: CameraErrorCode;

  constructor(code: CameraErrorCode, message: string) {
    super(message);
    this.name = 'CameraError';
    this.code = code;
  }
}

export interface CameraDevice {
  id: string;
  label: string;
}

/** Phones, tablets and virtual cameras that Windows or the browser may offer instead of the desktop webcam. */
const NON_DESKTOP_CAMERA = /iphone|ipad|continuity|phone|android|virtual|obs|ndi/i;

const VIDEO_SIZE = { width: { ideal: 640 }, height: { ideal: 480 } };

export async function listCameras(): Promise<CameraDevice[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === 'videoinput')
    .map((d, index) => ({ id: d.deviceId, label: d.label || `Camera ${index + 1}` }));
}

/** The first camera that is not a phone or virtual camera; falls back to the first one listed. */
export function pickDesktopCamera(cameras: CameraDevice[]): CameraDevice | null {
  return cameras.find((c) => !NON_DESKTOP_CAMERA.test(c.label)) ?? cameras[0] ?? null;
}

function mapError(err: unknown): CameraError {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return new CameraError('denied', 'Camera permission was blocked. Click the camera icon in the address bar, allow camera access for this site, then try again.');
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return new CameraError('not-found', 'No camera was found on this computer.');
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return new CameraError('busy', 'The camera is in use by another application.');
  }
  return new CameraError('unknown', 'The camera could not be started.');
}

export class CameraManager {
  private stream: MediaStream | null = null;

  get isActive(): boolean {
    return this.stream !== null;
  }

  /**
   * Opens the desktop webcam. `preferredId` is the camera chosen in Settings;
   * when it is not set, phone and virtual cameras are skipped.
   * Resolves with the label of the camera that is in use.
   */
  async start(video: HTMLVideoElement, preferredId: string | null): Promise<string> {
    if (this.stream) return this.currentLabel();

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new CameraError('unsupported', 'This browser cannot access the camera. Try Chrome or Edge on this computer.');
    }

    try {
      // A first request grants permission and reveals device names.
      let stream = await navigator.mediaDevices.getUserMedia({ video: VIDEO_SIZE, audio: false });
      const cameras = await listCameras();
      const target = cameras.find((c) => c.id === preferredId) ?? pickDesktopCamera(cameras);
      const inUse = stream.getVideoTracks()[0]?.getSettings().deviceId;

      if (target && target.id !== inUse) {
        stream.getTracks().forEach((t) => t.stop());
        stream = await navigator.mediaDevices.getUserMedia({
          video: { ...VIDEO_SIZE, deviceId: { exact: target.id } },
          audio: false,
        });
      }
      this.stream = stream;
    } catch (err) {
      throw mapError(err);
    }

    video.srcObject = this.stream;
    video.muted = true;
    try {
      await video.play();
    } catch {
      // autoPlay on the element covers most browsers.
    }
    return this.currentLabel();
  }

  stop(video?: HTMLVideoElement | null): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (video) video.srcObject = null;
  }

  private currentLabel(): string {
    return this.stream?.getVideoTracks()[0]?.label || 'Camera';
  }
}

export interface CapturedFrame {
  blob: Blob;
  width: number;
  height: number;
}

const CAPTURE_MAX_WIDTH = 640;
const JPEG_QUALITY = 0.7;

/** Draw the current video frame to a canvas and encode it as JPEG (unmirrored). */
export function captureFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): Promise<CapturedFrame | null> {
  const { videoWidth, videoHeight } = video;
  if (!videoWidth || !videoHeight) return Promise.resolve(null);

  const scale = Math.min(1, CAPTURE_MAX_WIDTH / videoWidth);
  const width = Math.round(videoWidth * scale);
  const height = Math.round(videoHeight * scale);

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(video, 0, 0, width, height);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob ? { blob, width, height } : null),
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}

import { RefObject, useCallback, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { CameraError, CameraManager } from '../services/camera';
import { HandTracker, handBox, toFeatures } from '../services/handTracker';
import { signClassifier } from '../services/signClassifier';
import { useAppStore } from '../store/appStore';
import type { DetectionResult } from '../types';
import { GestureDebouncer } from '../utils/sentenceBuilder';

const TICK_MS = 100;            // how often a camera frame is analysed (about 10 per second)
const PAUSE_MS = 2500;          // silence after which the sentence gets a full stop
const PAUSE_CHECK_MS = 500;
const RECORD_SAMPLES = 25;      // frames captured per "Record sign" press
const RECORD_IDLE_TICKS = 80;   // about 8 seconds without a hand before recording gives up

export interface SignPipeline {
  /** Opens the desktop camera and loads the hand model. Resolves true on success. */
  startCamera: () => Promise<boolean>;
  stopCamera: () => void;
  startTranslation: () => void;
  pauseTranslation: () => void;
  resetTranslation: () => void;
  /** Capture RECORD_SAMPLES frames of the sign currently shown and store them under `label`. */
  recordSamples: (label: string) => void;
  deleteLabel: (label: string) => void;
}

/**
 * Runs in the browser on every camera frame:
 *   camera frame -> hand landmarks -> taught-sign classifier -> debouncer -> sentence
 * Recording a sign stores the landmark features of the next frames.
 */
export function useSignPipeline(videoRef: RefObject<HTMLVideoElement>): SignPipeline {
  const cameraRef = useRef<CameraManager>(new CameraManager());
  const trackerRef = useRef<HandTracker>(new HandTracker());
  const debouncerRef = useRef<GestureDebouncer>(new GestureDebouncer());
  const translatingRef = useRef(false);
  const recordingRef = useRef<{ label: string; remaining: number; total: number; idleTicks: number } | null>(null);
  const tickTimerRef = useRef<number | null>(null);
  const pauseTimerRef = useRef<number | null>(null);

  const refreshCounts = useCallback(() => {
    useAppStore.getState().setTeachCounts(signClassifier.counts());
  }, []);

  // ── Detection ─────────────────────────────────────────────────────────
  const handleDetection = useCallback((result: DetectionResult) => {
    const store = useAppStore.getState();
    const now = Date.now();
    const debouncer = debouncerRef.current;

    if (!result.recognized || !result.gesture) {
      debouncer.feed(null, now);
      store.recordDetection(result, 'unknown');
      return;
    }
    if (result.confidence < store.settings.confidenceThreshold) {
      debouncer.feed(null, now);
      store.recordDetection(result, 'low-confidence');
      return;
    }

    const committed = debouncer.feed(result.gesture, now);
    if (committed) {
      store.commitSign(committed, result.confidence);
      store.recordDetection(result, 'added');
    } else {
      store.recordDetection(result, 'held');
    }
  }, []);

  // ── Frame analysis ────────────────────────────────────────────────────
  const tick = useCallback(() => {
    const video = videoRef.current;
    const tracker = trackerRef.current;
    if (!video || video.readyState < 2 || !tracker.ready) return;

    const store = useAppStore.getState();
    if (video.videoWidth && store.frameSize?.width !== video.videoWidth) {
      store.setFrameSize({ width: video.videoWidth, height: video.videoHeight });
    }

    const hand = tracker.detect(video, performance.now());
    const features = hand ? toFeatures(hand) : null;

    // Teaching: collect samples while the user holds a sign.
    const recording = recordingRef.current;
    if (recording) {
      if (features) {
        signClassifier.add(recording.label, features);
        recording.remaining -= 1;
        recording.idleTicks = 0;
        store.setRecording(recording.remaining > 0 ? { label: recording.label, remaining: recording.remaining, total: recording.total } : null);
        if (recording.remaining <= 0) {
          recordingRef.current = null;
          refreshCounts();
          toast.success(`Saved ${recording.total} samples for ${recording.label}`);
        }
      } else {
        recording.idleTicks += 1;
        if (recording.idleTicks > RECORD_IDLE_TICKS) {
          recordingRef.current = null;
          store.setRecording(null);
          toast.error('No hand was seen, so nothing was recorded. Hold your hand in view and try again.');
        }
      }
    }

    // Translating: classify the hand and feed the sentence.
    if (translatingRef.current) {
      const prediction = features ? signClassifier.predict(features) : null;
      handleDetection({
        gesture: prediction?.label ?? '',
        confidence: prediction?.confidence ?? 0,
        timestamp: new Date().toISOString(),
        recognized: prediction !== null,
        bbox: hand ? handBox(hand, video.videoWidth, video.videoHeight) : null,
        demo_mode: false,
      });
    }
  }, [videoRef, handleDetection, refreshCounts]);

  const stopTicking = useCallback(() => {
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
  }, []);

  const startTicking = useCallback(() => {
    if (tickTimerRef.current === null) {
      tickTimerRef.current = window.setInterval(tick, TICK_MS);
    }
  }, [tick]);

  // ── Public controls ───────────────────────────────────────────────────
  const startCamera = useCallback(async (): Promise<boolean> => {
    const store = useAppStore.getState();
    const video = videoRef.current;
    if (!video) return false;
    if (cameraRef.current.isActive) return true;

    store.setCameraStatus('requesting');
    try {
      const label = await cameraRef.current.start(video, useAppStore.getState().settings.cameraId);
      store.setCameraLabel(label);
    } catch (err) {
      const error = err instanceof CameraError ? err : new CameraError('unknown', 'The camera could not be started.');
      store.setCameraStatus(error.code === 'denied' ? 'denied' : 'error', error.message);
      toast.error(error.message);
      return false;
    }

    store.setCameraStatus('active');
    toast.success('Camera connected');

    store.setHandStatus('loading');
    trackerRef.current
      .init()
      .then(() => useAppStore.getState().setHandStatus('ready'))
      .catch(() => {
        useAppStore.getState().setHandStatus('error');
        toast.error('The hand model could not be loaded. Check your internet connection and reload.');
      });

    startTicking();
    return true;
  }, [videoRef, startTicking]);

  const stopCamera = useCallback(() => {
    stopTicking();
    translatingRef.current = false;
    recordingRef.current = null;
    debouncerRef.current.reset();
    cameraRef.current.stop(videoRef.current);

    const store = useAppStore.getState();
    store.setCameraStatus('stopped');
    store.setCameraLabel(null);
    store.setTranslationStatus('idle');
    store.setRecording(null);
    store.setFrameSize(null);
    toast('Camera stopped');
  }, [stopTicking, videoRef]);

  const startTranslation = useCallback(() => {
    if (!cameraRef.current.isActive) {
      toast.error('Start the camera first.');
      return;
    }
    if (!trackerRef.current.ready) {
      toast('The hand model is still loading. Try again in a moment.');
      return;
    }
    if (Object.keys(signClassifier.counts()).length === 0) {
      toast.error('Teach at least one sign first, in the Teach signs panel.');
      return;
    }
    translatingRef.current = true;
    debouncerRef.current.reset();
    useAppStore.getState().setTranslationStatus('translating');
    startTicking();
  }, [startTicking]);

  const pauseTranslation = useCallback(() => {
    if (!translatingRef.current) return;
    translatingRef.current = false;
    debouncerRef.current.reset();
    useAppStore.getState().setTranslationStatus('paused');
    toast('Translation paused');
  }, []);

  const resetTranslation = useCallback(() => {
    debouncerRef.current.reset();
    useAppStore.getState().resetSession();
    toast.success('Translation reset');
  }, []);

  const recordSamples = useCallback(
    (rawLabel: string) => {
      const label = rawLabel.trim().toUpperCase();
      if (!label) {
        toast.error('Type the name of the sign first.');
        return;
      }
      if (!cameraRef.current.isActive || !trackerRef.current.ready) {
        toast.error('Start the camera and wait for the hand model to load.');
        return;
      }
      recordingRef.current = { label, remaining: RECORD_SAMPLES, total: RECORD_SAMPLES, idleTicks: 0 };
      useAppStore.getState().setRecording({ label, remaining: RECORD_SAMPLES, total: RECORD_SAMPLES });
    },
    [],
  );

  const deleteLabel = useCallback(
    (label: string) => {
      signClassifier.remove(label);
      refreshCounts();
      toast(`Removed ${label}`);
    },
    [refreshCounts],
  );

  // ── Pause detection: close the sentence after a silent gap ─────────────
  useEffect(() => {
    pauseTimerRef.current = window.setInterval(() => {
      const store = useAppStore.getState();
      if (store.lastSignAt > 0 && Date.now() - store.lastSignAt > PAUSE_MS) {
        store.endSentence();
      }
    }, PAUSE_CHECK_MS);
    refreshCounts();
    return () => {
      if (pauseTimerRef.current !== null) window.clearInterval(pauseTimerRef.current);
    };
  }, [refreshCounts]);

  // ── Cleanup on unmount ────────────────────────────────────────────────
  useEffect(() => {
    const camera = cameraRef;
    return () => {
      stopTicking();
      camera.current.stop(null);
    };
  }, [stopTicking]);

  return useMemo(
    () => ({
      startCamera,
      stopCamera,
      startTranslation,
      pauseTranslation,
      resetTranslation,
      recordSamples,
      deleteLabel,
    }),
    [startCamera, stopCamera, startTranslation, pauseTranslation, resetTranslation, recordSamples, deleteLabel],
  );
}

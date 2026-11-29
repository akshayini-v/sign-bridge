import { create } from 'zustand';
import type {
  AppSettings,
  CameraStatus,
  DetectionHistoryItem,
  DetectionResult,
  DetectionStatus,
  ModelStatus,
  RecentSign,
  SessionStats,
  TTSStatus,
  TranslationStatus,
} from '../types';
import { generateId } from '../utils';
import { appendPhrase, appendSign, closeSentence, removeLastWord } from '../utils/sentenceBuilder';

export type HandStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface RecordingState {
  label: string;
  remaining: number;
  total: number;
}

const DEFAULT_SETTINGS: AppSettings = {
  confidenceThreshold: 0.7,
  fontSize: 'lg',
  language: 'en-US',
  showBoundingBoxes: true,
  speechRate: 1,
  cameraId: null,
};

const MAX_HISTORY = 50;
const MAX_RECENT_SIGNS = 12;
const MAX_MESSAGES = 20;

const emptyStats = (): SessionStats => ({ totalSigns: 0, confidenceSum: 0, startTime: null });

export interface AppState {
  cameraStatus: CameraStatus;
  cameraError: string | null;
  cameraLabel: string | null;
  modelStatus: ModelStatus;
  isDemoMode: boolean;
  translationStatus: TranslationStatus;
  ttsStatus: TTSStatus;

  currentTranslation: string;
  lastSign: string | null;
  lastSignAt: number; // ms timestamp of the last committed sign, 0 when none

  messageHistory: string[];
  detectionHistory: DetectionHistoryItem[];
  latestDetection: DetectionHistoryItem | null;
  recentSigns: RecentSign[];

  frameSize: { width: number; height: number } | null;
  sessionStats: SessionStats;
  settings: AppSettings;

  handStatus: HandStatus;
  teachCounts: Record<string, number>;
  recording: RecordingState | null;
  listening: boolean;
  interimSpeech: string;
}

export interface AppActions {
  setHandStatus: (status: HandStatus) => void;
  setTeachCounts: (counts: Record<string, number>) => void;
  setRecording: (recording: RecordingState | null) => void;
  setListening: (listening: boolean) => void;
  setInterimSpeech: (text: string) => void;
  /** Add spoken text to the sentence. */
  appendSpeech: (text: string) => void;
  setCameraStatus: (status: CameraStatus, error?: string | null) => void;
  setCameraLabel: (label: string | null) => void;
  setModelStatus: (status: ModelStatus) => void;
  setTranslationStatus: (status: TranslationStatus) => void;
  setTTSStatus: (status: TTSStatus) => void;
  setFrameSize: (size: { width: number; height: number } | null) => void;

  /** Record what the latest frame showed (drives the right-hand panel). */
  recordDetection: (result: DetectionResult, status: DetectionStatus) => void;
  /** Append a debounced sign to the sentence. */
  commitSign: (sign: string, confidence: number) => void;
  undoLastWord: () => void;
  /** Close the sentence with a full stop (triggered by pause detection). */
  endSentence: () => void;
  /** Manual edit of the generated sentence. */
  setCurrentTranslation: (text: string) => void;
  /** Move the current sentence into message history and start a new one. */
  clearTranslation: () => void;
  resetSession: () => void;

  updateSettings: (partial: Partial<AppSettings>) => void;
}

export type AppStore = AppState & AppActions;

export const useAppStore = create<AppStore>()((set, get) => ({
  cameraStatus: 'idle',
  cameraError: null,
  cameraLabel: null,
  modelStatus: 'idle',
  isDemoMode: false,
  translationStatus: 'idle',
  ttsStatus: 'idle',

  currentTranslation: '',
  lastSign: null,
  lastSignAt: 0,

  messageHistory: [],
  detectionHistory: [],
  latestDetection: null,
  recentSigns: [],

  handStatus: 'idle',
  teachCounts: {},
  recording: null,
  listening: false,
  interimSpeech: '',

  setHandStatus: (handStatus) => set({ handStatus }),
  setTeachCounts: (teachCounts) => set({ teachCounts }),
  setRecording: (recording) => set({ recording }),
  setListening: (listening) => set({ listening }),
  setInterimSpeech: (interimSpeech) => set({ interimSpeech }),

  appendSpeech: (text) =>
    set((state) => ({
      currentTranslation: appendPhrase(state.currentTranslation, text),
      lastSign: null,
      lastSignAt: Date.now(),
    })),

  frameSize: null,
  sessionStats: emptyStats(),
  settings: DEFAULT_SETTINGS,

  setCameraStatus: (cameraStatus, error = null) =>
    set((state) => ({
      cameraStatus,
      cameraError: error,
      sessionStats:
        cameraStatus === 'active' && state.sessionStats.startTime === null
          ? { ...state.sessionStats, startTime: Date.now() }
          : state.sessionStats,
    })),

  setCameraLabel: (cameraLabel) => set({ cameraLabel }),

  setModelStatus: (modelStatus) => set({ modelStatus, isDemoMode: modelStatus === 'demo' }),

  setTranslationStatus: (translationStatus) => set({ translationStatus }),

  setTTSStatus: (ttsStatus) => set({ ttsStatus }),

  setFrameSize: (frameSize) => set({ frameSize }),

  recordDetection: (result, status) =>
    set((state) => {
      const item: DetectionHistoryItem = { ...result, id: generateId(), status, receivedAt: Date.now() };
      const previous = state.detectionHistory[0];
      const isNewEntry =
        status !== 'unknown' &&
        !(previous && previous.gesture === result.gesture && previous.status === status);

      return {
        latestDetection: item,
        detectionHistory: isNewEntry
          ? [item, ...state.detectionHistory].slice(0, MAX_HISTORY)
          : state.detectionHistory,
      };
    }),

  commitSign: (sign, confidence) =>
    set((state) => {
      const now = Date.now();
      const stats = state.sessionStats;
      return {
        currentTranslation: appendSign(state.currentTranslation, sign, state.lastSign),
        lastSign: sign,
        lastSignAt: now,
        recentSigns: [{ id: generateId(), sign, confidence, at: now }, ...state.recentSigns].slice(0, MAX_RECENT_SIGNS),
        sessionStats: {
          ...stats,
          totalSigns: stats.totalSigns + 1,
          confidenceSum: stats.confidenceSum + confidence,
          startTime: stats.startTime ?? now,
        },
      };
    }),

  undoLastWord: () => {
    const state = get();
    if (!state.currentTranslation.trim()) return;

    const [latest, ...rest] = state.recentSigns;
    const stats = state.sessionStats;
    const text = removeLastWord(state.currentTranslation);

    set({
      currentTranslation: text,
      lastSign: null,
      lastSignAt: 0,
      recentSigns: latest ? rest : state.recentSigns,
      sessionStats: latest
        ? {
            ...stats,
            totalSigns: Math.max(0, stats.totalSigns - 1),
            confidenceSum: Math.max(0, stats.confidenceSum - latest.confidence),
          }
        : stats,
      translationStatus: text ? state.translationStatus : 'idle',
    });
  },

  endSentence: () =>
    set((state) => ({
      currentTranslation: closeSentence(state.currentTranslation),
      lastSign: null,
      lastSignAt: 0,
    })),

  setCurrentTranslation: (text) => set({ currentTranslation: text, lastSign: null, lastSignAt: 0 }),

  clearTranslation: () =>
    set((state) => ({
      currentTranslation: '',
      lastSign: null,
      lastSignAt: 0,
      messageHistory: state.currentTranslation.trim()
        ? [closeSentence(state.currentTranslation), ...state.messageHistory].slice(0, MAX_MESSAGES)
        : state.messageHistory,
    })),

  resetSession: () =>
    set({
      currentTranslation: '',
      lastSign: null,
      lastSignAt: 0,
      messageHistory: [],
      detectionHistory: [],
      latestDetection: null,
      recentSigns: [],
      sessionStats: {
        ...emptyStats(),
        startTime: get().cameraStatus === 'active' ? Date.now() : null,
      },
    }),

  updateSettings: (partial) => set((state) => ({ settings: { ...state.settings, ...partial } })),
}));

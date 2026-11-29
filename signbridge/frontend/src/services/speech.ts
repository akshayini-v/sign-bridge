/** SpeechEngine: text-to-speech through the browser's Web Speech API. */

export const speechSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

export interface SpeakOptions {
  lang: string;
  rate: number;
  onEnd: () => void;
  onError: (reason: string) => void;
}

// Keep a reference so the utterance is not garbage-collected before it finishes (Chrome bug).
let currentUtterance: SpeechSynthesisUtterance | null = null;

export function speak(text: string, options: SpeakOptions): void {
  if (!speechSupported()) {
    options.onError('unsupported');
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = options.lang;
  utterance.rate = options.rate;
  utterance.pitch = 1;
  currentUtterance = utterance;

  utterance.onend = () => {
    currentUtterance = null;
    options.onEnd();
  };
  utterance.onerror = (event) => {
    currentUtterance = null;
    if (event.error === 'interrupted' || event.error === 'canceled') {
      options.onEnd(); // user pressed stop
    } else {
      options.onError(event.error);
    }
  };

  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  if (speechSupported()) window.speechSynthesis.cancel();
  currentUtterance = null;
}

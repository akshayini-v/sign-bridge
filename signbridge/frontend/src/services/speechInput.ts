/** Speech-to-text through the browser's Web Speech API (Chrome and Edge). */

interface SpeechHandlers {
  onFinal: (text: string) => void;
  onInterim: (text: string) => void;
  onListeningChange: (listening: boolean) => void;
  onError: (reason: string) => void;
}

type RecognitionCtor = new () => SpeechRecognitionLike;

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: any) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const speechInputSupported = (): boolean => recognitionCtor() !== null;

export class SpeechInput {
  private recognition: SpeechRecognitionLike | null = null;
  private wanted = false;

  constructor(private readonly handlers: SpeechHandlers) {}

  start(lang: string): void {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      this.handlers.onError('unsupported');
      return;
    }

    this.wanted = true;
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = lang;

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text: string = result[0].transcript;
        if (result.isFinal) {
          this.handlers.onFinal(text.trim());
        } else {
          interim += text;
        }
      }
      this.handlers.onInterim(interim.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === 'no-speech') return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') this.wanted = false;
      this.handlers.onError(event.error);
    };

    // The browser ends recognition after a pause; restart it while the user still wants it on.
    recognition.onend = () => {
      if (this.wanted) {
        try {
          recognition.start();
        } catch {
          // already restarting
        }
      } else {
        this.handlers.onInterim('');
        this.handlers.onListeningChange(false);
      }
    };

    this.recognition = recognition;
    recognition.start();
    this.handlers.onListeningChange(true);
  }

  stop(): void {
    this.wanted = false;
    this.recognition?.stop();
  }
}

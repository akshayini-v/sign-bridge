import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Check, Copy, Mic, MicOff, Pencil, Trash2, Undo2, Volume2, VolumeX } from 'lucide-react';
import { SpeechInput, speechInputSupported } from '../services/speechInput';
import GlassCard from './ui/GlassCard';
import StatusBadge, { BadgeVariant } from './ui/StatusBadge';
import ControlButton from './ui/ControlButton';
import Waveform from './ui/Waveform';
import { useAppStore } from '../store/appStore';
import { speak, speechSupported, stopSpeaking } from '../services/speech';
import type { TranslationStatus } from '../types';

const TRANSLATION_BADGE: Record<TranslationStatus, { text: string; variant: BadgeVariant }> = {
  idle: { text: 'Ready', variant: 'info' },
  translating: { text: 'Translating', variant: 'success' },
  paused: { text: 'Paused', variant: 'warning' },
};

const LiveTranslation: React.FC = () => {
  const text = useAppStore((s) => s.currentTranslation);
  const history = useAppStore((s) => s.messageHistory);
  const translationStatus = useAppStore((s) => s.translationStatus);
  const ttsStatus = useAppStore((s) => s.ttsStatus);
  const settings = useAppStore((s) => s.settings);
  const undoLastWord = useAppStore((s) => s.undoLastWord);
  const clearTranslation = useAppStore((s) => s.clearTranslation);
  const setCurrentTranslation = useAppStore((s) => s.setCurrentTranslation);
  const setTTSStatus = useAppStore((s) => s.setTTSStatus);

  const listening = useAppStore((s) => s.listening);
  const interimSpeech = useAppStore((s) => s.interimSpeech);
  const speechRef = useRef<SpeechInput | null>(null);

  if (speechRef.current === null) {
    speechRef.current = new SpeechInput({
      onFinal: (phrase) => {
        if (phrase) useAppStore.getState().appendSpeech(phrase);
      },
      onInterim: (interim) => useAppStore.getState().setInterimSpeech(interim),
      onListeningChange: (on) => useAppStore.getState().setListening(on),
      onError: (reason) => {
        if (reason === 'unsupported') toast.error('Speech input works in Chrome or Edge.');
        else if (reason === 'not-allowed' || reason === 'service-not-allowed') toast.error('Microphone permission was blocked. Allow it for this site.');
        else toast.error(`Speech input stopped: ${reason}`);
      },
    });
  }

  useEffect(() => () => speechRef.current?.stop(), []);

  const toggleListening = () => {
    if (!speechInputSupported()) {
      toast.error('Speech input works in Chrome or Edge.');
      return;
    }
    if (listening) {
      speechRef.current?.stop();
    } else {
      speechRef.current?.start(settings.language);
      toast('Listening. Speak, and your words will appear in the sentence.');
    }
  };

  const [editing, setEditing] = useState(false);
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  const badge = TRANSLATION_BADGE[translationStatus];
  const speaking = ttsStatus === 'speaking';

  const copyText = async (value: string) => {
    if (!value.trim()) {
      toast('Nothing to copy yet.');
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Copied to clipboard');
    } catch {
      toast.error('Copy failed. Select the text and copy it manually.');
    }
  };

  const speakText = (value: string) => {
    if (speaking) {
      stopSpeaking();
      setTTSStatus('idle');
      return;
    }
    if (!value.trim()) {
      toast('Nothing to read yet.');
      return;
    }
    if (!speechSupported()) {
      toast.error('Text-to-speech is not supported in this browser.');
      return;
    }
    setTTSStatus('speaking');
    speak(value, {
      lang: settings.language,
      rate: settings.speechRate,
      onEnd: () => setTTSStatus('idle'),
      onError: () => {
        setTTSStatus('idle');
        toast.error('Could not read the message aloud.');
      },
    });
  };

  const handleClear = () => {
    if (!text.trim()) {
      toast('The message is already empty.');
      return;
    }
    clearTranslation();
    setEditing(false);
    toast.success('Message cleared and saved to history');
  };

  const handleUndo = () => {
    if (!text.trim()) {
      toast('Nothing to undo.');
      return;
    }
    undoLastWord();
  };

  return (
    <GlassCard className="flex flex-col gap-6 p-5 md:p-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold tracking-tight text-white">Live Translation</h2>
        <StatusBadge label="Translation" status={badge.text} variant={badge.variant} />
      </header>

      <section aria-labelledby="current-translation-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 id="current-translation-heading" className="text-base font-medium text-slate-300">
            Current Translation
          </h3>
          <Waveform active={speaking} />
        </div>

        <div
          aria-live="polite"
          aria-atomic="true"
          className="min-h-[9rem] rounded-lg border border-line bg-navy-950 p-5 md:p-6"
        >
          {editing ? (
            <textarea
              aria-label="Edit the translated sentence"
              value={text}
              onChange={(e) => setCurrentTranslation(e.target.value)}
              rows={4}
              className="w-full resize-none bg-transparent text-3xl font-semibold leading-snug text-white outline-none placeholder:text-slate-500 md:text-4xl"
              placeholder="Type or edit your message..."
            />
          ) : words.length > 0 ? (
            <p className="text-3xl font-semibold leading-snug text-white md:text-4xl">
              {words.map((word, index) => (
                <span
                  key={`${index}-${word}`}
                  className="animate-word-appear mr-[0.3em] inline-block"
                >
                  {word}
                </span>
              ))}
            </p>
          ) : (
            <p className="text-xl leading-relaxed text-slate-400">
              Your words will appear here. Start the camera and sign naturally. Pauses close the sentence automatically.
            </p>
          )}
        </div>

        {(listening || interimSpeech) && (
          <p className="text-base text-slate-400" aria-live="polite">
            Hearing: <span className="italic text-slate-200">{interimSpeech || '...'}</span>
          </p>
        )}

        <div role="toolbar" aria-label="Message actions" className="flex flex-wrap gap-2">
          <ControlButton
            icon={listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            label={listening ? 'Stop listening' : 'Speak to translate'}
            variant={listening ? 'danger' : 'primary'}
            onClick={toggleListening}
          />
          <ControlButton
            icon={<Copy className="h-5 w-5" />}
            label="Copy"
            onClick={() => copyText(text)}
          />
          <ControlButton
            icon={speaking ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            label={speaking ? 'Stop speaking' : 'Speak'}
            variant={speaking ? 'danger' : 'primary'}
            onClick={() => speakText(text)}
          />
          <ControlButton
            icon={<Undo2 className="h-5 w-5" />}
            label="Undo"
            onClick={handleUndo}
            disabled={!text.trim()}
          />
          <ControlButton
            icon={editing ? <Check className="h-5 w-5" /> : <Pencil className="h-5 w-5" />}
            label={editing ? 'Done editing' : 'Edit'}
            onClick={() => setEditing((v) => !v)}
          />
          <ControlButton
            icon={<Trash2 className="h-5 w-5" />}
            label="Clear"
            variant="danger"
            onClick={handleClear}
          />
        </div>
      </section>

      <section aria-labelledby="history-heading" className="flex flex-col gap-3">
        <h3 id="history-heading" className="text-base font-medium text-slate-300">
          Message history
        </h3>
        {history.length === 0 ? (
          <p className="text-base text-slate-400">Cleared messages will be kept here for this session.</p>
        ) : (
          <ul className="scrollbar-dark flex max-h-56 flex-col gap-2 overflow-y-auto pr-1">
            {history.map((message, index) => (
              <li
                key={`${index}-${message}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-line bg-navy-800 px-4 py-3"
              >
                <span className="text-lg text-slate-100">{message}</span>
                <span className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(message)}
                    aria-label={`Copy message: ${message}`}
                    className="grid h-9 w-9 place-items-center rounded-lg border border-white/15 hover:bg-white/10 focus-visible:outline-2"
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => speakText(message)}
                    aria-label={`Read message aloud: ${message}`}
                    className="grid h-9 w-9 place-items-center rounded-lg border border-white/15 hover:bg-white/10 focus-visible:outline-2"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </GlassCard>
  );
};

export default LiveTranslation;

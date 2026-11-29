import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster } from 'react-hot-toast';
import Header from './components/Header';
import LiveTranslation from './components/LiveTranslation';
import CameraPanel from './components/CameraPanel';
import TeachPanel from './components/TeachPanel';
import BottomBar from './components/BottomBar';
import SettingsPanel from './components/SettingsPanel';
import { useSignPipeline } from './hooks/useSignPipeline';
import { useAppStore } from './store/appStore';
import type { FontSize } from './types';
import './styles/signbridge.css';

/** Root `font-size` drives every rem-based size, so the Settings text-size choice scales the whole UI. */
const FONT_PX: Record<FontSize, string> = { sm: '14px', md: '16px', lg: '18px', xl: '21px' };

const App: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pipeline = useSignPipeline(videoRef);
  const fontSize = useAppStore((s) => s.settings.fontSize);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    document.documentElement.style.fontSize = FONT_PX[fontSize];
  }, [fontSize]);

  // "Start Translating" opens the camera; translation starts as soon as the hand model is ready.
  const handStatus = useAppStore((s) => s.handStatus);
  const autoStartRef = useRef(false);

  useEffect(() => {
    if (autoStartRef.current && handStatus === 'ready') {
      autoStartRef.current = false;
      pipeline.startTranslation();
    }
  }, [handStatus, pipeline]);

  const handleStartTranslating = useCallback(async () => {
    autoStartRef.current = true;
    const started = await pipeline.startCamera();
    if (!started) autoStartRef.current = false;
  }, [pipeline]);

  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const toastStyle = useMemo(
    () => ({
      background: '#12161c',
      color: '#ffffff',
      border: '1px solid #262d38',
      fontSize: '1rem',
    }),
    [],
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-navy-950 font-sans text-white">
      <a
        href="#live-translation"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-electric-blue focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to live translation
      </a>

      <div className="flex min-h-screen flex-col">
        <Header onOpenSettings={() => setSettingsOpen(true)} />

        <main className="flex flex-1 flex-col gap-6 px-4 py-6 md:px-8 md:py-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div id="live-translation" className="min-w-0">
              <LiveTranslation />
            </div>
            <div className="flex min-w-0 flex-col gap-6">
              <CameraPanel
                videoRef={videoRef}
                canvasRef={canvasRef}
                pipeline={pipeline}
                onStartTranslating={handleStartTranslating}
              />
              <TeachPanel pipeline={pipeline} />
            </div>
          </div>

          <BottomBar />
        </main>
      </div>

      <SettingsPanel open={settingsOpen} onClose={closeSettings} />

      <Toaster position="bottom-center" toastOptions={{ style: toastStyle }} />
    </div>
  );
};

export default App;

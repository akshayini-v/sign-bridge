# SignBridge: Real-Time Sign Language Translator

> Communication without barriers.

SignBridge turns sign language captured by a webcam into readable, speakable text in real time. The React dashboard shows the camera feed with detection overlays on the right and the growing sentence on the left. A FastAPI backend runs the detection model and streams results over a WebSocket.

```
┌────────────── Header: logo · tagline · AI status · camera status · settings ──────────────┐
│ DEMO MODE — AI MODEL NOT CONNECTED   (shown only when running the mock detector)           │
├──────────────────────────────────────────┬──────────────────────────────────────────────────┤
│ LIVE TRANSLATION                         │ LIVE SIGN DETECTION                              │
│  Current translation (large, animated)   │  Camera feed + scan line + bounding box          │
│  Copy · Speak · Undo · Edit · Clear      │  Start/Stop Camera · Start/Pause Translation     │
│  Message history                         │  Detected sign · Status · Confidence meter       │
│                                          │  Detected sign cards                             │
├──────────────────────────────────────────┴──────────────────────────────────────────────────┤
│ Recent recognized signs                                  │ Session statistics              │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
```

## How it works

```
Browser                                         FastAPI backend (ws://…/ws/detect)
───────                                         ──────────────────────────────────
CameraManager  ──getUserMedia──▶ <video>
captureFrame() ──JPEG blob (≈8 fps, 1 in flight)──────▶ DetectionEngine
                                                          ├─ YOLODetector  (trained weights, DEMO_MODE=false)
                                                          └─ MockDetector  (DEMO MODE, clearly labelled)
               ◀──── {"type":"detection", gesture, confidence, recognized, bbox, demo_mode}
GestureDebouncer  → one word per sign, no repeats while held
SentenceBuilder   → capitalisation, commas, full stops
Pause detection   → full stop after 2.5 s of silence
Zustand store     → UI panels (aria-live for screen readers)
SpeechEngine      → Web Speech API (text-to-speech)
```

### Module map

| Layer | Module | Responsibility |
|---|---|---|
| Frontend | `services/camera.ts` `CameraManager` | Webcam access, permission errors, JPEG frame capture |
| Frontend | `services/websocket.ts` `SignSocket` | WebSocket client with reconnect and backoff |
| Frontend | `services/speech.ts` `SpeechEngine` | Text-to-speech |
| Frontend | `utils/sentenceBuilder.ts` | `appendSign`, `removeLastWord`, `closeSentence`, `GestureDebouncer` |
| Frontend | `hooks/useSignPipeline.ts` | Wires camera, socket, frame loop, debouncing and the store |
| Frontend | `store/appStore.ts` | Session state: sentence, history, detections, stats, settings |
| Backend | `services/detection_engine.py` `DetectionEngine` | Picks YOLO or mock at startup, falls back safely |
| Backend | `services/yolo_detector.py` `YOLODetector` | Loads `.pt` weights and runs inference |
| Backend | `services/mock_detector.py` `MockDetector` | Demo predictions, flagged `demo_mode: true` |
| Backend | `api/websocket.py` | Frame protocol, PAUSE / RESUME / STATUS commands |
| Backend | `main.py` | FastAPI app, `/health`, CORS |

## Quick start

You need Python 3.10+ and Node.js 18+.

### 1. Backend

```bash
cd signbridge/backend
python -m venv .venv
.venv\Scripts\activate          # Windows
# source .venv/bin/activate     # macOS / Linux
pip install -r requirements.txt
copy .env.example .env          # cp on macOS / Linux
uvicorn app.main:app --reload --port 8000
```

Check it is running: http://localhost:8000/health should return `"demo_mode": true` until a trained model is connected.

### 2. Frontend

```bash
cd signbridge/frontend
npm install
copy .env.example .env          # cp on macOS / Linux
npm start                       # http://localhost:3000
```

Open the app, press **Start Translating**, and allow camera access. The camera works in Chrome, Edge and Firefox. Browsers only allow camera access on `localhost` or HTTPS.

### 3. Tests

```bash
cd signbridge/frontend
npx react-scripts test --watchAll=false     # sentence builder and gesture debouncing
npx tsc --noEmit                            # strict type-check
```

## Demo mode vs. a real model

| | Demo mode (default) | Real model |
|---|---|---|
| Setting | `DEMO_MODE=true` | `DEMO_MODE=false` and `MODEL_PATH=models/sign_model.pt` |
| Predictions | Simulated from a fixed vocabulary, marked `demo_mode: true` | Output of the trained YOLO model |
| UI | Orange **DEMO MODE — AI MODEL NOT CONNECTED** banner, `DEMO` tag on every card | Banner and tags hidden |
| Extra install | None | `pip install -r requirements-model.txt` |

The demo vocabulary is `HELLO MY NAME WATER HELP THANK YOU PLEASE YES NO GOOD MORNING I LOVE STOP`. The mock does not look at the frame; it only exists so the interface can be tested end to end.

**Important:** a generic YOLO model cannot translate sign language on its own. YOLO finds objects such as hands, and it needs a model trained on sign data. To connect one:

1. Train a YOLO model (for example YOLOv8n) on a labelled sign dataset. Each class is one sign, named as you want it displayed (for example `HELLO`, `WATER`).
2. Export the weights to `backend/models/sign_model.pt`.
3. Set `DEMO_MODE=false` in `backend/.env` and restart the server.

The class names are read from the model metadata, so the frontend needs no changes. Each sign label is shown as the word, and the sentence builder handles the rest.

### Limits to be aware of

- **Fingerspelling** (such as spelling out `AKSHAY` letter by letter) is not in the demo vocabulary. A real model would need fingerspelling classes.
- **Skeleton / hand landmarks** are not drawn. The detector returns boxes and labels only. Landmarks need a pose model such as MediaPipe Hands, which is not part of this build.
- Results are sent per frame. Sign recognition quality depends entirely on the trained model and the lighting.

## Configuration

Backend (`backend/.env`):

| Variable | Default | Meaning |
|---|---|---|
| `DEMO_MODE` | `true` | Use the mock detector |
| `MODEL_PATH` | `models/sign_model.pt` | YOLO weights when `DEMO_MODE=false` |
| `CONFIDENCE_THRESHOLD` | `0.7` | Server-side minimum confidence |
| `FRAME_SKIP` | `2` | Process every Nth frame |
| `CORS_ORIGINS` | `http://localhost:3000` | Allowed origins for HTTP |

Frontend (`frontend/.env`):

| Variable | Default | Meaning |
|---|---|---|
| `REACT_APP_WS_URL` | `ws://localhost:8000/ws/detect` | Backend WebSocket URL |

The **Settings** panel adjusts detection sensitivity (client-side threshold), text size, speech language and speed, and detection boxes. The server's `CONFIDENCE_THRESHOLD` still applies on top of the client threshold.

## WebSocket protocol

| Client → server | Server → client |
|---|---|
| Binary JPEG frame | `{"type":"detection","gesture":"HELLO","confidence":0.94,"timestamp":"…","recognized":true,"bbox":[x1,y1,x2,y2],"demo_mode":true}` |
| `PAUSE` | `{"type":"paused"}` |
| `RESUME` | `{"type":"resumed"}` |
| `STATUS` | `{"type":"status","demo_mode":true,"loaded":…,"detector_type":"mock"\|"yolo",…}` |
| | `{"type":"skipped"}` for frames dropped by `FRAME_SKIP` (every frame still gets a reply) |
| | `{"type":"ping","timestamp":…}` keepalive every 5 s |
| | `{"type":"error","message":…}` |

## Accessibility

- Large text (adjustable in Settings), high contrast on a dark background, and visible focus rings.
- Every control is a labelled native button. The sentence and detection status use `aria-live`.
- Status is never shown by colour alone. Each badge and card has text and an icon.
- Motion is limited to the scan line, waveform and pulses. These are switched off when the OS requests reduced motion.
- Keyboard: Tab through all controls, Escape closes Settings.

## Project structure

```
signbridge/
├── README.md
├── .gitignore
├── backend/
│   ├── requirements.txt          # FastAPI server dependencies
│   ├── requirements-model.txt    # optional: ultralytics for real inference
│   ├── .env.example
│   └── app/
│       ├── main.py               # FastAPI app, /health, /ws/detect
│       ├── core/config.py        # settings from env / .env
│       ├── api/websocket.py      # frame protocol and commands
│       ├── models/schemas.py     # DetectionResult, HealthResponse, …
│       └── services/
│           ├── detection_engine.py
│           ├── yolo_detector.py
│           └── mock_detector.py
└── frontend/
    ├── package.json
    ├── tailwind.config.js
    ├── .env.example
    ├── public/index.html
    └── src/
        ├── App.tsx               # layout and dashboard shell
        ├── components/           # Header, LiveTranslation, CameraPanel, BottomBar, SettingsPanel
        │   └── ui/               # GlassCard, StatusBadge, ControlButton, ConfidenceMeter, Waveform
        ├── hooks/                # useSignPipeline, useNow
        ├── services/             # camera, websocket, speech
        ├── store/appStore.ts     # Zustand store
        ├── types/index.ts
        ├── utils/                # sentenceBuilder (+ tests), helpers
        └── styles/signbridge.css
```

## Demo script (for the hackathon)

1. Start the backend and frontend. The header shows **Demo mode** and the orange banner is visible.
2. Press **Start Translating** and allow the camera.
3. Watch the detected-sign cards and the confidence meter update, and words build up in the sentence.
4. Pause for a moment: the sentence closes with a full stop.
5. Press **Speak** to read it aloud, then **Undo** to remove the last word.
6. Open **Settings** to change text size or detection sensitivity.
7. Stop the server, and the header shows **Server offline** with a clear message.

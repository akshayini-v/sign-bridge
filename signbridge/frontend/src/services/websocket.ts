import type { ServerMessage } from '../types';

/** WebSocket client for /ws/detect with automatic reconnect (exponential backoff). */

export interface SocketHandlers {
  onOpen: () => void;
  /** willRetry is true when the socket will try to reconnect. */
  onClose: (willRetry: boolean) => void;
  onMessage: (message: ServerMessage) => void;
}

export type ControlCommand = 'PAUSE' | 'RESUME' | 'STATUS' | 'SIMULATE';

const MAX_RETRIES = 4;
const BASE_BACKOFF_MS = 1000;

export class SignSocket {
  private ws: WebSocket | null = null;
  private retries = 0;
  private retryTimer: number | null = null;
  private intentionalClose = false;

  constructor(
    private readonly url: string,
    private readonly handlers: SocketHandlers,
  ) {}

  get isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  connect(): void {
    this.intentionalClose = false;
    this.open();
  }

  disconnect(): void {
    this.intentionalClose = true;
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  /** Send one JPEG frame. Returns false when the socket is not open. */
  sendFrame(blob: Blob): boolean {
    if (!this.isConnected || !this.ws) return false;
    this.ws.send(blob);
    return true;
  }

  sendControl(command: ControlCommand): void {
    if (this.isConnected) this.ws?.send(command);
  }

  private open(): void {
    const ws = new WebSocket(this.url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onopen = () => {
      this.retries = 0;
      this.handlers.onOpen();
    };

    ws.onmessage = (event: MessageEvent<string>) => {
      try {
        this.handlers.onMessage(JSON.parse(event.data) as ServerMessage);
      } catch {
        console.warn('[SignBridge] Ignored a malformed message from the server.');
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return; // replaced or intentionally closed
      this.ws = null;
      const willRetry = !this.intentionalClose && this.retries < MAX_RETRIES;
      this.handlers.onClose(willRetry);
      if (willRetry) {
        const delay = BASE_BACKOFF_MS * 2 ** this.retries;
        this.retries += 1;
        this.retryTimer = window.setTimeout(() => this.open(), delay);
      }
    };
  }
}

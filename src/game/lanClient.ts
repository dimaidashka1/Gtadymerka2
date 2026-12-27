import { RemotePlayerState } from './types';

export interface LanStatus {
  connected: boolean;
  connecting: boolean;
  room: string;
  serverUrl: string;
  error: string | null;
  players: RemotePlayerState[];
}

export function getDefaultLanUrl(): string {
  if (typeof window === 'undefined') return 'ws://localhost:3000/ws';
  const loc = window.location;
  if (loc.hostname === 'appassets.androidplatform.net' || loc.protocol === 'file:') {
    // When running inside Redmi Android APK, point to cloud relay or user's PC LAN IP
    return 'wss://ais-pre-mb2zqxfjh4kqruywziu3b5-679908956517.europe-west2.run.app/ws';
  }
  const proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${loc.host}/ws`;
}

export class LanBetaClient {
  private ws: WebSocket | null = null;
  private selfId = `u_${Math.random().toString(36).slice(2, 9)}`;
  private room = 'dymerka';
  private serverUrl = getDefaultLanUrl();
  private connected = false;
  private connecting = false;
  private error: string | null = null;
  private remotePlayers: RemotePlayerState[] = [];
  private lastSendAt = 0;
  private onChange?: (status: LanStatus) => void;

  constructor(onChange?: (status: LanStatus) => void) {
    this.onChange = onChange;
  }

  public getStatus(): LanStatus {
    return {
      connected: this.connected,
      connecting: this.connecting,
      room: this.room,
      serverUrl: this.serverUrl,
      error: this.error,
      players: this.remotePlayers,
    };
  }

  public getRemotePlayers(): RemotePlayerState[] {
    return this.remotePlayers;
  }

  private emit(): void {
    this.onChange?.(this.getStatus());
  }

  public connect(
    customUrl: string,
    roomCode: string,
    playerName: string,
    heroIndex: number,
  ): void {
    this.disconnect(true);
    let url = (customUrl || getDefaultLanUrl()).trim();
    if (!url.startsWith('ws://') && !url.startsWith('wss://')) {
      url = `ws://${url}`;
    }
    if (!url.endsWith('/ws')) {
      url = url.replace(/\/$/, '') + '/ws';
    }
    this.serverUrl = url;
    this.room = (roomCode || 'dymerka').trim().toLowerCase() || 'dymerka';
    this.connecting = true;
    this.error = null;
    this.emit();

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      const timeout = window.setTimeout(() => {
        if (!this.connected && this.ws === ws) {
          this.error = 'Таймаут підключення (Бета LAN сервер недоступний)';
          this.connecting = false;
          try {
            ws.close();
          } catch {
            // ignore
          }
          this.emit();
        }
      }, 6000);

      ws.onopen = () => {
        window.clearTimeout(timeout);
        this.connected = true;
        this.connecting = false;
        this.error = null;
        ws.send(
          JSON.stringify({
            type: 'join',
            id: this.selfId,
            room: this.room,
            name: playerName,
            heroIndex,
            x: 0,
            y: 0.04,
            z: 30,
            yaw: Math.PI,
          }),
        );
        this.emit();
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            players?: RemotePlayerState[];
          };
          if (msg.type === 'room:state' && Array.isArray(msg.players)) {
            this.remotePlayers = msg.players.filter((p) => p.id !== this.selfId);
            this.emit();
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        window.clearTimeout(timeout);
        this.connected = false;
        this.connecting = false;
        this.error = 'Помилка LAN WebSocket (Бета режим)';
        this.emit();
      };

      ws.onclose = () => {
        window.clearTimeout(timeout);
        const wasConnected = this.connected;
        this.connected = false;
        this.connecting = false;
        this.remotePlayers = [];
        if (wasConnected && !this.error) {
          this.error = 'З’єднання перервано';
        }
        this.emit();
      };
    } catch {
      this.connecting = false;
      this.connected = false;
      this.error = 'Неправильна адреса сервера';
      this.emit();
    }
  }

  public sendMove(
    name: string,
    heroIndex: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    speed: number,
    inVehicle: boolean,
  ): void {
    if (!this.ws || !this.connected || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (now - this.lastSendAt < 85) return;
    this.lastSendAt = now;
    try {
      this.ws.send(
        JSON.stringify({
          type: 'move',
          id: this.selfId,
          room: this.room,
          name,
          heroIndex,
          x: Number(x.toFixed(2)),
          y: Number(y.toFixed(2)),
          z: Number(z.toFixed(2)),
          yaw: Number(yaw.toFixed(2)),
          speed: Number(speed.toFixed(2)),
          inVehicle,
        }),
      );
    } catch {
      // ignore
    }
  }

  public disconnect(silent = false): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
    this.connecting = false;
    this.remotePlayers = [];
    if (!silent) {
      this.error = null;
      this.emit();
    }
  }
}

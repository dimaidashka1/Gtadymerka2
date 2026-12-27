import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';

interface RoomPlayer {
  id: string;
  name: string;
  heroIndex: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  inVehicle: boolean;
  room: string;
  ws: WebSocket;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;

async function startServer() {
  const app = express();
  const server = http.createServer(app);

  // Real WebSocket LAN / Online Beta Multiplayer Server
  const wss = new WebSocketServer({ server, path: '/ws' });
  const clients = new Map<string, RoomPlayer>();

  const broadcastRoom = (room: string) => {
    const members: Array<Omit<RoomPlayer, 'ws' | 'room'>> = [];
    for (const p of clients.values()) {
      if (p.room === room) {
        members.push({
          id: p.id,
          name: p.name,
          heroIndex: p.heroIndex,
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          speed: p.speed,
          inVehicle: p.inVehicle,
        });
      }
    }
    const payload = JSON.stringify({ type: 'room:state', players: members });
    for (const p of clients.values()) {
      if (p.room === room && p.ws.readyState === WebSocket.OPEN) {
        p.ws.send(payload);
      }
    }
  };

  wss.on('connection', (ws) => {
    let clientId = `p_${Math.random().toString(36).slice(2, 9)}`;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          id?: string;
          room?: string;
          name?: string;
          heroIndex?: number;
          x?: number;
          y?: number;
          z?: number;
          yaw?: number;
          speed?: number;
          inVehicle?: boolean;
        };

        if (msg.type === 'join') {
          if (msg.id) clientId = String(msg.id).slice(0, 24);
          const room = (msg.room || 'dymerka').slice(0, 24);
          clients.set(clientId, {
            id: clientId,
            name: (msg.name || 'Гравець').slice(0, 20),
            heroIndex: Number(msg.heroIndex) || 0,
            x: Number(msg.x) || 0,
            y: Number(msg.y) || 0.04,
            z: Number(msg.z) || 30,
            yaw: Number(msg.yaw) || Math.PI,
            speed: 0,
            inVehicle: false,
            room,
            ws,
          });
          ws.send(JSON.stringify({ type: 'joined', id: clientId, room }));
          broadcastRoom(room);
        } else if (msg.type === 'move') {
          const p = clients.get(clientId);
          if (!p) return;
          p.name = (msg.name || p.name).slice(0, 20);
          p.heroIndex = Number(msg.heroIndex ?? p.heroIndex);
          p.x = Number(msg.x ?? p.x);
          p.y = Number(msg.y ?? p.y);
          p.z = Number(msg.z ?? p.z);
          p.yaw = Number(msg.yaw ?? p.yaw);
          p.speed = Number(msg.speed ?? 0);
          p.inVehicle = Boolean(msg.inVehicle);
          broadcastRoom(p.room);
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      const existing = clients.get(clientId);
      if (existing) {
        const room = existing.room;
        clients.delete(clientId);
        broadcastRoom(room);
      }
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, playersOnline: clients.size });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Dymerka 3D server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});

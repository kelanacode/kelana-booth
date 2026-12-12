import * as crypto from 'crypto';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import { REMOTE_PAGE } from './remotePage';

export interface RemoteAction {
  id: string;
  label: string;
  kind?: 'primary' | 'secondary' | 'danger' | 'list';
  disabled?: boolean;
}

export interface RemoteState {
  screen: string;
  actions: RemoteAction[];
}

export interface RemoteInfo {
  running: boolean;
  port: number;
  token: string;
  /** One URL per LAN address of this PC, ready to open on the phone. */
  urls: string[];
}

interface Options {
  /** File that keeps the access token, so the QR stays valid across restarts. */
  tokenFile: string;
  /** Runs an action in the booth renderer. */
  onCommand: (id: string) => void;
  /** Asks the booth renderer to report its buttons again. */
  onResync?: () => void;
  port?: number;
}

const DEFAULT_PORT = 8787;
const MAX_BODY = 1024;

/**
 * Phone remote for the booth flow, served on the local network (no internet).
 *
 * - `GET  /?t=<token>`        the remote page (buttons follow the booth screen)
 * - `GET  /events?t=<token>`  Server-Sent Events: the current screen + buttons
 * - `POST /cmd?t=<token>`     `{ "id": "<action id>" }` runs one button
 *
 * The renderer owns which buttons exist (it reports them through `setState`),
 * so a phone can only press what the booth is currently showing. Plain HTTP and
 * SSE keep it dependency-free and working on iOS Safari. Every route needs the
 * token, which is only shown on the booth's own setup screen.
 */
export class RemoteControlServer {
  private server: http.Server | null = null;
  private clients = new Set<http.ServerResponse>();
  private state: RemoteState = { screen: '', actions: [] };
  private token = '';
  private listenPort = 0;
  private heartbeat: NodeJS.Timeout | null = null;

  constructor(private readonly options: Options) {}

  start(): Promise<void> {
    if (this.server) return Promise.resolve();
    this.token = this.loadToken();
    const server = http.createServer((req, res) => this.handle(req, res));
    this.server = server;
    const first = this.options.port ?? DEFAULT_PORT;

    return new Promise((resolve) => {
      let port = first;
      const tryListen = () => {
        server.once('error', (error: NodeJS.ErrnoException) => {
          if (error.code === 'EADDRINUSE' && port < first + 10) {
            port += 1;
            tryListen();
            return;
          }
          console.error('[remote] could not start:', error.message);
          this.server = null;
          resolve();
        });
        server.listen(port, '0.0.0.0', () => {
          this.listenPort = port;
          this.heartbeat = setInterval(() => this.broadcastRaw('event: ping\ndata: 1\n\n'), 8000);
          resolve();
        });
      };
      tryListen();
    });
  }

  stop(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    for (const client of this.clients) client.end();
    this.clients.clear();
    this.server?.close();
    this.server = null;
    this.listenPort = 0;
  }

  setState(state: RemoteState): void {
    this.state = state;
    this.broadcastRaw(this.eventFor(state));
  }

  info(): RemoteInfo {
    if (!this.server) return { running: false, port: 0, token: '', urls: [] };
    return {
      running: true,
      port: this.listenPort,
      token: this.token,
      urls: lanAddresses().map((address) => `http://${address}:${this.listenPort}/?t=${this.token}`),
    };
  }

  private loadToken(): string {
    try {
      const saved = fs.readFileSync(this.options.tokenFile, 'utf8').trim();
      if (/^[a-f0-9]{24}$/.test(saved)) return saved;
    } catch {
      // first run: make one below
    }
    const token = crypto.randomBytes(12).toString('hex');
    try {
      fs.writeFileSync(this.options.tokenFile, token, { mode: 0o600 });
    } catch (error) {
      console.error('[remote] could not save the token:', error);
    }
    return token;
  }

  private authorized(url: URL): boolean {
    const given = url.searchParams.get('t') ?? '';
    const a = Buffer.from(given);
    const b = Buffer.from(this.token);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  private eventFor(state: RemoteState): string {
    return `data: ${JSON.stringify(state)}\n\n`;
  }

  private broadcastRaw(chunk: string): void {
    for (const client of this.clients) client.write(chunk);
  }

  private handle(req: http.IncomingMessage, res: http.ServerResponse): void {
    const url = new URL(req.url ?? '/', 'http://booth.local');
    const deny = (code: number, text: string) => {
      res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(text);
    };

    if (!this.authorized(url)) {
      deny(401, 'Tautan remote tidak valid. Scan ulang QR di layar Booth Setup.');
      return;
    }

    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(REMOTE_PAGE);
      return;
    }

    if (req.method === 'GET' && url.pathname === '/state') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(this.state));
      return;
    }

    // The phone saw no buttons (or reconnected): have the booth report again.
    if (req.method === 'POST' && url.pathname === '/resync') {
      this.options.onResync?.();
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(this.state));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write('retry: 1500\n\n');
      res.write(this.eventFor(this.state));
      this.clients.add(res);
      req.on('close', () => this.clients.delete(res));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/cmd') {
      let body = '';
      req.on('data', (chunk: Buffer) => {
        body += chunk.toString('utf8');
        if (body.length > MAX_BODY) req.destroy();
      });
      req.on('end', () => {
        let id = '';
        try {
          const parsed = JSON.parse(body) as { id?: unknown };
          if (typeof parsed.id === 'string') id = parsed.id;
        } catch {
          deny(400, 'bad request');
          return;
        }
        // Only what the booth is showing right now can be pressed.
        const action = this.state.actions.find((item) => item.id === id);
        if (!action || action.disabled) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false }));
          return;
        }
        this.options.onCommand(id);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }

    deny(404, 'not found');
  }
}

/** IPv4 addresses of this PC on the local network (no loopback). */
const lanAddresses = (): string[] => {
  const found: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const entry of list ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) found.push(entry.address);
    }
  }
  return found;
};

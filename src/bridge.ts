/**
 * BridgeClient — maintains a persistent WebSocket to the Knotie Relay Server.
 *
 * When a prompt arrives from the relay, it calls the provided onPrompt callback.
 * Outbound messages (chunks, done, errors) are sent back via sendToRelay().
 *
 * Reconnects automatically with exponential backoff.
 */

import WebSocket from "ws";
import type { RelayPrompt } from "./types.js";

export type BridgeCallbacks = {
  onPrompt: (msg: RelayPrompt) => void;
  onSessionEnd: (sessionId: string) => void;
  onRegistered: (tenantId: string, tenantName: string) => void;
};

export class BridgeClient {
  private url: string;
  private token: string;
  private reconnectBase: number;
  private reconnectMax: number;
  private callbacks: BridgeCallbacks;

  private ws: WebSocket | null = null;
  private reconnectDelay: number;
  private stopped = false;
  private reconnTimer: ReturnType<typeof setTimeout> | null = null;

  public connected = false;
  public tenantId: string | null = null;
  public tenantName: string | null = null;

  constructor(opts: {
    url: string;
    token: string;
    reconnectBaseMs?: number;
    reconnectMaxMs?: number;
    callbacks: BridgeCallbacks;
  }) {
    this.url = opts.url;
    this.token = opts.token;
    this.reconnectBase = opts.reconnectBaseMs ?? 1000;
    this.reconnectMax = opts.reconnectMaxMs ?? 60000;
    this.reconnectDelay = this.reconnectBase;
    this.callbacks = opts.callbacks;
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnTimer) clearTimeout(this.reconnTimer);
    if (this.ws) this.ws.close(1000, "Stopped");
    this.connected = false;
  }

  sendToRelay(msg: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  // ── Internal ────────────────────────────────────────────────────────

  private connect(): void {
    const wsUrl = `${this.url}?token=${encodeURIComponent(this.token)}`;
    console.log(`[KnotieTalk] Connecting to relay: ${this.url}`);

    this.ws = new WebSocket(wsUrl, {
      handshakeTimeout: 10000,
      headers: { "User-Agent": "knotietalk/1.0" },
    });

    this.ws.on("open", () => {
      console.log("[KnotieTalk] Connected to relay server");
      this.reconnectDelay = this.reconnectBase;
      this.connected = true;
    });

    this.ws.on("message", (raw) => this.onMessage(raw));

    this.ws.on("close", (code, reason) => {
      console.log(`[KnotieTalk] Relay closed: code=${code} reason=${reason}`);
      this.ws = null;
      this.connected = false;
      if (!this.stopped) this.scheduleReconnect();
    });

    this.ws.on("error", (err) => {
      console.error(`[KnotieTalk] Relay error: ${err.message}`);
    });
  }

  private scheduleReconnect(): void {
    console.log(`[KnotieTalk] Reconnecting in ${this.reconnectDelay}ms...`);
    this.reconnTimer = setTimeout(() => {
      this.connect();
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.reconnectMax);
    }, this.reconnectDelay);
  }

  private onMessage(raw: WebSocket.RawData): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    switch (msg.type) {
      case "registered":
        this.tenantId = msg.tenantId as string;
        this.tenantName = msg.tenantName as string;
        console.log(`[KnotieTalk] Registered for tenant: ${this.tenantId} (${this.tenantName})`);
        this.callbacks.onRegistered(this.tenantId, this.tenantName);
        break;

      case "prompt":
        this.callbacks.onPrompt(msg as unknown as RelayPrompt);
        break;

      case "session_end":
        this.callbacks.onSessionEnd(msg.sessionId as string);
        break;

      case "error":
        console.error(`[KnotieTalk] Relay error: [${msg.code}] ${msg.message}`);
        break;
    }
  }
}

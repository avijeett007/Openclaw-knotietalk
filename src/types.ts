/** Config shape under channels.knotietalk in openclaw.json */
export type KnotietalkConfig = {
  enabled?: boolean;
  /** Relay server WebSocket URL (e.g. wss://relay.yourdomain.com/bot) */
  relayUrl?: string;
  /** Bot token from the relay admin API */
  relayToken?: string;
  /** Allowed sender IDs (relay sessionIds or '*' for all) */
  allowFrom?: string[];
  /** Display name for this account */
  name?: string;
  /** Prompt timeout in ms (default 300000) */
  promptTimeoutMs?: number;
  /** Reconnect base delay in ms (default 1000) */
  reconnectBaseMs?: number;
  /** Reconnect max delay in ms (default 60000) */
  reconnectMaxMs?: number;
};

export type ResolvedKnotietalkAccount = {
  accountId: string;
  name: string;
  enabled: boolean;
  relayUrl: string;
  relayToken: string;
  allowFrom: string[];
  promptTimeoutMs: number;
  reconnectBaseMs: number;
  reconnectMaxMs: number;
};

/** Message sent from the relay server to this bot */
export type RelayPrompt = {
  type: "prompt";
  sessionId: string;
  tenantId: string;
  content: string;
  role?: string;
  metadata?: Record<string, unknown>;
};

/** Message sent from this bot back to the relay */
export type RelayOutbound =
  | { type: "typing"; sessionId: string; tenantId: string }
  | { type: "chunk"; sessionId: string; tenantId: string; content: string }
  | { type: "done"; sessionId: string; tenantId: string; content: string }
  | { type: "error"; sessionId: string; tenantId: string; code: string; message: string };

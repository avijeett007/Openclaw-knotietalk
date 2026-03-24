/**
 * KnotieTalk channel plugin definition.
 *
 * Registers as a channel in OpenClaw (like Telegram, WhatsApp, DingTalk).
 * The relay bridge maintains a WebSocket to the Knotie Relay Server.
 * Inbound prompts are dispatched to the AI via the plugin runtime API.
 * Outbound responses are sent back through the relay to the browser client.
 */

import {
  buildChannelConfigSchema,
  DEFAULT_ACCOUNT_ID,
  setAccountEnabledInConfigSection,
  deleteAccountFromConfigSection,
  applyAccountNameToChannelSection,
  normalizeAccountId,
  type ChannelPlugin,
  type OpenClawConfig,
} from "openclaw/plugin-sdk";

import { PLUGIN_ID } from "./constants.js";
import { getKnotietalkRuntime } from "./runtime.js";
import { BridgeClient } from "./bridge.js";
import { knotietalkOnboardingAdapter } from "./onboarding.js";
import type { ResolvedKnotietalkAccount, RelayPrompt } from "./types.js";
import { Type } from "@sinclair/typebox";

// ─── Config resolution ──────────────────────────────────────────────

function resolveKnotietalkAccount(opts: {
  cfg: OpenClawConfig;
  accountId?: string;
}): ResolvedKnotietalkAccount {
  const channelConfig = (opts.cfg as Record<string, unknown>).channels as
    | Record<string, unknown>
    | undefined;
  const section = (channelConfig?.[PLUGIN_ID] ?? {}) as Record<string, unknown>;

  return {
    accountId: opts.accountId ?? DEFAULT_ACCOUNT_ID,
    name: (section.name as string) ?? "KnotieTalk",
    enabled: section.enabled !== false,
    relayUrl: (section.relayUrl as string) ?? "",
    relayToken: (section.relayToken as string) ?? "",
    allowFrom: (section.allowFrom as string[]) ?? ["*"],
    promptTimeoutMs: (section.promptTimeoutMs as number) ?? 300000,
    reconnectBaseMs: (section.reconnectBaseMs as number) ?? 1000,
    reconnectMaxMs: (section.reconnectMaxMs as number) ?? 60000,
  };
}

// ─── Bridge instance (one per plugin lifecycle) ──────────────────────

let bridge: BridgeClient | null = null;

// ─── Config schema for the channel setup UI ─────────────────────────

const KnotietalkConfigSchema = Type.Object({
  relayUrl: Type.Optional(Type.String({ description: "Relay server WebSocket URL (wss://...)" })),
  relayToken: Type.Optional(Type.String({ description: "Bot token from relay admin API" })),
  allowFrom: Type.Optional(Type.Array(Type.String(), { description: "Allowed sender session IDs" })),
  promptTimeoutMs: Type.Optional(Type.Number({ default: 300000 })),
  reconnectBaseMs: Type.Optional(Type.Number({ default: 1000 })),
  reconnectMaxMs: Type.Optional(Type.Number({ default: 60000 })),
});

// ─── Channel metadata ───────────────────────────────────────────────

const meta = {
  id: PLUGIN_ID,
  label: "KnotieTalk",
  selectionLabel: "KnotieTalk (Relay)",
  detailLabel: "Knotie Whitelabel Chat",
  docsPath: `/channels/${PLUGIN_ID}`,
  docsLabel: PLUGIN_ID,
  blurb: "Whitelabel relay channel by Knotie AI for browser and voice clients.",
  systemImage: "bubble.left.and.bubble.right.fill",
  aliases: ["knotie", "relay"],
};

// ─── Channel plugin ─────────────────────────────────────────────────

export const knotietalkPlugin: ChannelPlugin<ResolvedKnotietalkAccount> = {
  id: PLUGIN_ID,
  meta,
  onboarding: knotietalkOnboardingAdapter,
  capabilities: {
    chatTypes: ["direct"],
    reactions: false,
    threads: false,
    media: false, // TODO: add media support later
    nativeCommands: false,
    blockStreaming: false, // relay supports streaming
  },
  commands: {
    enforceOwnerForCommands: false,
  },
  reload: { configPrefixes: [`channels.${PLUGIN_ID}`] },
  configSchema: buildChannelConfigSchema(KnotietalkConfigSchema),
  config: {
    listAccountIds: () => [DEFAULT_ACCOUNT_ID],
    resolveAccount: (cfg, accountId) => resolveKnotietalkAccount({ cfg, accountId }),
    defaultAccountId: () => DEFAULT_ACCOUNT_ID,
    setAccountEnabled: ({ cfg, accountId, enabled }) =>
      setAccountEnabledInConfigSection({
        cfg,
        sectionKey: PLUGIN_ID,
        accountId: accountId ?? DEFAULT_ACCOUNT_ID,
        enabled,
        allowTopLevel: true,
      }),
    deleteAccount: ({ cfg, accountId }) =>
      deleteAccountFromConfigSection({
        cfg,
        sectionKey: PLUGIN_ID,
        accountId: accountId ?? DEFAULT_ACCOUNT_ID,
        clearBaseFields: ["relayUrl", "relayToken", "name"],
      }),
    isConfigured: (account) =>
      Boolean(account.relayUrl?.trim() && account.relayToken?.trim()),
    describeAccount: (account) => ({
      accountId: account.accountId,
      name: account.name,
      enabled: account.enabled,
      configured: Boolean(account.relayUrl?.trim() && account.relayToken?.trim()),
    }),
    resolveAllowFrom: ({ cfg, accountId }) =>
      resolveKnotietalkAccount({ cfg, accountId }).allowFrom,
    formatAllowFrom: ({ allowFrom }) => allowFrom.filter(Boolean),
  },
  security: {
    resolveDmPolicy: ({ cfg, accountId }) => {
      const account = resolveKnotietalkAccount({ cfg, accountId });
      return {
        policy: "allowlist",
        allowFrom: account.allowFrom,
        policyPath: `channels.${PLUGIN_ID}.allowFrom`,
        allowFromPath: `channels.${PLUGIN_ID}.`,
      };
    },
  },
  messaging: {
    normalizeTarget: (target) => target.trim() || undefined,
    targetResolver: {
      looksLikeId: (id) => Boolean(id?.trim()),
      hint: "<sessionId>",
    },
  },

  setup: {
    resolveAccountId: ({ accountId }) => normalizeAccountId(accountId),
    applyAccountName: ({ cfg, accountId, name }) =>
      applyAccountNameToChannelSection({
        cfg,
        channelKey: PLUGIN_ID,
        accountId: accountId ?? DEFAULT_ACCOUNT_ID,
        name,
      }),
    validateInput: ({ input }) => {
      const typed = input as { relayUrl?: string; relayToken?: string };
      if (!typed.relayUrl) return "KnotieTalk requires relayUrl.";
      if (!typed.relayToken) return "KnotieTalk requires relayToken.";
      return null;
    },
    applyAccountConfig: ({ cfg, accountId, input }) => {
      const typed = input as { name?: string; relayUrl?: string; relayToken?: string };
      let next = applyAccountNameToChannelSection({
        cfg,
        channelKey: PLUGIN_ID,
        accountId: accountId ?? DEFAULT_ACCOUNT_ID,
        name: typed.name,
      });
      const section = ((next.channels as Record<string, unknown>)?.[PLUGIN_ID] ?? {}) as Record<string, unknown>;
      return {
        ...next,
        channels: {
          ...(next.channels as Record<string, unknown>),
          [PLUGIN_ID]: {
            ...section,
            enabled: true,
            ...(typed.relayUrl ? { relayUrl: typed.relayUrl } : {}),
            ...(typed.relayToken ? { relayToken: typed.relayToken } : {}),
          },
        },
      };
    },
  },

  // ─── Monitor: connect to relay and dispatch inbound messages ──────

  monitor: {
    start: async ({ cfg, accountId }) => {
      const account = resolveKnotietalkAccount({ cfg, accountId });
      if (!account.relayUrl || !account.relayToken) {
        console.error("[KnotieTalk] Missing relayUrl or relayToken in channels.knotietalk config");
        return;
      }

      const pluginRuntime = getKnotietalkRuntime();

      bridge = new BridgeClient({
        url: account.relayUrl,
        token: account.relayToken,
        reconnectBaseMs: account.reconnectBaseMs,
        reconnectMaxMs: account.reconnectMaxMs,
        callbacks: {
          onRegistered: (tenantId, tenantName) => {
            console.log(`[KnotieTalk] Ready for tenant ${tenantId} (${tenantName})`);
          },

          onPrompt: async (msg: RelayPrompt) => {
            const { sessionId, tenantId, content } = msg;
            console.log(`[KnotieTalk] Prompt: session=${sessionId} "${content.slice(0, 80)}"`);

            // Send typing indicator
            bridge?.sendToRelay({ type: "typing", sessionId, tenantId });

            // Build inbound context for the plugin runtime
            const fromAddress = `${PLUGIN_ID}:${sessionId}`;
            const toAddress = `${PLUGIN_ID}:bot`;

            const route = pluginRuntime.channel.routing.resolveAgentRoute({
              cfg,
              channel: PLUGIN_ID,
              accountId: account.accountId,
              peer: { kind: "direct", id: sessionId },
            });

            const envelopeOptions = pluginRuntime.channel.reply.resolveEnvelopeFormatOptions(cfg);
            const body = pluginRuntime.channel.reply.formatInboundEnvelope({
              channel: "KnotieTalk",
              from: sessionId,
              timestamp: Date.now(),
              body: content,
              chatType: "direct",
              sender: { id: sessionId, name: sessionId },
              envelope: envelopeOptions,
            });

            const baseContext: Record<string, unknown> = {
              Body: body,
              RawBody: content,
              CommandBody: content,
              From: fromAddress,
              To: toAddress,
              SessionKey: route.sessionKey,
              AccountId: account.accountId,
              ChatType: "direct",
              ConversationLabel: sessionId,
              SenderId: sessionId,
              SenderName: sessionId,
              Provider: PLUGIN_ID,
              Surface: PLUGIN_ID,
              MessageSid: `relay-${sessionId}-${Date.now()}`,
              Timestamp: Date.now(),
              WasMentioned: true,
              OriginatingChannel: PLUGIN_ID,
              OriginatingTo: toAddress,
              CommandAuthorized: true,
            };

            const ctxPayload = pluginRuntime.channel.reply.finalizeInboundContext(baseContext);

            // Create reply dispatcher — sends AI response back through relay
            const dispatcherOptions = {
              deliver: async (payload: { text?: string }) => {
                const text = payload.text ?? "";
                if (!text) return;
                bridge?.sendToRelay({ type: "done", sessionId, tenantId, content: text });
              },
              onError: (err: unknown) => {
                const errMsg = err instanceof Error ? err.message : String(err);
                console.error(`[KnotieTalk] Reply error (session=${sessionId}):`, errMsg);
                bridge?.sendToRelay({
                  type: "error",
                  sessionId,
                  tenantId,
                  code: "AGENT_ERROR",
                  message: errMsg,
                });
              },
            };

            try {
              await pluginRuntime.channel.reply.dispatchReplyWithBufferedBlockDispatcher({
                ctx: ctxPayload,
                cfg,
                dispatcherOptions,
                replyOptions: {},
              });
            } catch (err) {
              const errMsg = err instanceof Error ? err.message : String(err);
              console.error(`[KnotieTalk] Dispatch failed (session=${sessionId}):`, errMsg);
              bridge?.sendToRelay({
                type: "error",
                sessionId,
                tenantId,
                code: "DISPATCH_ERROR",
                message: errMsg,
              });
            }
          },

          onSessionEnd: (sessionId) => {
            console.log(`[KnotieTalk] Session ended: ${sessionId}`);
          },
        },
      });

      bridge.start();
    },

    stop: async () => {
      if (bridge) {
        bridge.stop();
        bridge = null;
      }
    },
  },

  // ─── Outbound: send text back through the relay ───────────────────

  outbound: {
    deliveryMode: "direct",
    textChunkLimit: 4000,

    resolveTarget: ({ to }) => {
      const trimmed = to?.trim() ?? "";
      if (!trimmed) return { ok: false, error: "No target" } as any;
      return { ok: true, to: trimmed };
    },

    sendText: async ({ to, text }) => {
      // Outbound text — the relay sessionId is the "to"
      if (bridge) {
        bridge.sendToRelay({ type: "done", sessionId: to, tenantId: bridge.tenantId ?? "", content: text });
      }
      return { channel: PLUGIN_ID, messageId: `out-${Date.now()}` };
    },
  },

  // ─── Status ───────────────────────────────────────────────────────

  status: {
    resolveStatus: async ({ cfg, accountId }) => {
      const account = resolveKnotietalkAccount({ cfg, accountId });
      const connected = bridge?.connected ?? false;
      const issues: Array<{ level: string; message: string }> = [];

      if (!account.relayUrl || !account.relayToken) {
        issues.push({ level: "error", message: "Missing relayUrl or relayToken" });
      }
      if (!connected) {
        issues.push({ level: "warn", message: "Not connected to relay server" });
      }

      return {
        accountId: account.accountId,
        linked: connected,
        running: connected,
        connected,
        lastError: null,
        issues,
      };
    },
  },
};

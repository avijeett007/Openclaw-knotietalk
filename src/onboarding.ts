import type { ChannelOnboardingAdapter } from "openclaw/plugin-sdk";
import { DEFAULT_ACCOUNT_ID } from "openclaw/plugin-sdk";
import { PLUGIN_ID } from "./constants.js";
import type { KnotietalkConfig } from "./types.js";

const channel = PLUGIN_ID;

/**
 * Display KnotieTalk setup help
 */
async function noteSetupHelp(prompter: {
  note: (message: string, title?: string) => Promise<void>;
}): Promise<void> {
  await prompter.note(
    [
      "KnotieTalk connects your OpenClaw agent to a Knotie Relay Server,",
      "enabling whitelabel browser and voice clients to chat with the agent.",
      "",
      "You need:",
      "  1) A running Knotie Relay Server (see relay-server/)",
      "  2) A tenant created via the relay admin API",
      "  3) The Bot Token from the tenant creation response",
      "",
      "Create a tenant:",
      '  curl -X POST https://relay.yourdomain.com/admin/tenants \\',
      '    -H "Content-Type: application/json" \\',
      '    -H "X-Admin-Key: your-admin-key" \\',
      '    -d \'{"name": "My Client", "id": "my-client"}\'',
      "",
      "Learn more: https://knotie.ai",
    ].join("\n"),
    "KnotieTalk setup"
  );
}

/**
 * Prompt for relay credentials
 */
async function promptRelayCredentials(prompter: {
  text: (opts: {
    message: string;
    validate?: (value: string) => string | undefined;
  }) => Promise<string | symbol>;
}): Promise<{ relayUrl: string; relayToken: string }> {
  const relayUrl = String(
    await prompter.text({
      message: "Enter Relay Server WebSocket URL (e.g. wss://relay.yourdomain.com/bot)",
      validate: (value) => {
        const trimmed = value?.trim();
        if (!trimmed) return "Required";
        if (!trimmed.startsWith("ws://") && !trimmed.startsWith("wss://"))
          return "Must start with ws:// or wss://";
        return undefined;
      },
    })
  ).trim();

  const relayToken = String(
    await prompter.text({
      message: "Enter Bot Token (from relay admin API, starts with sk-relay-bot-)",
      validate: (value) => (value?.trim() ? undefined : "Required"),
    })
  ).trim();

  return { relayUrl, relayToken };
}

/**
 * Apply relay credentials to the config
 */
function applyCredentials(
  cfg: Record<string, unknown>,
  credentials: { relayUrl: string; relayToken: string }
): Record<string, unknown> {
  const section =
    ((cfg.channels as Record<string, unknown>)?.[PLUGIN_ID] ?? {}) as KnotietalkConfig;

  return {
    ...cfg,
    channels: {
      ...(cfg.channels as Record<string, unknown>),
      [PLUGIN_ID]: {
        ...section,
        enabled: true,
        relayUrl: credentials.relayUrl,
        relayToken: credentials.relayToken,
        allowFrom: section.allowFrom ?? ["*"],
      },
    },
  };
}

/**
 * KnotieTalk Onboarding Adapter
 *
 * Runs during `openclaw setup` to interactively configure the relay connection.
 * This is how DingTalk, Telegram, and other channels set up their credentials.
 */
export const knotietalkOnboardingAdapter: ChannelOnboardingAdapter = {
  channel,

  getStatus: async ({ cfg }) => {
    const section =
      ((cfg as Record<string, unknown>).channels as Record<string, unknown>)?.[
        PLUGIN_ID
      ] as KnotietalkConfig | undefined;
    const configured = Boolean(
      section?.relayUrl?.trim() && section?.relayToken?.trim()
    );

    return {
      channel,
      configured,
      statusLines: [
        `KnotieTalk: ${configured ? "configured" : "needs relay URL and bot token"}`,
      ],
      selectionHint: configured
        ? "configured"
        : "needs relay URL + bot token",
      quickstartScore: configured ? 1 : 5,
    };
  },

  configure: async ({ cfg, prompter }) => {
    let next = cfg;

    // Check if already configured
    const section =
      ((next as Record<string, unknown>).channels as Record<string, unknown>)?.[
        PLUGIN_ID
      ] as KnotietalkConfig | undefined;
    const alreadyConfigured = Boolean(
      section?.relayUrl?.trim() && section?.relayToken?.trim()
    );

    if (!alreadyConfigured) {
      await noteSetupHelp(prompter);
      const credentials = await promptRelayCredentials(prompter);
      next = applyCredentials(next, credentials) as typeof next;
    } else {
      const keep = await prompter.confirm({
        message: `KnotieTalk already configured (${section?.relayUrl}). Keep?`,
        initialValue: true,
      });
      if (!keep) {
        const credentials = await promptRelayCredentials(prompter);
        next = applyCredentials(next, credentials) as typeof next;
      }
    }

    return { cfg: next, accountId: DEFAULT_ACCOUNT_ID };
  },

  disable: (cfg) => {
    const section =
      ((cfg as Record<string, unknown>).channels as Record<string, unknown>)?.[
        PLUGIN_ID
      ] as KnotietalkConfig | undefined;
    return {
      ...cfg,
      channels: {
        ...(cfg.channels as Record<string, unknown>),
        [PLUGIN_ID]: { ...section, enabled: false },
      },
    };
  },
};

/**
 * KnotieTalk — Whitelabel relay channel plugin for OpenClaw
 *
 * By Knotie AI (https://knotie.ai)
 *
 * Registers as a native OpenClaw channel (like Telegram, WhatsApp, DingTalk).
 * Connects to a Knotie Relay Server and bridges browser/voice clients to the
 * local AI agent via the OpenClaw plugin runtime API.
 *
 * Install:
 *   openclaw plugins install knotietalk
 *
 * Configure in channels.knotietalk:
 *   relayUrl: "wss://relay.yourdomain.com/bot"
 *   relayToken: "sk-relay-bot-..."
 */

import type { OpenClawPluginApi } from "openclaw/plugin-sdk";
import { knotietalkPlugin } from "./src/channel.js";
import { setKnotietalkRuntime } from "./src/runtime.js";
import { PLUGIN_ID } from "./src/constants.js";

const plugin = {
  id: PLUGIN_ID,
  name: "KnotieTalk",
  description: "Whitelabel relay channel by Knotie AI — connect browser and voice clients to your OpenClaw agent",

  register(api: OpenClawPluginApi) {
    setKnotietalkRuntime(api.runtime);
    api.registerChannel({ plugin: knotietalkPlugin });
  },
};

export default plugin;

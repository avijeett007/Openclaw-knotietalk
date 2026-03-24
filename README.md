# KnotieTalk — Whitelabel Relay Channel for OpenClaw

**A native OpenClaw channel plugin by [Knotie AI](https://knotie.ai) that lets agencies serve AI agents to business clients via whitelabel browser and voice interfaces.**

## About Knotie

**Knotie enables agencies to sell AI agents — voice, chat, and now OpenClaw — to business users as a whitelabel service.** Each client gets their own isolated tenant, branding, and agent — all managed through a single relay server you control.

---

## Architecture

```
Your Client's Browser (test-chat.html or custom UI)
         |
         |  wss://relay.yourdomain.com/chat
         v
+-----------------------------------+
|   Knotie Relay Server (VPS)       |
|   Multi-tenant WebSocket router   |
+-----------------------------------+
         |
         |  wss://relay.yourdomain.com/bot
         v
+-----------------------------------+
|   KnotieTalk Channel Plugin       |  <-- runs inside OpenClaw as a channel
|   (like Telegram or WhatsApp)     |
+-----------------------------------+
         |
         |  Plugin Runtime API (no WS needed)
         v
+-----------------------------------+
|   OpenClaw AI Agent               |
+-----------------------------------+
```

Unlike the earlier relay plugin approach that tried to connect to the gateway via WebSocket, this plugin registers as a **native channel** (like Telegram, WhatsApp, DingTalk). It uses `api.registerChannel()` and the plugin runtime API for message dispatch — no gateway WebSocket handshake needed.

---

## Quick Start

### 1. Install the plugin

```bash
openclaw plugins install ./openclaw-knotietalk
```

### 2. Configure in `~/.openclaw/openclaw.json`

Add under the `channels` section:

```json
{
  "channels": {
    "knotietalk": {
      "enabled": true,
      "relayUrl": "wss://relay.yourdomain.com/bot",
      "relayToken": "sk-relay-bot-YOUR_BOT_TOKEN",
      "allowFrom": ["*"]
    }
  }
}
```

### 3. Restart the gateway

```bash
openclaw gateway restart
```

You should see:
```
[KnotieTalk] Connecting to relay: wss://relay.yourdomain.com/bot
[KnotieTalk] Connected to relay server
[KnotieTalk] Registered for tenant: my-client (My Client)
```

### 4. Test with the chat UI

Open `test-chat.html` in a browser, enter your relay URL, tenant ID, and chat API key, then click Connect.

---

## Configuration Reference

All config goes under `channels.knotietalk` in your OpenClaw settings:

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| **`relayUrl`** | string | **(required)** | Relay server WebSocket URL (`wss://...`) |
| **`relayToken`** | string | **(required)** | Bot token from the relay admin API |
| `allowFrom` | string[] | `["*"]` | Allowed sender session IDs (`*` = all) |
| `promptTimeoutMs` | number | `300000` | Max ms to wait for AI response (5 min) |
| `reconnectBaseMs` | number | `1000` | Initial reconnect delay |
| `reconnectMaxMs` | number | `60000` | Maximum reconnect delay (1 min) |
| `name` | string | `KnotieTalk` | Display name for this channel account |

---

## Setting Up the Relay Server

See [`relay-server/`](../relay-server/) for the multi-tenant relay server, or [`config-examples/SETUP.md`](../config-examples/SETUP.md) for the full deployment guide.

### Quick setup

```bash
cd relay-server
npm install
cp .env.example .env   # set PORT and ADMIN_KEY
node server.js
```

### Create a tenant

```bash
curl -X POST https://relay.yourdomain.com/admin/tenants \
  -H "Content-Type: application/json" \
  -H "X-Admin-Key: your-admin-key" \
  -d '{"name": "My Client", "id": "my-client"}'

# Returns: { botToken: "sk-relay-bot-...", chatApiKey: "sk-relay-chat-..." }
```

- Use `botToken` in the plugin config (`relayToken`)
- Use `chatApiKey` in the browser chat UI

---

## Test Chat UI

A standalone HTML chat client is included at `test-chat.html`. Open it in a browser:

1. Enter the relay server URL: `ws://localhost:8080/chat` (or `wss://...` for production)
2. Enter the Tenant ID from the relay admin API
3. Enter the Chat API Key
4. Click **Connect**
5. Type a message and press Enter

The chat UI connects directly to the relay server's `/chat` WebSocket endpoint. The relay routes messages to the KnotieTalk plugin (connected on `/bot`), which dispatches them to the AI agent.

### For production

Replace `test-chat.html` with your own branded chat widget. The WebSocket protocol is simple:

**Connect:** `wss://relay.yourdomain.com/chat?tenantId=<id>&key=<chatApiKey>`

**Send message:** `{"type": "prompt", "content": "Hello"}`

**Receive events:**
- `{"type": "connected", "sessionId": "..."}` — connection established
- `{"type": "typing"}` — agent is thinking
- `{"type": "chunk", "content": "partial..."}` — streaming response chunk
- `{"type": "done", "content": "full response"}` — final response
- `{"type": "error", "code": "...", "message": "..."}` — error

---

## How It Works (vs. the old relay plugin approach)

| Aspect | Old (openclaw-relay-plugin) | New (knotietalk) |
|--------|---------------------------|-------------------|
| Plugin type | Service plugin | **Channel plugin** |
| Gateway comms | WebSocket to `ws://127.0.0.1:18789` | **Plugin Runtime API** (in-process) |
| Handshake | Ed25519 device auth (failed) | **None needed** (channel API) |
| Message dispatch | `chat.send` gateway method | `dispatchReplyWithBufferedBlockDispatcher()` |
| Response handling | Gateway `chat` events | Outbound `sendText` handler |

The channel plugin pattern is how Telegram, WhatsApp, and DingTalk plugins work. The plugin runtime handles all gateway communication internally.

---

## Future Roadmap

- [ ] **Media support** — images, audio, video via relay
- [ ] **Webhook API** — REST endpoint for n8n, Twilio, etc.
- [ ] **Twilio WhatsApp** — bridge Twilio WhatsApp messages through the relay
- [ ] **Session persistence** — resume conversations across reconnects
- [ ] **Streaming chunks** — stream partial responses to the browser (currently sends final block)
- [ ] **Multi-account** — multiple relay tenants per OpenClaw instance

---

## License

MIT - [Knotie AI](https://knotie.ai)

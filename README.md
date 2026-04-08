# KnotieTalk — Whitelabel AI Channel for OpenClaw

**A native OpenClaw channel plugin by [Knotie AI](https://knotie.ai) that lets agencies deliver AI agents to business clients through whitelabel browser and voice interfaces.**

---

## What is KnotieTalk?

KnotieTalk is an open-source channel plugin that connects [OpenClaw](https://github.com/nicepkg/openclaw) AI agents to end users via a multi-tenant relay server. It works just like the built-in Telegram, WhatsApp, and DingTalk channels — but gives you full control over the client experience.

Each of your business clients gets their own isolated tenant with custom branding, while you manage everything through a single relay server.

### Built by [Knotie AI](https://knotie.ai)

[Knotie](https://knotie.ai) is a whitelabel AI platform that enables agencies to sell AI agents — voice, chat, and OpenClaw-powered — to business users as a managed service. KnotieTalk is one building block of that ecosystem, open-sourced for the OpenClaw community.

---

## Architecture

```
Client Browser / Voice UI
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
|   KnotieTalk Channel Plugin       |  <-- runs inside OpenClaw as a native channel
+-----------------------------------+
         |
         |  Plugin Runtime API
         v
+-----------------------------------+
|   OpenClaw AI Agent               |
+-----------------------------------+
```

KnotieTalk registers as a **native channel** via `api.registerChannel()` and uses the plugin runtime API for message dispatch — the same pattern used by Telegram, WhatsApp, and DingTalk plugins.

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

## Relay Server

### Option A: Use Knotie (Managed)

If you're a [Knotie](https://knotie.ai) user, the relay server is **hosted and managed by Knotie** — no infrastructure to set up. You'll receive your `relayUrl` and `relayToken` from your Knotie dashboard and can start using KnotieTalk immediately.

### Option B: Self-Host

You can also run your own relay server. The relay server source code is available at [**knotie-relay-server**](https://github.com/avijeett007/knotie-relay-server) *(coming soon)*.

#### Quick setup

```bash
cd relay-server
npm install
cp .env.example .env   # set PORT and ADMIN_KEY
node server.js
```

#### Create a tenant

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

## WebSocket Protocol

For building your own branded chat widget, the WebSocket protocol is straightforward:

**Connect:** `wss://relay.yourdomain.com/chat?tenantId=<id>&key=<chatApiKey>`

**Send message:** `{"type": "prompt", "content": "Hello"}`

**Receive events:**
- `{"type": "connected", "sessionId": "..."}` — connection established
- `{"type": "typing"}` — agent is thinking
- `{"type": "chunk", "content": "partial..."}` — streaming response chunk
- `{"type": "done", "content": "full response"}` — final response
- `{"type": "error", "code": "...", "message": "..."}` — error

---

## Roadmap

- [ ] **Media support** — images, audio, video via relay
- [ ] **Webhook API** — REST endpoint for n8n, Twilio, etc.
- [ ] **Twilio WhatsApp** — bridge Twilio WhatsApp messages through the relay
- [ ] **Session persistence** — resume conversations across reconnects
- [ ] **Streaming chunks** — stream partial responses to the browser
- [ ] **Multi-account** — multiple relay tenants per OpenClaw instance

---

## Contributing

Contributions are welcome! Whether it's bug reports, feature requests, or pull requests — the OpenClaw community benefits from your input.

1. Fork the repo
2. Create a feature branch
3. Submit a pull request

---

## License

MIT — [Knotie AI](https://knotie.ai)

---

<p align="center">
  Built with ❤️ by <a href="https://knotie.ai">Knotie AI</a> for the OpenClaw community
</p>

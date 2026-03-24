#!/usr/bin/env node

/**
 * KnotieTalk — Non-interactive setup script
 *
 * Writes channel config to openclaw.json programmatically.
 * Use this for automated/headless onboarding from your SaaS platform.
 *
 * Usage:
 *   node setup.js --relay-url wss://relay.example.com/bot --relay-token sk-relay-bot-xxx
 *   node setup.js --relay-url wss://... --relay-token sk-... --settings /root/.openclaw/openclaw.json
 *
 * This is equivalent to running `openclaw setup` and selecting KnotieTalk,
 * but without interactive prompts — suitable for CI/CD and SaaS provisioning.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const PLUGIN_ID = 'knotietalk';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--relay-url' && argv[i + 1]) args.relayUrl = argv[++i];
    else if (argv[i] === '--relay-token' && argv[i + 1]) args.relayToken = argv[++i];
    else if (argv[i] === '--settings' && argv[i + 1]) args.settingsPath = argv[++i];
    else if (argv[i] === '--help' || argv[i] === '-h') {
      console.log(`
KnotieTalk — Non-interactive setup

Usage:
  node setup.js --relay-url <wss://...> --relay-token <sk-relay-bot-...>

Options:
  --relay-url <url>      Relay server WebSocket URL (required)
  --relay-token <token>  Bot token from relay admin API (required)
  --settings <path>      Path to openclaw.json (auto-detected if omitted)
  --help, -h             Show this help
`);
      process.exit(0);
    }
  }
  return args;
}

function resolveSettingsPath(custom) {
  if (custom) return custom;
  const openclawJson = join(homedir(), '.openclaw', 'openclaw.json');
  const settingsJson = join(homedir(), '.openclaw', 'settings.json');
  if (existsSync(openclawJson)) return openclawJson;
  if (existsSync(settingsJson)) return settingsJson;
  return openclawJson;
}

function readSettings(path) {
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, 'utf-8'));
  } catch (err) {
    console.error(`Error reading ${path}: ${err.message}`);
    process.exit(1);
  }
}

function mergeChannelConfig(settings, config) {
  if (!settings.channels) settings.channels = {};

  const existing = settings.channels[PLUGIN_ID] || {};

  settings.channels[PLUGIN_ID] = {
    ...existing,
    enabled: true,
    relayUrl: config.relayUrl || existing.relayUrl,
    relayToken: config.relayToken || existing.relayToken,
    allowFrom: existing.allowFrom || ['*'],
  };

  // Also add to plugins.allow if not present
  if (!settings.plugins) settings.plugins = {};
  if (!settings.plugins.allow) settings.plugins.allow = [];
  if (!settings.plugins.allow.includes(PLUGIN_ID)) {
    settings.plugins.allow.push(PLUGIN_ID);
  }

  return settings;
}

function main() {
  const args = parseArgs(process.argv);

  if (!args.relayUrl || !args.relayToken) {
    console.error('Error: --relay-url and --relay-token are required.');
    console.error('Run: node setup.js --help');
    process.exit(1);
  }

  const settingsPath = resolveSettingsPath(args.settingsPath);
  console.log(`Reading ${settingsPath}...`);

  const settings = readSettings(settingsPath);
  const updated = mergeChannelConfig(settings, args);

  writeFileSync(settingsPath, JSON.stringify(updated, null, 2) + '\n', 'utf-8');

  console.log(`Config written to ${settingsPath}`);
  console.log(`  channels.${PLUGIN_ID}.enabled: true`);
  console.log(`  channels.${PLUGIN_ID}.relayUrl: ${args.relayUrl}`);
  console.log(`  channels.${PLUGIN_ID}.relayToken: ${args.relayToken.slice(0, 15)}...`);
  console.log(`  plugins.allow: [..., "${PLUGIN_ID}"]`);
  console.log('\nRestart the gateway: openclaw gateway restart');
}

main();

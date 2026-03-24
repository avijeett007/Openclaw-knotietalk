import type { PluginRuntime } from "openclaw/plugin-sdk";

let runtime: PluginRuntime | null = null;

export function setKnotietalkRuntime(r: PluginRuntime): void {
  runtime = r;
}

export function getKnotietalkRuntime(): PluginRuntime {
  if (!runtime) {
    throw new Error("KnotieTalk runtime not initialized — plugin not registered");
  }
  return runtime;
}

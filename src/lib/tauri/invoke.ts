interface TauriInternals {
  invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T>;
}

function getTauriInternals(): TauriInternals | null {
  const candidate = (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;

  if (!candidate || typeof candidate !== "object") {
    return null;
  }

  const invoke = (candidate as { invoke?: unknown }).invoke;

  if (typeof invoke !== "function") {
    return null;
  }

  return {
    invoke: invoke as TauriInternals["invoke"],
  };
}

export async function invokeCommand<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const tauri = getTauriInternals();

  if (!tauri) {
    throw new Error("Tauri runtime is unavailable in browser preview");
  }

  return tauri.invoke<T>(command, args);
}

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

export function hasTauriRuntime(): boolean {
  return getTauriInternals() !== null;
}

export async function invokeCommand<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const tauri = getTauriInternals();

  if (!tauri) {
    throw new Error("Tauri runtime is unavailable in browser preview");
  }

  return tauri.invoke<T>(command, args);
}

export async function invokeCommandWithTimeout<T>(
  command: string,
  args: Record<string, unknown> | undefined,
  timeoutMs: number,
): Promise<T> {
  let timeoutId: number | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = window.setTimeout(() => {
      reject({
        code: "CommandTimeout",
        details: `${command} did not return within ${timeoutMs}ms`,
        message: "Session loading timed out. The background command may still be running.",
        recoverable: true,
      });
    }, timeoutMs);
  });

  try {
    return await Promise.race([invokeCommand<T>(command, args), timeout]);
  } finally {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  }
}

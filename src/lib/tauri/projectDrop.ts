type ProjectDropEvent =
  | { type: "enter"; paths: string[] }
  | { type: "over" }
  | { type: "drop"; paths: string[] }
  | { type: "leave" };

type UnlistenFn = () => void;

export async function listenProjectDrop(handler: (event: ProjectDropEvent) => void): Promise<UnlistenFn | null> {
  if (!hasTauriRuntime()) {
    return null;
  }

  const { getCurrentWebview } = await import("@tauri-apps/api/webview");
  return getCurrentWebview().onDragDropEvent((event) => {
    const payload = event.payload;

    if (payload.type === "enter") {
      handler({ type: "enter", paths: payload.paths });
      return;
    }

    if (payload.type === "drop") {
      handler({ type: "drop", paths: payload.paths });
      return;
    }

    handler({ type: payload.type });
  });
}

function hasTauriRuntime() {
  const candidate = (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  return Boolean(candidate && typeof candidate === "object");
}

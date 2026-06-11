import { open } from "@tauri-apps/plugin-dialog";

export async function openProjectDirectory(): Promise<string | null> {
  try {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Open Project",
    });

    return typeof selected === "string" ? selected : null;
  } catch {
    return null;
  }
}

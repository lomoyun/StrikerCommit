import type { ReviewFile } from "../../types/reviewSession";

export type TurnFileGroupId = "core" | "tests" | "config" | "docs" | "data" | "generated" | "debug" | "temp" | "other";

const turnFileGroupOrder: TurnFileGroupId[] = ["core", "tests", "config", "docs", "data", "generated", "debug", "temp", "other"];

export const turnFileGroupLabels: Record<TurnFileGroupId, string> = {
  core: "Core Changes",
  tests: "Tests",
  config: "Config",
  docs: "Docs",
  data: "Data",
  generated: "Generated",
  debug: "Debug",
  temp: "Temp / Untracked",
  other: "Other",
};

export function groupTurnFiles(files: ReviewFile[]) {
  return turnFileGroupOrder
    .map((id) => ({
      id,
      label: turnFileGroupLabels[id],
      files: files.filter((file) => turnFileGroupFor(file) === id),
    }))
    .filter((group) => group.files.length > 0);
}

export function turnFileGroupFor(file: ReviewFile): TurnFileGroupId {
  if (file.group === "temp" || file.status === "untracked") return "temp";
  if (file.group === "debug" || isDebugFile(file.path)) return "debug";
  if (file.role === "generated") return "generated";
  if (file.role === "test") return "tests";
  if (file.role === "config") return "config";
  if (file.role === "doc") return "docs";
  if (isDataFile(file.path)) return "data";
  if (file.role === "core_change") return "core";
  return "other";
}

export function fileExtensionLabel(path: string) {
  const name = path.split(/[\\/]/).pop() ?? path;
  const normalized = name.toLowerCase();
  if (normalized === "dockerfile") return "DOCKER";
  if (normalized === "makefile") return "MAKE";
  const parts = name.split(".");
  if (parts.length <= 1) return "FILE";
  return parts[parts.length - 1]?.toUpperCase() ?? "FILE";
}

function isDataFile(path: string) {
  return /\.(csv|db|jsonl|sqlite|sql|xml)$/i.test(path);
}

function isDebugFile(path: string) {
  const normalized = path.toLowerCase();
  return normalized.includes("debug") || normalized.endsWith(".log");
}

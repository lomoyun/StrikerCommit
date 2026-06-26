import type { FileChange, FileChangeStatus, GitCommitNode, GitVisualization, SessionTurn } from "../../types/contracts";
import type { RiskLevel, ReviewFile, ReviewSessionStatus } from "../../types/reviewSession";
import type { StatusTone } from "../../components/ui/StatusBadge";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { ActivityCard, V2Data } from "./v2Model";
import type { TurnFileGroupId } from "./turnFileGroupingModel";

export interface FileStats {
  additions: number;
  added: number;
  deleted: number;
  deletions: number;
  modified: number;
  renamed: number;
  total: number;
  untracked: number;
}

export function projectName(path: string) {
  const normalized = path.replace(/[\\/]+$/, "");
  return normalized.split(/[\\/]/).pop() || "Workspace";
}

export function shortCommit(value?: string) {
  return value ? value.slice(0, 7) : "unknown";
}

export function formatEpochTime(value?: string) {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Not captured";
}

export function formatEpochDateTime(value?: string) {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toLocaleString() : "Not captured";
}

export function formatDuration(startedAt?: string, endedAt?: string) {
  const started = Number(startedAt);
  const ended = Number(endedAt);
  if (!Number.isFinite(started) || started <= 0) return "Live session";
  if (!Number.isFinite(ended) || ended <= 0) return "Live session";
  const minutes = Math.max(Math.round((ended - started) / 60), 1);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}

export function fileStats(files: Array<Pick<FileChange, "additions" | "deletions" | "status">>): FileStats {
  return files.reduce<FileStats>((stats, file) => {
    stats.total += 1;
    stats.additions += file.additions;
    stats.deletions += file.deletions;
    if (file.status === "added") stats.added += 1;
    if (file.status === "deleted") stats.deleted += 1;
    if (file.status === "modified") stats.modified += 1;
    if (file.status === "renamed") stats.renamed += 1;
    if (file.status === "untracked") stats.untracked += 1;
    return stats;
  }, { additions: 0, added: 0, deleted: 0, deletions: 0, modified: 0, renamed: 0, total: 0, untracked: 0 });
}

export function filesForTurn(files: ReviewFile[], turns: SessionTurn[], selectedTurnId: string) {
  if (selectedTurnId === "all") return files;
  const turn = turns.find((item) => item.id === selectedTurnId);
  if (!turn) return files;
  const paths = new Set(turn.changedFiles.map((file) => file.path));
  return files.filter((file) => paths.has(file.path));
}

export function selectedTurn(data: V2Data, selectedTurnId: string) {
  return data.reviewSession.turns.find((turn) => turn.id === selectedTurnId) ?? null;
}

export function sourceTurnsForFile(turns: SessionTurn[], path: string) {
  return turns.filter((turn) => turn.changedFiles.some((file) => file.path === path));
}

export function latestCommits(git: GitVisualization | null, limit = 5): GitCommitNode[] {
  return git?.recentCommits.slice(0, limit) ?? [];
}

export function activityTone(status: ActivityCard["status"]): StatusTone {
  if (status === "Committed") return "success";
  if (status === "Cleanup Needed" || status === "Risk Medium") return "warning";
  if (status === "Reviewing") return "primary";
  return "neutral";
}

export function sessionTone(status: ReviewSessionStatus | string): StatusTone {
  if (status === "committed" || status === "completed") return "success";
  if (status === "cleanup_needed" || status === "paused" || status === "ready_to_commit") return "warning";
  if (status === "failed") return "danger";
  if (status === "reviewing" || status === "running") return "primary";
  return "neutral";
}

export function turnTone(status: SessionTurn["status"] | string): StatusTone {
  if (status === "failed") return "danger";
  if (status === "tested" || status === "completed") return "success";
  if (status === "edited") return "amber";
  if (status === "planned") return "warning";
  return "neutral";
}

export function riskTone(level?: RiskLevel | string): StatusTone {
  if (level === "high" || level === "critical") return "danger";
  if (level === "medium") return "warning";
  return "success";
}

export function fileStatusTone(status: FileChangeStatus): StatusTone {
  if (status === "added") return "success";
  if (status === "deleted") return "danger";
  if (status === "renamed") return "purple";
  if (status === "untracked") return "warning";
  return "primary";
}

export function fileStatusCode(status: FileChangeStatus) {
  return {
    added: "A",
    deleted: "D",
    modified: "M",
    renamed: "R",
    untracked: "?",
  }[status];
}

export function fileStatusLabel(status: FileChangeStatus) {
  return {
    added: "Added",
    deleted: "Deleted",
    modified: "Modified",
    renamed: "Renamed",
    untracked: "Untracked",
  }[status];
}

export function turnSuccessRate(turns: SessionTurn[]) {
  if (!turns.length) return 0;
  const passed = turns.filter((turn) => turn.status === "completed" || turn.status === "tested" || turn.status === "edited").length;
  return Math.round((passed / turns.length) * 100);
}

// Map an ActivityCard status (A-tier enum value, kept in English as data) to a
// localized display label. Activity status stays English as data so filter
// matching and persistence keep working; UI display goes through the dictionary.
export function activityStatusLabel(status: ActivityCard["status"], text: V2Copy) {
  const labels = text.models.v2.status;
  switch (status) {
    case "Reviewing":
      return labels.reviewing;
    case "Committed":
      return labels.committed;
    case "Cleanup Needed":
      return labels.cleanupNeeded;
    case "Risk Medium":
      return labels.riskMedium;
    case "Draft":
      return labels.draft;
    default:
      return status;
  }
}

export function riskLabelText(level: RiskLevel | string | undefined, text: V2Copy) {
  const labels = text.models.v2;
  if (level === "high") return labels.riskHigh;
  if (level === "medium") return labels.riskMedium;
  return labels.riskLow;
}

// Map a turn file group to a semantic tone for visual-color cues on the group
// header (dot / border). Mirrors the user-feedback 5.2 semantic mapping:
//   task/agent-produced (core) -> accent (primary, 青绿, Agent semantic)
//   tests                      -> success (green, verified semantic)
//   human-relation (config/docs)-> amber (人工关联)
//   debug/suggest-delete       -> danger (珊瑚红, risk/exclude semantic)
//   temp/generated/data/other  -> muted/neutral (无语义, quiet)
export function groupTone(id: TurnFileGroupId): StatusTone {
  if (id === "core") return "primary";
  if (id === "tests") return "success";
  if (id === "config" || id === "docs") return "amber";
  if (id === "debug") return "danger";
  if (id === "temp" || id === "generated" || id === "data") return "muted";
  return "neutral";
}

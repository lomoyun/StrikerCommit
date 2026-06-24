import type { GitSnapshotRecord } from "../../types/contracts";
import type { GitSnapshot } from "../../types/reviewSession";
import type { EvidenceLevel } from "./evidenceModel";

export type GitBindingStrength = "weak" | "captured" | "manual";

export interface GitBindingInfo {
  capturedAt: string;
  captureSource: string;
  confidenceLabel: string;
  description: string;
  evidenceLevel: EvidenceLevel;
  headCommit: string;
  branch: string;
  strength: GitBindingStrength;
}

export interface GitBranchBindingOverride {
  branch: string;
  headCommit?: string;
  updatedAt: string;
}

export interface GitBindingSessionLike {
  id?: string;
  agentSource?: string;
  agentSession?: {
    agentName?: string;
  };
  currentSnapshot: GitSnapshot | GitSnapshotRecord;
}

const manualBranchBindingPrefix = "adw.session.manualBranchBinding";

export function gitBindingForSession(session: GitBindingSessionLike, override?: GitBranchBindingOverride | null): GitBindingInfo {
  const snapshot = session.currentSnapshot;
  if (override?.branch) {
    return {
      branch: override.branch,
      capturedAt: override.updatedAt,
      captureSource: "Assigned branch relation",
      confidenceLabel: "Assigned",
      description: "A user manually associated this Session with a branch. This is not Git history, does not prove the original execution branch, and does not switch Git.",
      evidenceLevel: "assigned",
      headCommit: override.headCommit ?? snapshot.headCommit,
      strength: "manual",
    };
  }

  if (isCodexSession(session)) {
    return {
      ...snapshotBinding(snapshot),
      captureSource: "Scanned during Codex import",
      confidenceLabel: "Scanned",
      description: "Branch and HEAD were observed when this Codex session was imported. This does not prove the branch used during the original Codex run.",
      evidenceLevel: "scanned",
      strength: "weak",
    };
  }

  return {
    ...snapshotBinding(snapshot),
    captureSource: "Captured session snapshot",
    confidenceLabel: "Captured",
    description: "Branch and HEAD come from the workspace snapshot captured for this Session. It does not prove no branch switch happened before or after capture.",
    evidenceLevel: "captured",
    strength: "captured",
  };
}

function isCodexSession(session: GitBindingSessionLike) {
  return session.agentSource === "codex" || session.agentSession?.agentName?.toLowerCase() === "codex";
}

function snapshotBinding(snapshot: GitSnapshotRecord) {
  return {
    branch: snapshot.branch,
    capturedAt: snapshot.capturedAt,
    headCommit: snapshot.headCommit,
  };
}

export function manualBranchBindingKey(sessionId: string) {
  return `${manualBranchBindingPrefix}:${sessionId}`;
}

export function readManualBranchBinding(sessionId: string): GitBranchBindingOverride | null {
  try {
    const raw = window.localStorage.getItem(manualBranchBindingKey(sessionId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GitBranchBindingOverride>;
    if (!parsed.branch || !parsed.updatedAt) return null;
    return {
      branch: parsed.branch,
      headCommit: parsed.headCommit,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function writeManualBranchBinding(sessionId: string, override: GitBranchBindingOverride | null) {
  if (!override) {
    window.localStorage.removeItem(manualBranchBindingKey(sessionId));
    return;
  }
  window.localStorage.setItem(manualBranchBindingKey(sessionId), JSON.stringify(override));
}

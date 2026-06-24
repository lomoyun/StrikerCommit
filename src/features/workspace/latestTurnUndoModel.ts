import type { FileChangeStatus, SessionTurn } from "../../types/contracts";

export type UndoCommandKind = "restore" | "clean";
export type UndoEligibility = "eligible" | "notLatest" | "noTurn" | "noFiles";

export interface UndoImpactFile {
  commandKind: UndoCommandKind;
  path: string;
  reason: string;
  status: FileChangeStatus;
}

export interface LatestTurnUndoPlan {
  blockedReasons: string[];
  commands: string[];
  eligibility: UndoEligibility;
  files: UndoImpactFile[];
  latestTurnId?: string;
  recoveryCommand: string;
  selectedTurnId?: string;
  stashCommand?: string;
  turnLabel?: string;
  warnings: string[];
}

export interface LatestTurnUndoPlanInput {
  selectedTurnId: string;
  turns: SessionTurn[];
}

export function buildLatestTurnUndoPlan(input: LatestTurnUndoPlanInput): LatestTurnUndoPlan {
  const selectedTurn = input.turns.find((turn) => turn.id === input.selectedTurnId);
  const latestTurn = latestTurnFor(input.turns);
  const recoveryCommand = "git stash pop";
  if (!selectedTurn) {
    return blockedPlan("noTurn", ["Select a concrete Turn before generating undo commands."], recoveryCommand, latestTurn?.id, input.selectedTurnId);
  }
  if (!latestTurn || latestTurn.id !== selectedTurn.id) {
    return blockedPlan("notLatest", ["Only the latest Turn can generate workspace undo commands."], recoveryCommand, latestTurn?.id, selectedTurn.id, selectedTurn.index);
  }
  if (!selectedTurn.changedFiles.length) {
    return blockedPlan("noFiles", ["The latest Turn did not record changed files."], recoveryCommand, latestTurn.id, selectedTurn.id, selectedTurn.index);
  }

  const files = selectedTurn.changedFiles.map((file) => ({
    commandKind: undoCommandKind(file.status),
    path: file.path,
    reason: file.reason ?? "changed by latest Turn",
    status: file.status,
  }));
  const restorePaths = files.filter((file) => file.commandKind === "restore").map((file) => file.path);
  const cleanPaths = files.filter((file) => file.commandKind === "clean").map((file) => file.path);
  const stashCommand = `git stash push -m ${quoteShellArg(`before undo Turn ${selectedTurn.index.toString().padStart(2, "0")}`)}`;
  const commands = [
    stashCommand,
    restorePaths.length ? `git restore -- ${restorePaths.map(quoteShellArg).join(" ")}` : "",
    cleanPaths.length ? `git clean -f -- ${cleanPaths.map(quoteShellArg).join(" ")}` : "",
  ].filter(Boolean);

  return {
    blockedReasons: [],
    commands,
    eligibility: "eligible",
    files,
    latestTurnId: latestTurn.id,
    recoveryCommand,
    selectedTurnId: selectedTurn.id,
    stashCommand,
    turnLabel: `Turn ${selectedTurn.index.toString().padStart(2, "0")}`,
    warnings: [
      "Commands are suggestions only. Review them in your terminal before execution.",
      "Run git status after undo and use git stash pop to recover the pre-undo state if needed.",
    ],
  };
}

export function latestTurnFor(turns: SessionTurn[]) {
  return turns.slice().sort((first, second) => second.index - first.index)[0] ?? null;
}

export function undoPlanCommandText(plan: LatestTurnUndoPlan) {
  return plan.commands.join("\n");
}

function blockedPlan(
  eligibility: UndoEligibility,
  blockedReasons: string[],
  recoveryCommand: string,
  latestTurnId?: string,
  selectedTurnId?: string,
  selectedTurnIndex?: number,
): LatestTurnUndoPlan {
  return {
    blockedReasons,
    commands: [],
    eligibility,
    files: [],
    latestTurnId,
    recoveryCommand,
    selectedTurnId,
    turnLabel: selectedTurnIndex ? `Turn ${selectedTurnIndex.toString().padStart(2, "0")}` : undefined,
    warnings: [],
  };
}

function undoCommandKind(status: FileChangeStatus): UndoCommandKind {
  return status === "added" || status === "untracked" ? "clean" : "restore";
}

function quoteShellArg(value: string) {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, "\\\"")}"`;
}

import type { FileDiff, SessionTurn } from "../../types/contracts";
import type { ReviewFile } from "../../types/reviewSession";
import { v2CopyEn } from "../../lib/i18n/v2CopyEn";

export const skippedDiffSnapshotMessage = v2CopyEn.models.scopedDiff.skippedSnapshot;

export function diffForScope(selectedDiff: FileDiff | null, files: ReviewFile[], turn?: SessionTurn | null, selectedFilePath?: string | null) {
  const selectedPath = selectedFilePath ?? selectedDiff?.path ?? files[0]?.path;
  const snapshot = selectedPath ? snapshotDiffForPath(turn, selectedPath) : null;
  if (snapshot) return snapshot;
  if (!selectedDiff) return null;
  return files.some((file) => file.path === selectedDiff.path) ? selectedDiff : null;
}

export function displayLinesForDiff(diff: FileDiff | null | undefined, fallback: string) {
  if (!diff) return [fallback];
  const lines = diff.hunks.flatMap((hunk) => [hunk.header, ...hunk.lines]);
  if (lines.length) return lines;
  return [diff.warning ?? fallback];
}

export function snapshotDiffForPath(turn: SessionTurn | null | undefined, path: string) {
  return turn?.changedFiles.find((file) => file.path === path)?.diffSnapshot?.diff ?? null;
}

export function diffSnapshotWarning(turn: SessionTurn | null | undefined, path?: string) {
  if (!path) return undefined;
  return turn?.changedFiles.find((file) => file.path === path)?.diffSnapshot?.warning;
}

export function visibleDiffSnapshotWarning(turn: SessionTurn | null | undefined, path?: string, liveDiff?: FileDiff | null) {
  if (liveDiff) return undefined;
  const snapshot = path ? turn?.changedFiles.find((file) => file.path === path)?.diffSnapshot : undefined;
  if (snapshot?.source === "skippedTooManyFiles") return skippedDiffSnapshotMessage;
  return snapshot?.warning;
}

export function diffSnapshotSource(turn: SessionTurn | null | undefined, path?: string) {
  if (!path) return undefined;
  return turn?.changedFiles.find((file) => file.path === path)?.diffSnapshot?.source;
}

import type { TllLink } from "../../types/tll";
import type { V2Data } from "../workspace/v2Model";

/** Assigned scope is a union of explicit links; never infer ownership from time or branch. */
export function taskScopedData(data: V2Data, links: TllLink[]): V2Data {
  const reviewLinks = links.filter(link => link.kind === "reviewSession");
  const selected = reviewLinks.filter(link => link.targetId === (data.selectedActivityId ?? data.reviewSession.id));
  const all = selected.some(link => !link.turnId && !link.filePath);
  const allowed = new Set<string>();
  for (const link of selected) {
    if (link.filePath) {
      const turn = link.turnId ? data.reviewSession.turns.find(t => t.id === link.turnId) : null;
      if (!link.turnId || turn?.changedFiles.some(f => f.path === link.filePath)) allowed.add(link.filePath);
    } else if (link.turnId) {
      data.reviewSession.turns.find(t => t.id === link.turnId)?.changedFiles.forEach(file => allowed.add(file.path));
    }
  }
  const keep = (path: string) => all || allowed.has(path);
  const files = data.reviewSession.reviewFiles.filter(file => keep(file.path));
  const turns = data.reviewSession.turns.filter(turn => all || selected.some(link => link.turnId === turn.id || (!link.turnId && link.filePath && turn.changedFiles.some(file => file.path === link.filePath))))
    .map(turn => ({ ...turn, changedFiles: turn.changedFiles.filter(file => keep(file.path)) }));
  return { ...data,
    activities: data.activities.filter(activity => reviewLinks.some(link => link.targetId === activity.id)),
    repositoryStatus: { ...data.repositoryStatus, changes: data.repositoryStatus.changes.filter(file => keep(file.path)) },
    selectedDiff: data.selectedDiff && keep(data.selectedDiff.path) ? data.selectedDiff : null,
    fileGroups: data.fileGroups.map(group => ({ ...group, files: group.files.filter(file => keep(file.path)) })),
    reviewSession: { ...data.reviewSession, reviewFiles: files, turns,
      cleanupSuggestions: data.reviewSession.cleanupSuggestions.filter(item => keep(item.path)),
      commitPlan: { ...data.reviewSession.commitPlan,
        recommendedFiles: data.reviewSession.commitPlan.recommendedFiles.filter(keep),
        excludedFiles: data.reviewSession.commitPlan.excludedFiles.filter(keep) } },
  };
}

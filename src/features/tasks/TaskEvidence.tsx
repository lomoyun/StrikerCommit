import { useState } from "react";
import { Button } from "../../components/ui/Button";
import type { V2Data } from "../workspace/v2Model";
import type { PartialReviewContext } from "../workspace/reviewContextModel";
import type { TllWorkspaceState } from "./useTllWorkspace";
import type { TaskCopy } from "./taskCopy";
import { inputClass } from "./TaskEditor";

export function TaskEvidence({ store, copy, data, turnId, filePath, navigate }: { store: TllWorkspaceState; copy: TaskCopy; data: V2Data; turnId?: string; filePath?: string; navigate: (context: PartialReviewContext) => void }) {
  const [reason, setReason] = useState(""); const [scopedTurn, setScopedTurn] = useState(false); const [scopedFile, setScopedFile] = useState(false);
  const target = data.selectedActivityId;
  return <div className="space-y-4 p-4">
    <div className="space-y-3 border border-border p-3"><p className="text-sm">{copy.review} · {data.activitySession?.title ?? data.activities.find(activity => activity.id === target)?.title ?? "—"}</p>
      <div className="flex flex-wrap gap-4 text-xs"><label><input className="mr-2" disabled={!turnId || turnId === "all"} checked={scopedTurn} type="checkbox" onChange={e => setScopedTurn(e.target.checked)} />Turn · {turnId ?? "—"}</label><label><input className="mr-2" disabled={!filePath} checked={scopedFile} type="checkbox" onChange={e => setScopedFile(e.target.checked)} />File · {filePath ?? "—"}</label></div>
      <label className="block text-xs">{copy.reason}<input className={inputClass + " mt-1"} value={reason} onChange={e => setReason(e.target.value)} /></label>
      <Button disabled={!target || !reason.trim() || store.busy} onClick={() => void store.assign({ kind: "reviewSession", targetId: target!, reason, turnId: scopedTurn && turnId !== "all" ? turnId : undefined, filePath: scopedFile ? filePath : undefined })}>{copy.assign}</Button>
      <Button className="ml-2" variant="outline" onClick={() => navigate({ view: "session", taskId: undefined })}>{copy.repositoryScope}</Button>
    </div>
    {!store.links.length && <p className="text-sm text-muted-foreground">{copy.noLinks}</p>}
    <ul className="divide-y divide-border">{store.links.map(link => <li key={link.id} className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">{copy.manual}</span><span className="font-mono text-xs">{link.kind} · {link.targetId}</span><Button size="sm" variant="outline" onClick={() => navigate(link.kind === "conversation" ? { view: "agent", conversationId: link.targetId } : { view: "session", sessionId: link.targetId, turnId: link.turnId ?? undefined, filePath: link.filePath ?? undefined })}>{link.kind === "conversation" ? copy.agent : copy.review}</Button><Button size="sm" variant="ghost" disabled={store.busy} onClick={() => void store.unlink(link.id)}>{copy.unassign}</Button></div>
      <p className="text-sm">{link.reason}</p><p className="break-all text-xs text-muted-foreground">{link.turnId} {link.filePath} · {link.taskRevision.slice(0, 12)} · {link.createdAt}</p>
    </li>)}</ul>
  </div>;
}

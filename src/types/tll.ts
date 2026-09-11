export type TllStatus = "draft" | "doing" | "blocked" | "done" | "cancelled";
export interface TllMeta { schemaVersion: 1; id: string; title: string; creator: string; owner: string; status: TllStatus; createdAt: string; updatedAt: string; [key: string]: unknown }
export interface TllTaskSummary { meta: TllMeta; format: "quick" | "standard" | "legacy"; revision: string; directory: string }
export interface TllTask extends TllTaskSummary { prd: string; plan: string; files: Record<string, string> }
export interface TllProject { initialized: boolean; legacy: boolean; user: string | null; platforms: string[]; project: string | null; gitExecution: false; transactions: { id: string; status: string }[] }
export interface TllSession { id: string; task?: string; actor: { human: string; platform: string; agent?: string } }
export type TllEventType = "checkpoint" | "decision" | "milestone" | "block" | "verify" | "handoff" | "done" | "native-goal";
export interface TllEventInput { schemaVersion: 1; key: string; type: TllEventType; summary: string; expectedRevision: string; evidence?: Record<string, unknown> }
export interface TllEvent extends TllEventInput { id: string; session: string; seq: number; at: string; actor: TllSession["actor"]; revision: string; snapshotPaths?: string[]; snapshots?: Record<string, string> }
export interface TllContext { schemaVersion: 1; task?: { id: string; title: string; status: string; revision: string }; sections: { path: string; revision: string; content?: string; omitted?: string }[]; warnings: string[] }
export interface TllPreview { changes?: { path: string; before: string | null; after: string | null }[]; conflicts?: string[]; warnings?: string[]; previewToken: string; [key: string]: unknown }
export interface TllLink { id: string; repositoryPath: string; taskId: string; kind: "reviewSession" | "conversation"; targetId: string; turnId?: string | null; filePath?: string | null; taskRevision: string; reason: string; createdAt: string }
export type TllLinkInput = Omit<TllLink, "id" | "createdAt">;
export interface TllOperations {
  project: [Record<string, never>, TllProject];
  list: [{ archive?: boolean }, { tasks: TllTaskSummary[]; warnings: string[] }];
  show: [{ id: string }, TllTask];
  create: [{ title: string; id?: string; format?: "quick" | "standard"; actor?: string; prd?: string; plan?: string }, TllTask];
  update: [{ id: string; expectedRevision: string; prd?: string; plan?: string; metadata?: Record<string, unknown> }, TllTask];
  expand: [{ id: string; expectedRevision: string }, TllTask];
  start: [{ id: string; expectedRevision: string; actor?: string; session?: string }, { task: TllTask; session: TllSession }];
  checkpoint: [{ id: string; session: string; event: TllEventInput }, { task: TllTask; event: TllEvent }];
  trace: [{ id: string; eventId?: string }, TllEvent[] | TllEvent | null];
  context: [{ id: string; budget?: number; specs?: string[] }, TllContext];
  readContextFile: [{ id: string; path: string; revision: string; specs?: string[] }, { content: string; path: string; revision: string }];
  installPreview: [{ actor: string; platforms: string[]; hooks: boolean }, TllPreview];
  installApply: [{ actor: string; platforms: string[]; hooks: boolean; previewToken: string; confirmed: true }, unknown];
  migrationPreview: [Record<string, never>, TllPreview];
  migrationApply: [{ previewToken: string; confirmed: true }, unknown];
  renamePreview: [Record<string, never>, TllPreview];
  renameApply: [{ previewToken: string; confirmed: true }, unknown];
  recover: [{ transaction: string; rollback: boolean; confirmed: true }, unknown];
  transaction: [{ id: string }, { id: string; state: string; changes: { path: string; before: string | null; after: string | null }[] } | null];
  native: [{ mode?: string; confirmedPlan?: boolean; goalRequested?: boolean; existingGoal?: boolean }, { plan: string; goal: string; readOnly: boolean }];
}

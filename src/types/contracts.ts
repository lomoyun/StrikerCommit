export interface AppHealth {
  appName: string;
  version: string;
  runtime: string;
}

export interface AppError {
  code: string;
  message: string;
  recoverable: boolean;
  details?: string;
}

export type FileChangeStatus = "modified" | "added" | "deleted" | "untracked" | "renamed";

export interface FileChange {
  path: string;
  status: FileChangeStatus;
  isBinary: boolean;
  additions: number;
  deletions: number;
}

export interface RepositoryStatus {
  path: string;
  branch: string;
  head: string;
  isDirty: boolean;
  scanStartedAt: string;
  scanDurationMs: number;
  changes: FileChange[];
  warnings: string[];
}

export interface GitVisualization {
  repositoryPath: string;
  currentBranch: string;
  headCommit: string;
  upstreamBranch?: string;
  ahead: number;
  behind: number;
  isDirty: boolean;
  branches: GitBranchRef[];
  lanes: GitLane[];
  recentCommits: GitCommitNode[];
  warnings: string[];
}

export interface GitBranchLog {
  branchName: string;
  commits: GitCommitNode[];
  warnings: string[];
}

export interface BranchCycleInput {
  repositoryPath: string;
  branchName: string;
  assignedBaseCommit?: string;
  capturedBaseCommit?: string;
}

export type BranchCycleBaseSource = "mergeBase" | "captured" | "assigned" | "currentHead";

export interface BranchCycleCommit extends GitCommitNode {
  changedFiles: string[];
}

export interface GitBranchCycle {
  branchName: string;
  upstreamBranch?: string;
  baseCommit: string;
  baseSource: BranchCycleBaseSource;
  headCommit: string;
  isDirty: boolean;
  commits: BranchCycleCommit[];
  warnings: string[];
}

export type BranchCycleEvidenceLevel = "known" | "captured" | "assigned" | "scanned" | "inferred" | "unknown";

export interface BranchCycleAttributionAssignment {
  id: string;
  filePath: string;
  sessionId: string;
  turnId?: string;
  reason: string;
  previousEvidenceLevel: BranchCycleEvidenceLevel;
  createdAt: string;
}

export interface BranchCycleReadinessAcknowledgement {
  id: string;
  findingId: string;
  reason: string;
  previousEvidenceLevel: BranchCycleEvidenceLevel;
  createdAt: string;
}

export interface BranchCycleCommitPlanAdjustments {
  manuallyExcludedPaths: string[];
  manuallyIncludedPaths: string[];
  messageOverrides: Record<string, string>;
}

export interface BranchCycleWorkspaceState {
  version: number;
  attributionAssignments: BranchCycleAttributionAssignment[];
  readinessAcknowledgements: BranchCycleReadinessAcknowledgement[];
  commitPlanAdjustments: BranchCycleCommitPlanAdjustments;
}

export interface BranchCycleWorkspaceScope {
  repositoryPath: string;
  branchName: string;
  cycleBaseCommit: string;
  headCommit: string;
}

export interface SaveBranchCycleWorkspaceInput extends BranchCycleWorkspaceScope {
  state: BranchCycleWorkspaceState;
}

export interface BranchCycleWorkspaceRecord {
  repositoryPath: string;
  branchName: string;
  cycleBaseCommit: string;
  sourceHeadCommit: string;
  state: BranchCycleWorkspaceState;
  stale: boolean;
  persisted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GitBranchRef {
  name: string;
  shortCommit: string;
  isCurrent: boolean;
  isRemote: boolean;
  upstream?: string;
  colorIndex: number;
}

export interface GitLane {
  id: string;
  title: string;
  kind: GitLaneKind;
  fileCount: number;
  additions: number;
  deletions: number;
  files: GitVisualFile[];
}

export type GitLaneKind = "task" | "related" | "debug" | "temp" | "untracked";

export interface GitVisualFile {
  path: string;
  status: FileChangeStatus;
  indexState: string;
  worktreeState: string;
  additions: number;
  deletions: number;
  isBinary: boolean;
  laneId: string;
}

export interface GitCommitNode {
  hash: string;
  shortHash: string;
  parentHashes: string[];
  subject: string;
  author: string;
  timestamp: string;
  refs: string[];
  branchRefs: string[];
  colorIndex: number;
  isHead: boolean;
}

export type FileDiffKind = "text" | "binary" | "tooLarge" | "unavailable";

export interface DiffHunk {
  header: string;
  lines: string[];
}

export interface FileDiff {
  path: string;
  kind: FileDiffKind;
  hunks: DiffHunk[];
  warning?: string;
}

export type TaskStatus = "active" | "archived";

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export interface CreateTaskInput {
  title: string;
}

export interface ChangeStats {
  changedFiles: number;
  additions: number;
  deletions: number;
}

export interface TaskSnapshot {
  taskId: string;
  repositoryPath: string;
  branch: string;
  prompt?: string;
  summary?: string;
  changeStats: ChangeStats;
  createdAt: string;
}

export interface CreateTaskSnapshotInput {
  taskId: string;
  repositoryPath: string;
  branch: string;
  prompt?: string;
  summary?: string;
  changeStats: ChangeStats;
}

export interface GenerateSummaryInput {
  repositoryPath: string;
}

export type SummaryMode = "ai" | "rules";

export interface SummaryResult {
  mode: SummaryMode;
  mainChanges: string[];
  possibleImpact: string[];
  suggestedVerification: string[];
  warnings: string[];
}

export interface AnalyzeCleanupInput {
  repositoryPath: string;
}

export type CleanupCategory = "debug" | "temp" | "cache" | "log" | "buildArtifact" | "untracked" | "other";

export type CleanupAction = "commit" | "review" | "delete" | "ignore";

export interface CleanupSuggestion {
  path: string;
  category: CleanupCategory;
  action: CleanupAction;
  reason: string;
  requiresConfirmation: boolean;
}

export interface GenerateCommitSuggestionInput {
  repositoryPath: string;
}

export interface CommitSuggestion {
  type: string;
  message: string;
  body?: string;
  splitSuggestions: string[];
  confidence: number;
  warnings: string[];
}

export type AsyncStatus = "idle" | "loading" | "success" | "error";

export interface CreateManualReviewSessionInput {
  repositoryPath: string;
  title: string;
  prompt?: string;
}

export interface CodexSessionSummary {
  id: string;
  title: string;
  repositoryPath: string;
  startedAt: string;
  updatedAt: string;
  originator?: string;
  modelProvider?: string;
  cliVersion?: string;
  turnCount: number;
}

export interface RefreshReviewSessionInput {
  reviewSessionId: string;
}

export interface ReviewSessionSummary {
  id: string;
  title: string;
  status: string;
  agentName: string;
  agentSource: string;
  repositoryPath: string;
  branch: string;
  headCommit: string;
  baseCommit: string;
  isDirty: boolean;
  fileCount: number;
  additions: number;
  deletions: number;
  turnCount: number;
  updatedAt: string;
}

export type ReviewSessionLoadTier = "fast" | "shell" | "deep";
export type ReviewSessionInsightScopeKind = "session" | "turn" | "file" | "workingTree";

export interface GitSnapshotRecord {
  id: string;
  repositoryPath: string;
  branch: string;
  headCommit: string;
  isDirty: boolean;
  changedFiles: FileChange[];
  capturedAt: string;
}

export interface ReviewFileDecisionRecord {
  path: string;
  status: string;
  groupName: string;
  role: string;
  decision: string;
  reason?: string;
  updatedAt: string;
}

export interface TurnCommand {
  command: string;
  status: "success" | "failed" | "unknown";
  exitCode?: number;
  outputSummary?: string;
}

export interface TurnFileChange {
  path: string;
  status: FileChangeStatus;
  additions: number;
  deletions: number;
  reason?: string;
  diffSnapshot?: TurnDiffSnapshot;
}

export interface TurnDiffSnapshot {
  source: string;
  capturedAt: string;
  diff?: FileDiff;
  warning?: string;
}

export interface SessionTurn {
  id: string;
  sessionId: string;
  index: number;
  userMessageSummary: string;
  assistantMessageSummary: string;
  startedAt: string;
  endedAt?: string;
  commands: TurnCommand[];
  changedFiles: TurnFileChange[];
  transcript: TurnTranscriptEntry[];
  events: TurnEvent[];
  eventCounts: TurnEventCounts;
  analysisSnapshot?: TurnAnalysisSnapshot;
  status: "planned" | "edited" | "tested" | "failed" | "completed";
}

export interface TurnTranscriptEntry {
  role: string;
  summary: string;
  excerpt: string;
  redacted: boolean;
  timestamp?: string;
}

export type TurnEventKind =
  | "userInput"
  | "contextInjection"
  | "systemPrompt"
  | "developerPrompt"
  | "agentMessage"
  | "toolCall"
  | "toolResult"
  | "reasoningSummary"
  | "rawTranscript";

export interface TurnEvent {
  kind: TurnEventKind;
  source: string;
  title: string;
  summary: string;
  excerpt: string;
  redacted: boolean;
  timestamp?: string;
}

export interface TurnEventCounts {
  userInput: number;
  contextInjection: number;
  systemPrompt: number;
  developerPrompt: number;
  agentMessage: number;
  toolCall: number;
  toolResult: number;
  reasoningSummary: number;
  rawTranscript: number;
}

export interface TurnAnalysisSnapshot {
  source: string;
  generatedAt: string;
  riskScore: number;
  riskReasons: string[];
  suggestedVerification: string[];
  commitType: string;
  commitMessage: string;
  includedFiles: string[];
  excludedFiles: string[];
  warnings: string[];
}

export interface SessionTurnShell {
  id: string;
  sessionId: string;
  index: number;
  userMessageSummary: string;
  assistantMessageSummary: string;
  startedAt: string;
  endedAt?: string;
  changedFiles: TurnFileChange[];
  eventCounts: TurnEventCounts;
  status: "planned" | "edited" | "tested" | "failed" | "completed";
}

export interface ReviewSessionDetails {
  id: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  agentSessionId: string;
  title: string;
  prompt?: string;
  agentName: string;
  agentSource: string;
  repositoryPath: string;
  branchAtStart: string;
  baseCommit: string;
  agentStatus: string;
  startedAt: string;
  endedAt?: string;
  beforeSnapshot: GitSnapshotRecord;
  currentSnapshot: GitSnapshotRecord;
  reviewFiles: ReviewFileDecisionRecord[];
  turns: SessionTurn[];
}

export interface ReviewSessionShell {
  id: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  agentSessionId: string;
  title: string;
  agentName: string;
  agentSource: string;
  repositoryPath: string;
  branchAtStart: string;
  baseCommit: string;
  agentStatus: string;
  startedAt: string;
  endedAt?: string;
  beforeSnapshot: GitSnapshotRecord;
  currentSnapshot: GitSnapshotRecord;
  reviewFiles: ReviewFileDecisionRecord[];
  turns: SessionTurnShell[];
}

export interface ReviewSessionTurnDetail {
  sessionId: string;
  turn: SessionTurn;
}

export interface ReviewSessionFileDiff {
  sessionId: string;
  turnId?: string;
  path: string;
  diff: FileDiff;
}

export interface ReviewSessionInsightScope {
  kind: ReviewSessionInsightScopeKind;
  sessionId?: string;
  turnId?: string;
  filePath?: string;
}

export interface ReviewSessionInsight {
  scope: ReviewSessionInsightScope;
  summary: string;
  keyChanges: string[];
  impactAreas: string[];
  riskLevel: "low" | "medium" | "high" | "critical";
  risks: string[];
  suggestedVerification: string[];
  commitMessage?: string;
  prompt?: string;
  warnings: string[];
}

export interface ReviewSessionShellResult {
  loadTier: ReviewSessionLoadTier;
  shell: ReviewSessionShell;
}

export interface ManualReviewSessionResult {
  detail: ReviewSessionDetails;
}

// --- Agent chat harness (mirrors src-tauri/src/chat/types.rs) ---------------

export type ChatRole = "user" | "assistant" | "system";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface AgentContext {
  repositoryPath?: string;
  reviewSessionId?: string;
  turnId?: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  model?: string;
  agentContext?: AgentContext;
}

// Tagged union with tag = "kind" and camelCase fields, matching the Rust
// `#[serde(tag = "kind", rename_all = "camelCase")]` on `ChatStreamEvent`.
export type ChatStreamEvent =
  | { kind: "delta"; text: string }
  | { kind: "usage"; inputTokens: number; outputTokens: number }
  | { kind: "done"; fullText: string }
  | { kind: "error"; code: string; message: string; recoverable: boolean }
  | { kind: "canceled" };

// Persisted chat history shapes (PR3). Mirror
// `src-tauri/src/storage/chat_store.rs` `ChatSessionRow` / `ChatMessageRow`,
// which serialize with `#[serde(rename_all = "camelCase")]`.
export interface ChatSessionRow {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRow {
  role: string;
  content: string;
  sequence: number;
}

import type { V2Copy } from "../../lib/i18n/v2Copy";
import type {
  AppError,
  AsyncStatus,
  BranchCycleWorkspaceRecord,
  BranchCycleWorkspaceState,
  GitBranchCycle,
  ReviewSessionShell,
  ReviewSessionSummary,
} from "../../types/contracts";
import { BranchCycleOverview } from "./BranchCycleOverview";
import type { FactChainGlowRequest } from "./FactChainGraphPanel";
import type { PartialReviewContext } from "./reviewContextModel";
import type { V2Data } from "./v2Model";

interface WorkspaceOverviewProps {
  branchCycle: GitBranchCycle | null;
  branchCycleError?: AppError | null;
  branchCycleStatus?: AsyncStatus;
  workspaceRecord?: BranchCycleWorkspaceRecord | null;
  workspaceStatus?: AsyncStatus;
  workspaceError?: AppError | null;
  data: V2Data;
  factChainGlow?: FactChainGlowRequest | null;
  reviewSessions: ReviewSessionSummary[];
  selectedCommitProposalId?: string | null;
  selectedFilePath?: string | null;
  selectedTurnId: string;
  sessionShellById: Record<string, ReviewSessionShell>;
  shellErrorById: Record<string, AppError | null>;
  shellStatusById: Record<string, AsyncStatus>;
  text: V2Copy;
  onLoadSessionShell: (sessionId: string) => void;
  onAssignCycleBase?: (commit: string) => void;
  onSaveWorkspace?: (state: BranchCycleWorkspaceState) => Promise<void>;
  onNavigate: (context: PartialReviewContext) => void;
}

export function WorkspaceOverview(props: WorkspaceOverviewProps) {
  return <BranchCycleOverview {...props} />;
}

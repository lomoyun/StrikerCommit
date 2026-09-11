import type {
  BranchCycleWorkspaceRecord,
  BranchCycleWorkspaceScope,
  SaveBranchCycleWorkspaceInput,
} from "../../types/contracts";
import { invokeCommand } from "./invoke";

export function loadBranchCycleWorkspace(input: BranchCycleWorkspaceScope) {
  return invokeCommand<BranchCycleWorkspaceRecord>("load_branch_cycle_workspace", { input });
}

export function saveBranchCycleWorkspace(input: SaveBranchCycleWorkspaceInput) {
  return invokeCommand<BranchCycleWorkspaceRecord>("save_branch_cycle_workspace", { input });
}

export type EvidenceLevel = "scanned" | "captured" | "assigned" | "inferred" | "known";

export interface EvidenceCopy {
  description: string;
  doesNotProve: string;
  label: string;
  nextAction: string;
  proves: string;
}

export const evidenceCopy: Record<EvidenceLevel, EvidenceCopy> = {
  assigned: {
    description: "Manually associated by a user.",
    doesNotProve: "This is not Git history and does not prove where the work originally ran.",
    label: "Assigned",
    nextAction: "Review or reset the assignment when the relationship looks wrong.",
    proves: "A user explicitly associated these objects.",
  },
  captured: {
    description: "Captured in a workspace snapshot.",
    doesNotProve: "It does not prove that no branch switch happened before or after capture.",
    label: "Captured",
    nextAction: "Use it as strong review evidence, then verify high-risk changes.",
    proves: "Branch, head, and files were observed together at a point in time.",
  },
  inferred: {
    description: "Inferred from overlapping evidence.",
    doesNotProve: "It does not confirm causality.",
    label: "Inferred",
    nextAction: "Confirm the relationship before using it for final decisions.",
    proves: "The system found matching signals across objects.",
  },
  known: {
    description: "Recorded or explicitly confirmed product fact.",
    doesNotProve: "It does not prove facts outside the recorded scope.",
    label: "Known",
    nextAction: "Use it as the strongest available attribution evidence.",
    proves: "The product recorded or confirmed this fact.",
  },
  scanned: {
    description: "Discovered during scan or import.",
    doesNotProve: "It does not prove the full Session ran in this branch.",
    label: "Scanned",
    nextAction: "Capture a snapshot or assign the relationship if stronger evidence is needed.",
    proves: "The repository was observed in this state during scan or import.",
  },
};

export function evidenceLabel(level: EvidenceLevel) {
  return evidenceCopy[level].label;
}

export function evidenceDescription(level: EvidenceLevel) {
  const copy = evidenceCopy[level];
  return `${copy.proves} ${copy.doesNotProve}`;
}

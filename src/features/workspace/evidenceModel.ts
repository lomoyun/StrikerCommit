import { v2CopyEn } from "../../lib/i18n/v2CopyEn";

export type EvidenceLevel = "scanned" | "captured" | "assigned" | "inferred" | "known";

export interface EvidenceCopy {
  description: string;
  doesNotProve: string;
  label: string;
  nextAction: string;
  proves: string;
}

export const evidenceCopy: Record<EvidenceLevel, EvidenceCopy> = v2CopyEn.models.evidence;

export function evidenceLabel(level: EvidenceLevel) {
  return evidenceCopy[level].label;
}

export function evidenceDescription(level: EvidenceLevel) {
  const copy = evidenceCopy[level];
  return `${copy.proves} ${copy.doesNotProve}`;
}

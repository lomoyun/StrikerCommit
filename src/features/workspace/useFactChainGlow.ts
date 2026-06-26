import { useCallback, useEffect, useRef, useState } from "react";
import type { CommitSuggestion, SessionTurn } from "../../types/contracts";
import type { FactChainGlowRequest } from "./FactChainGraphPanel";

export interface FactChainGlowSnapshot {
  glow: FactChainGlowRequest | null;
  triggerAssigned: (path: string) => void;
}

const GLOW_DURATION_MS = 1500;

interface GlowDeps {
  sessionId: string | null;
  turns: SessionTurn[];
  commit: CommitSuggestion | null;
}

/**
 * Detects the three Fact Chain instantaneous-glow events and surfaces a 1.5s
 * glow request. Each detector is session-scoped: switching sessions resets the
 * baseline ref so a shorter/newer session never fires a spurious glow.
 *
 * 1. Assigned confirmation — fired imperatively by the caller when a file
 *    decision becomes "stage_candidate" (human staging), via triggerAssigned.
 * 2. New Proposal generation — fires when the AI commit suggestion data
 *    transitions from absent to present within the same session.
 * 3. turnCount increase — fires for each newly-added turn id within the same
 *    session (turns removed or session switched do not fire).
 */
export function useFactChainGlow(deps: GlowDeps): FactChainGlowSnapshot {
  const { sessionId, turns, commit } = deps;
  const [glow, setGlow] = useState<FactChainGlowRequest | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const prevSessionId = useRef<string | null>(sessionId);
  const prevCommit = useRef<CommitSuggestion | null>(commit);
  const prevTurnIds = useRef<Set<string>>(new Set(turns.map((turn) => turn.id)));

  const clearTimer = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const fire = useCallback((request: FactChainGlowRequest) => {
    clearTimer();
    setGlow(request);
    timeoutRef.current = window.setTimeout(() => {
      setGlow(null);
      timeoutRef.current = null;
    }, GLOW_DURATION_MS);
  }, [clearTimer]);

  // Reset baseline when the session changes so cross-session transitions
  // (e.g. loading a session that already has turns/commit) never fire a glow.
  useEffect(() => {
    if (prevSessionId.current === sessionId) return;
    prevSessionId.current = sessionId;
    prevCommit.current = commit;
    prevTurnIds.current = new Set(turns.map((turn) => turn.id));
  }, [sessionId, commit, turns]);

  // New Proposal: commit suggestion 0 -> present within the same session.
  useEffect(() => {
    if (sessionId !== prevSessionId.current) return;
    const had = Boolean(prevCommit.current);
    const has = Boolean(commit);
    prevCommit.current = commit;
    if (!had && has) fire({ kind: "proposal" });
  }, [commit, sessionId, fire]);

  // turnCount increase: new turn id(s) appear within the same session.
  // Only newly-added ids fire; removed ids and session resets are ignored.
  useEffect(() => {
    if (sessionId !== prevSessionId.current) return;
    const currentIds = new Set(turns.map((turn) => turn.id));
    const baseline = prevTurnIds.current;
    const added = turns.filter((turn) => !baseline.has(turn.id));
    prevTurnIds.current = currentIds;
    if (!added.length) return;
    // Glow the most recent new turn; multiple simultaneous new turns collapse
    // to one glow rather than spamming (simpler + avoids timer churn).
    fire({ kind: "turn", nodeKey: added[added.length - 1].id });
  }, [turns, sessionId, fire]);

  useEffect(() => clearTimer, [clearTimer]);

  const triggerAssigned = useCallback((path: string) => {
    fire({ kind: "assigned", nodeKey: path });
  }, [fire]);

  return { glow, triggerAssigned };
}

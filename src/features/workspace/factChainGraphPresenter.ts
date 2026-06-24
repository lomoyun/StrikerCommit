import type { FactChainColumnId, FactChainEdge, FactChainGraph, FactChainNode } from "./factChainModel";
import { evidenceEdgeStyle, factTargetToReviewContext, type EvidenceEdgeStyle } from "./factChainModel";
import type { PartialReviewContext } from "./reviewContextModel";

export interface FactChainGraphSelection {
  commitProposalId?: string | null;
  filePath?: string | null;
  turnId?: string | null;
}

export interface FactChainGraphViewNode extends FactChainNode {
  active: boolean;
  connected: boolean;
  dimmed: boolean;
  reviewContext: PartialReviewContext;
}

export interface FactChainGraphViewEdge extends FactChainEdge {
  active: boolean;
  dimmed: boolean;
  style: EvidenceEdgeStyle;
}

export interface FactChainGraphViewColumn {
  id: FactChainColumnId;
  label: string;
  nodes: FactChainGraphViewNode[];
}

export interface FactChainEdgeBundle {
  active: boolean;
  dimmed: boolean;
  edges: FactChainGraphViewEdge[];
  fromColumn: FactChainColumnId;
  id: string;
  label: string;
  toColumn: FactChainColumnId;
  weight: number;
}

export interface FactChainGraphView {
  columns: FactChainGraphViewColumn[];
  edgeBundles: FactChainEdgeBundle[];
  edges: FactChainGraphViewEdge[];
  hasSelection: boolean;
  selectedNodeIds: string[];
}

export function buildFactChainGraphView(graph: FactChainGraph, selection: FactChainGraphSelection = {}): FactChainGraphView {
  const selectedNodeIds = selectedNodesFor(graph, selection);
  const connectedNodeIds = selectedNodeIds.size ? connectedNodesFor(graph, selectedNodeIds) : new Set<string>();
  const selectedEdgeIds = selectedNodeIds.size ? connectedEdgesFor(graph, connectedNodeIds) : new Set<string>();
  const hasSelection = selectedNodeIds.size > 0;
  const columns = graph.columns.map((column) => ({
    id: column.id,
    label: column.label,
    nodes: column.nodeIds
      .map((nodeId) => graph.nodes.find((node) => node.id === nodeId))
      .filter((node): node is FactChainNode => Boolean(node))
      .map((node) => viewNode(node, selectedNodeIds, connectedNodeIds, hasSelection)),
  }));
  const edges = graph.edges.map((item) => viewEdge(item, selectedEdgeIds, hasSelection));
  return {
    columns,
    edgeBundles: edgeBundlesFor(columns, edges),
    edges,
    hasSelection,
    selectedNodeIds: [...selectedNodeIds],
  };
}

function selectedNodesFor(graph: FactChainGraph, selection: FactChainGraphSelection) {
  const selected = new Set<string>();
  if (selection.turnId) selected.add(`turn:${selection.turnId}`);
  if (selection.filePath) selected.add(`file:${selection.filePath}`);
  if (selection.commitProposalId) selected.add(`proposal:${selection.commitProposalId}`);
  return new Set([...selected].filter((id) => graph.nodes.some((node) => node.id === id)));
}

function connectedNodesFor(graph: FactChainGraph, selectedNodeIds: Set<string>) {
  const connected = new Set(selectedNodeIds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of graph.edges) {
      if (connected.has(edge.from) && !connected.has(edge.to)) {
        connected.add(edge.to);
        changed = true;
      }
      if (connected.has(edge.to) && !connected.has(edge.from)) {
        connected.add(edge.from);
        changed = true;
      }
    }
  }
  return connected;
}

function connectedEdgesFor(graph: FactChainGraph, connectedNodeIds: Set<string>) {
  return new Set(graph.edges
    .filter((edge) => connectedNodeIds.has(edge.from) && connectedNodeIds.has(edge.to))
    .map((edge) => edge.id));
}

function viewNode(node: FactChainNode, selectedNodeIds: Set<string>, connectedNodeIds: Set<string>, hasSelection: boolean): FactChainGraphViewNode {
  const active = selectedNodeIds.has(node.id);
  const connected = connectedNodeIds.has(node.id);
  return {
    ...node,
    active,
    connected,
    dimmed: hasSelection && !connected,
    reviewContext: factTargetToReviewContext(node.target),
  };
}

function viewEdge(edge: FactChainEdge, selectedEdgeIds: Set<string>, hasSelection: boolean): FactChainGraphViewEdge {
  const active = selectedEdgeIds.has(edge.id);
  return {
    ...edge,
    active,
    dimmed: hasSelection && !active,
    style: evidenceEdgeStyle(edge.evidenceLevel),
  };
}

function edgeBundlesFor(columns: FactChainGraphViewColumn[], edges: FactChainGraphViewEdge[]): FactChainEdgeBundle[] {
  const columnByNode = new Map<string, FactChainColumnId>();
  for (const column of columns) {
    for (const node of column.nodes) {
      columnByNode.set(node.id, column.id);
    }
  }
  const bundles = new Map<string, FactChainEdgeBundle>();
  for (const edge of edges) {
    const fromColumn = columnByNode.get(edge.from);
    const toColumn = columnByNode.get(edge.to);
    if (!fromColumn || !toColumn || fromColumn === toColumn) continue;
    const id = `${fromColumn}->${toColumn}`;
    const bundle = bundles.get(id) ?? {
      active: false,
      dimmed: true,
      edges: [],
      fromColumn,
      id,
      label: `${fromColumn} -> ${toColumn}`,
      toColumn,
      weight: 0,
    };
    bundle.edges.push(edge);
    bundle.weight += edge.weight;
    bundle.active = bundle.active || edge.active;
    bundle.dimmed = bundle.edges.every((item) => item.dimmed);
    bundles.set(id, bundle);
  }
  return [...bundles.values()];
}

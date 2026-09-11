import { invokeCommand } from "./invoke";
import type { TllOperations, TllLink, TllLinkInput } from "../../types/tll";

export function tllRequest<K extends keyof TllOperations>(repositoryPath: string, operation: K, input: TllOperations[K][0], readOnly = false): Promise<TllOperations[K][1]> {
  return invokeCommand("tll_request", { request: { repositoryPath, operation, input, readOnly } });
}
export function listTllLinks(repositoryPath: string, taskId: string): Promise<TllLink[]> {
  return invokeCommand("list_tll_links", { repositoryPath, taskId });
}
export function saveTllLink(input: TllLinkInput): Promise<TllLink[]> { return invokeCommand("save_tll_link", { input }); }
export function removeTllLink(repositoryPath: string, id: string): Promise<void> { return invokeCommand("remove_tll_link", { repositoryPath, id }); }

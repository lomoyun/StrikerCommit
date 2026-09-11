// Drafts belong to this window's memory, never to localStorage or the backend.
const drafts = new Map<string, string>();
export function chatDraftKey(repository: string, conversation: string) { return JSON.stringify([repository, conversation]); }
export function readChatDraft(key: string) { return drafts.get(key) ?? ""; }
export function writeChatDraft(key: string, value: string) { if (value) drafts.set(key, value); else drafts.delete(key); }
export function shouldSendOnEnter(key: string, shift: boolean, composing: boolean, keyCode?: number) {
  return key === "Enter" && !shift && !composing && keyCode !== 229;
}

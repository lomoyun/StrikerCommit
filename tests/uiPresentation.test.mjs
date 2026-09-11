import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const output = resolve(".tmp/ui-redesign/unit");
await mkdir(output, { recursive: true });
await build({ entryPoints: ["src/components/ui/MarkdownReader.tsx", "src/features/agent/chatDrafts.ts", "src/features/agent/agentWorkspaceModel.ts"], outdir: output, outbase: "src", bundle: true, packages: "external", platform: "node", format: "esm", jsx: "automatic", logLevel: "silent" });
const load = file => import(pathToFileURL(resolve(output, file)).href);
const { MarkdownReader } = await load("components/ui/MarkdownReader.js");
const { chatDraftKey, readChatDraft, writeChatDraft, shouldSendOnEnter } = await load("features/agent/chatDrafts.js");
const { agentWorkspaceReducer, initialAgentWorkspaceState } = await load("features/agent/agentWorkspaceModel.js");

const markdown = "# 中文标题\n\n|列|值|\n|-|-|\n|A|1|\n\n- [x] S42 已完成\n- [ ] S43 待确认\n\n```ts\nconst example = '<script>alert(1)</script>';\n```\n\n![private](https://example.test/private.png)\n\n<script>alert(1)</script>\n\n[unsafe](javascript:alert(1))";
const html = renderToStaticMarkup(React.createElement(MarkdownReader, { content: markdown }));
assert.ok(html.includes("<h1>中文标题</h1>") && html.includes("<table>"));
assert.ok(html.includes('disabled=""') && html.includes('checked=""'));
assert.ok(!html.includes("<script>") && !html.includes("<img") && !html.includes('href="javascript:'));
assert.ok(html.includes("图片未自动加载") && html.includes("&lt;script&gt;"));
assert.ok(renderToStaticMarkup(React.createElement(MarkdownReader, { content: "```ts\n" + "x".repeat(10000) })).includes("x".repeat(10000)));
console.log("ok - Markdown tables, read-only checklists, unclosed fences, long code and untrusted HTML/images");

const first = chatDraftKey("repo-a", "conversation"), second = chatDraftKey("repo-b", "conversation");
writeChatDraft(first, "  中文草稿\n");
assert.equal(readChatDraft(first), "  中文草稿\n");
assert.equal(readChatDraft(second), "");
writeChatDraft(first, ""); assert.equal(readChatDraft(first), "");
assert.equal(shouldSendOnEnter("Enter", false, false), true);
for (const args of [["Enter", true, false], ["Enter", false, true], ["Enter", false, false, 229], ["a", false, false]]) assert.equal(shouldSendOnEnter(...args), false);
console.log("ok - Draft isolation, exact text preservation, Shift+Enter and IME composition");

const conversation = { id: "c1", bindingId: "b1", title: "Old title" };
const run = { id: "r1", conversationId: "c1", status: "running" };
let state = { ...initialAgentWorkspaceState, activeConversationId: "c1", activeBindingId: "b1", detail: { conversation, messages: [] }, conversations: [conversation], activeRun: run };
state = agentWorkspaceReducer(state, { type: "event", event: { kind: "completed", run: { ...run, status: "completed" }, fullText: "Final reply" } });
assert.equal(state.streamingText, "Final reply");
state = agentWorkspaceReducer(state, { type: "conversationLoaded", detail: { conversation: { ...conversation, title: "New title" }, messages: [{ id: "m1", content: "Final reply" }] }, runs: [{ ...run, status: "completed" }], handoffs: [] });
assert.equal(state.streamingText, "");
assert.equal(state.conversations[0].title, "New title");
console.log("ok - Terminal reply remains until history arrives and sidebar title updates");

function luminance(rgb) { const c = rgb.map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4); return c[0] * .2126 + c[1] * .7152 + c[2] * .0722; }
function hslRgb(value) {
  const [h,s,l] = value.match(/[\d.]+/g).map(Number), saturation = s / 100, light = l / 100;
  const c = (1 - Math.abs(2 * light - 1)) * saturation, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = light - c / 2;
  return (h < 60 ? [c,x,0] : h < 120 ? [x,c,0] : h < 180 ? [0,c,x] : h < 240 ? [0,x,c] : h < 300 ? [x,0,c] : [c,0,x]).map(n => n + m);
}
function contrast(a,b) { const values = [luminance(a),luminance(b)].sort((a,b) => a-b); return (values[1]+.05)/(values[0]+.05); }
const css = await readFile("src/styles/globals.css","utf8");
for (const theme of ["light","dark"]) {
  const rule = css.match(new RegExp('\\[data-theme="' + theme + '"\\] \\{([^}]+)'))[1];
  const colors = Object.fromEntries([...rule.matchAll(/--([\w-]+): ([\d. %]+);/g)].map(([,name,value]) => [name,hslRgb(value)]));
  for (const background of ["background","panel","rail"]) for (const text of ["foreground","muted-foreground","tertiary-foreground","accent","success","warning","danger","purple"]) {
    assert.ok(contrast(colors[text],colors[background]) >= 4.5, theme + " " + text + " on " + background);
  }
  assert.ok(contrast(colors.accent,colors["accent-foreground"]) >= 4.5);
  for (const tone of ["accent", "success", "warning", "danger", "purple"]) {
    const surface = colors[tone].map((channel,index) => channel * .1 + colors.panel[index] * .9);
    assert.ok(contrast(colors[tone],surface) >= 4.5, theme + " " + tone + " status surface");
  }
  for (const background of ["subtle", "muted", "selected"]) for (const text of ["foreground", "muted-foreground", "tertiary-foreground", "accent"]) assert.ok(contrast(colors[text],colors[background]) >= 4.5, theme + " " + text + " on " + background);
}
console.log("ok - Light/dark text and primary buttons meet 4.5:1 contrast");

import { createContext, useContext } from "react";
import type { Language } from "./copy";

export const UiLanguage = createContext<Language>("zh");
const zh = {
  workspace: "工作台", goal: "目标与计划", chat: "对话", details: "详情", close: "关闭",
  navigation: "导航", showLeft: "显示导航", hideLeft: "收起导航", showRight: "显示详情", hideRight: "收起详情",
  read: "阅读", edit: "编辑", save: "保存", saving: "保存中…", saved: "已保存", unsaved: "未保存",
  copy: "复制原文", copied: "已复制", copyFailed: "复制失败，请重试", code: "代码", image: "图片未自动加载",
  latest: "回到最新", context: "任务上下文", evidence: "关联证据", runtime: "运行详情",
  currentModel: "当前对话模型", newModel: "新对话默认模型", defaultModel: "使用默认模型",
  models: "模型设置", prompts: "提示词设置", rename: "重命名", archive: "归档对话", restore: "恢复对话",
  more: "对话操作", newChat: "新建对话", selectAgent: "选择智能体", attach: "预览并关联当前对话",
  noContext: "未附带任务上下文", reviewMaterials: "附带已选审查材料", detach: "停止附带上下文",
  contextReady: "后续消息附带此版本", contextStale: "任务版本已更新，请重新预览后发送。",
  contextSelect: "选择任务与对话后可预览上下文", budget: "合并预算（含消息）", raw: "查看原始内容",
  pending: "准备中", running: "正在回复", waiting: "等待中", completed: "已完成", failed: "失败",
  canceled: "已停止", interrupted: "已中断", idle: "可以开始对话", refreshing: "正在保存回复…",
  modelEmpty: "配置模型后开始对话", chatEmpty: "从这个任务的目标开始", chatHint: "描述你想解决的问题，或选择任务上下文作为参考。",
  reviewResources: "审查资料与上下文", plan: "提交计划", diff: "Diff", repository: "全仓库", noDocument: "还没有内容", editDocument: "编写文档",
  documents: "文档", metadata: "任务详情", commitBoundary: "仅准备提交", planChecks: "建议验证（未执行）",
  provider: "连接", permissions: "权限", directory: "工作目录", process: "运行状态",
  notReported: "未上报", usage: "用量", partialUsage: "部分或未上报", input: "输入", output: "输出", total: "总量",
  cacheRead: "缓存读取", cacheWrite: "缓存写入", reasoning: "推理", calls: "调用", reported: "已上报调用",
  archived: "已归档", cancel: "取消", format: "格式", active: "当前", showAll: "全部对话",
};
const en: Record<keyof typeof zh, string> = {
  workspace: "Workbench", goal: "Goal & Plan", chat: "Chat", details: "Details", close: "Close",
  navigation: "Navigation", showLeft: "Show navigation", hideLeft: "Hide navigation", showRight: "Show details", hideRight: "Hide details",
  read: "Read", edit: "Edit", save: "Save", saving: "Saving…", saved: "Saved", unsaved: "Unsaved",
  copy: "Copy source", copied: "Copied", copyFailed: "Copy failed. Retry.", code: "Code", image: "Image not loaded automatically",
  latest: "Back to latest", context: "Task context", evidence: "Linked evidence", runtime: "Run details",
  currentModel: "Current conversation model", newModel: "New conversation model", defaultModel: "Use default model",
  models: "Model settings", prompts: "Prompt settings", rename: "Rename", archive: "Archive conversation", restore: "Restore conversation",
  more: "Conversation actions", newChat: "New conversation", selectAgent: "Select agent", attach: "Preview & link this conversation",
  noContext: "Task context not included", reviewMaterials: "Include selected review evidence", detach: "Stop including context",
  contextReady: "Following messages include this revision", contextStale: "Task changed. Preview the updated context before sending.",
  contextSelect: "Select a task and conversation to preview context", budget: "Combined budget (including message)", raw: "View source",
  pending: "Preparing", running: "Responding", waiting: "Waiting", completed: "Completed", failed: "Failed",
  canceled: "Stopped", interrupted: "Interrupted", idle: "Ready to chat", refreshing: "Saving response…",
  modelEmpty: "Configure a model to start", chatEmpty: "Start with your task's goal", chatHint: "Describe the problem, or include task context for reference.",
  reviewResources: "Review sources & context", plan: "Commit plan", diff: "Diff", repository: "Repository scope", noDocument: "No content yet", editDocument: "Write document",
  documents: "Documents", metadata: "Task details", commitBoundary: "Commit preparation only", planChecks: "Suggested checks (not executed)",
  provider: "Connection", permissions: "Permissions", directory: "Working directory", process: "Process status",
  notReported: "Not reported", usage: "Usage", partialUsage: "Partial or unreported", input: "Input", output: "Output", total: "Total",
  cacheRead: "Cache read", cacheWrite: "Cache write", reasoning: "Reasoning", calls: "Calls", reported: "Reported calls",
  archived: "Archived", cancel: "Cancel", format: "Format", active: "Current", showAll: "All conversations",
};
export function visualCopy(language: Language) { return language === "zh" ? zh : en; }
export function useVisualCopy() { return visualCopy(useContext(UiLanguage)); }

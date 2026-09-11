# DSH Lite 智能体对话集成方案

日期：2026-09-10。用户以“go”批准本方案；已按该范围实施。使用方式见 `docs/dsh-agent-workbench.md`，验收证据见 `.trellis/tasks/09-10-dsh-agent-integration/check.md`。

用户希望将 DSH Lite 接入 StrikerCommit 的智能体对话。已确认的工作台原则继续适用：Task 为主线，提交只准备计划与复制命令。本稿暂按“保留工作台原生界面，接入 DSH 能力”设计。

## 来源与当前差异

用户给出的 `E:/projects/dsh/_lite` 不存在。本机对应仓库为 `E:/projects/dsh_lite`，main，HEAD `596ab22`，当前只有无关 `pelican-ride.html` 未跟踪。已检查当前源码和已安装 DSH `0.1.2-rc.1`，未读取或复制其 `.env`、密钥和用户会话。

目标 StrikerCommit 位于 `E:/projects/StrikerCommit`，lomoyun，HEAD `6177425`，包含已完成的 TLL 集成及其他未提交开发工作。后续按当前工作区增量集成，不覆盖既有改动。

| 能力 | DSH Lite 当前实现 | 工作台集成方式 |
| --- | --- | --- |
| 对话引擎 | Cordis 中直接创建 / 恢复 DSH Agent，使用发布包 | 作为新建内置对话的默认运行引擎；保留现有 UI 与 Task 入口 |
| 模型配置 | 多连接、多模型、目录获取、默认模型、逐模型输出上限 | 原生模型设置面板；连接配置和密钥继续由 DSH 服务管理 |
| 提示词 | 默认、角色描述、完整 system 覆盖、预览 | 原生提示词设置；新会话采样，已有会话固定原快照 |
| 会话恢复 | 原生日志、原 Session ID、实际 system 和模型选项 | 与工作台 Conversation 稳定关联；重启后恢复同一会话 |
| 用量 | 最终 assistant/message 上报的输入、输出、缓存、推理和总量 | 单轮与会话累计；缺失显示未提供，避免流式事件重复累计 |
| 项目 / 会话管理 | 默认工作区、项目归属、重命名、移动、归档 / 恢复 | 仓库对应项目，Task 对应交付目标，会话通过显式关联归入 Task |
| Task 上下文 | DSH Lite 不理解 TLL Task | 保留当前预览、版本校验、明确证据选择和 32 KiB 合并预算 |
| 审查工具 | Lite 禁用了代码编辑、文件和 shell 工具 | 通过桌面适配插件保留工作台现有五类只读工具和 Rust 范围校验 |

DSH Lite 网页目前非流式，一次只处理一个请求，默认三分钟超时。网页 `/api/chat` 限制 8,000 字、请求体 32 KiB，且 CSP 禁止被 iframe 嵌入。原生集成需要专用运行适配，不能直接把网页 API 当成现有 Agent 协议。

## 产品范围

1. 智能体页延续工作台布局：会话列表、对话内容、上下文与运行状态；增加模型选择、模型设置、提示词设置、单轮及累计用量。
2. 新 DSH 会话在创建时固定模型、输出上限与实际提示词；新设置影响新会话。缺失原配置时提示只读原因，不自动改用另一模型。
3. 会话重命名与归档 / 恢复接入工作台；归档不删除日志。DSH 项目不作为另一套 Task，也不能决定文件访问范围。第一期不提供跨仓库移动会话，避免使既有 Task / 证据关联失效。
4. 当前外部 Agent 进程和交接能力继续保留。已有 Conversation、消息、Task 关联及旧内置引擎保持可用；新 DSH 对话采用明确的独立引擎身份，不自动将旧消息改写成 DSH 原生日志。
5. Task 上下文由用户预览后发送，发送前检查版本；超出预算明确报错。模型回复和聊天结束不会自动将 Task 标记完成或执行 Git 提交。
6. 原生适配保留停止操作、超时与失败恢复，并验证 DSH 事件到工作台流式显示的适配。该能力需要实现和实测，不把原网页的整段返回描述为现成流式支持。

## 运行与存储设计

建议路径为 `React → Tauri/Rust → 应用管理的 Node/Cordis 进程 → DSH Agent`。进程按应用需要启动；Rust 持有子进程句柄、请求与运行 ID、取消和退出回收。采用有版本、有限大小的专用消息协议，前端不直接连接用户正在运行的 DSH Lite 服务。

DSH 继续作为发布依赖使用，不复制其内核。将本地 core、model-config、prompt-config、workspace 和 chat service 固定为有来源记录的代码快照，桌面适配另置。可复用模块若需要拆出 HTTP 绑定，应把最小适配差异与原始快照分开记录；不修改源仓库。

运行数据使用应用管理的独立 DSH home；模型连接与凭据属于应用级配置。一个 home 只有一个写入所有者。源仓库的 `.dsh`、`.env`、密钥、历史对话不自动导入，安装包也不依赖源仓库绝对路径。

| 数据 | 权威来源 / 归属 |
| --- | --- |
| Task / PRD / Plan / Trace | 原有 `.tll`，本次不迁移 |
| DSH 对话消息、模型与 system 快照、usage | DSH 原生日志及 workspace 服务 |
| 工作台 Conversation、Run、Handoff、Task 链接 | 现有 SQLite 身份与关系继续保留 |
| Conversation 与 DSH Session / Project 对应关系 | 新增 SQLite 映射迁移，包含运行时身份和规范化仓库路径 |
| 前端消息视图 | 从权威会话生成；若为兼容旧 API 缓存进 SQLite，需保留 DSH 事件 ID 与可重建游标，不形成第二套可编辑历史 |
| 模型连接、提示词、凭据 | DSH settings / credentials；API 不返回明文密钥，SQLite 与浏览器不保存密钥 |

跨 SQLite 与日志不能假设原子事务。运行前持久化稳定映射和请求身份，收到的最终事件按原 ID 幂等处理。重启对账已有事件，未知执行结果先恢复历史，不能自动重新调用模型。新会话首轮失败、成功落日志但映射未更新、取消期间晚到事件均需专项测试。

只读工具调用沿用 Rust `AdwToolRegistry`，由已验证 Conversation / Run 绑定确定仓库、审查会话、Turn 范围。DSH 插件不能根据模型传入路径自行扩大范围。保留 Lite 的写工具禁用策略；桌面 profile 只启用所需服务与明确工具，不直接继承整个 dsh-base 的可选工具与后台能力。

Node 继续复用已固定的 22.20.0 可执行文件。DSH 的动态 Cordis 插件需独立锁定依赖树、复制运行所需文件并保留许可证；不假设可以像 TLL 一样仅用单个 bundle 替代动态包解析。以脱离开发仓库的 Windows 安装包验证依赖完整性。

## 预计修改边界

- `runtime/dsh/`、`vendor/dsh-lite/`、构建脚本：固定来源、桌面 profile、Cordis 适配、依赖与资源打包。
- `src-tauri/src/agent/`、新增 DSH 运行模块：进程生命周期、事件、取消、配置操作、只读工具桥接。
- `src-tauri/src/storage/`：仅新增 DSH 映射 / 投影迁移，原有记录不批量改写。
- `src/types/agentWorkspace.ts`、Rust 对应模型、`src/lib/tauri/`：引擎身份、模型配置、usage、会话恢复与错误契约。
- `src/features/agent/`、必要的 Task 对话适配：原生设置、历史、用量与现有任务关联兼容。
- `package.json`、锁文件、Tauri 资源配置、相关 specs / tests：明确依赖及安装包验收。

不改 Summary / Commit 的独立建议服务，不迁移源 DSH 用户数据，不接入真实 Git 提交，不扩大为插件市场或自动多 Agent 调度。

## 执行顺序与验收

1. 固定来源和依赖，先做独立 home 的 Cordis 启动、发送、事件、取消、退出及离线历史读取验证。
2. 新增映射和引擎路由，验证旧对话不受影响、DSH 重启后续聊、崩溃恢复和 Task 关联。
3. 接入原生模型 / 提示词设置和用量展示，处理无配置、部分保存、revision 冲突与原模型缺失。
4. 接通现有只读工具及 Task 上下文，验证 UTF-8 预算、外部版本变化、跨仓库拒绝和重复事件。
5. 执行 DSH 服务测试、Rust 全量、前端类型 / lint 与现有 Agent / TLL / Review 回归；真实 Tauri 交互及独立安装包验证使用本地模型模拟端点，不消耗真实模型额度。

需要验收的新行为包括：多模型选择与快照、设置后旧会话不变、重启续聊、多窗口隔离、取消后不串流到其他会话、usage 不双计、归档只读、密钥不出现在日志或 UI 返回、模型失败后可恢复且不重复发送。

当前验证仅是源项目基线：2026-09-10 在 `E:/projects/dsh_lite` 执行 `pnpm test`，18 / 18 通过，包括真实 Cordis 加载和本地模拟模型多轮及重启恢复；不是桌面集成验收。日志位于 `E:/projects/StrikerCommit/.tmp/dsh-integration/source-tests.log`。

## 已批准的实施范围

用户已批准新增应用级 DSH 运行数据和 SQLite 映射、调整 Agent IPC 类型、增加独立依赖和安装包资源。第一期保留旧对话与外部 Agent，不自动迁移任何已有 DSH home。

# P1 设计

## Flagship Flow

`Project → Import Codex → ReviewSessionShell → selected Turn/File → deep detail/diff/insight → ReviewCommitPlan → user draft → copied commands`。

## Navigation

继续使用 `ReviewContext` 作为唯一跨视图坐标。所有跳转通过语义动作完成，如 `openSourceTurn`、`openCommitProposal`，组件不得各自维护冲突的 selected ids。恢复坐标必须用已加载 session/turn/file/proposal id 白名单清洗。

## Commit Plan Boundary

新增后端确定性 Commit Plan 服务和 typed Tauri contract。Rust 拥有分组、排除、风险隔离和命令数据的业务规则；TypeScript 将响应映射为展示模型并维护尚未持久化的人工草稿。AI enhancement 是独立可选层，带 `inferred` 证据级别和理由，不修改 base plan。

基础输入：ReviewSession/Turn 归因、ReviewFileDecision、文件角色、Git 状态、Evidence、Risk。输出：plan id/version、proposals、excluded files、reasons、evidence/confidence 和安全的文件参数数据；命令字符串可以由单一边界序列化，避免前后端重复转义。

## Progressive Loading

保留 fast/shell/deep 层级。导航可以选择对象，但只有用户动作或受控预加载触发 deep 请求；错误和重试限定在当前 scope。

## Compatibility

现有 `CommitSuggestion` 暂保留给遗留调用方，但主流程不再把它当作 Commit Plan 真相。P0 legacy 清单禁止新增依赖。

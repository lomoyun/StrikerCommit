# Graph Review Mode Interactions

## 执行前校验

产品实现目标：让图谱支持 Review 模式的“能不能提交”判断。

当前代码和功能是否实现：部分实现。Commit Proposal 和风险信息在 Changes 中，Overview 没有图谱级操作路径。

差多少：缺少 Review mode toolbar、scope indicator、risk/proposal 快速定位。

任务评估：中等风险。图谱应导航和解释，不承载完整 Diff Review。

执行边界：不做 Reuse 发光推荐；不执行 stage/commit/discard。

验收证据：用户能从图谱定位重链、风险文件、对应 Commit Proposal。


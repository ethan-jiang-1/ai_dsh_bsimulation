---
status: 已定性
opened: 2026-12-26
review: agent
reviewed: 2026-12-26
reviewer: agent:lead
review_note: agent:lead 自审：读 7 张推敲中 issue + 05/02 研究；重查 <v7 分支（9 测试文件 10 处）、isSupportedSchemaVersion、response.json 12 处、死 API 引用面、settings 锁与 DTO 不可赋值；结论 7→3，不改卡/代码。openspec:check + verify:fast PASS。
---

# shape-issue-consolidation-audit：7 张推敲中 issue 如何压成尽量少、且不违背 capability / review 边界的 issue 结构？哪些「死代码/死分支」说法经复查不成立、哪些改动会破坏 v7..v14 兼容？

> 问题：7 张推敲中 issue 如何压成尽量少、且不违背 capability / review 边界的 issue 结构？哪些「死代码/死分支」说法经复查不成立、哪些改动会破坏 v7..v14 兼容？
> 消费者：用户委托（2026-12-26）
> 产出的卡：[2026-12-27-shape-runtime-contracts](../../_archive/issues/2026-12-27-shape-runtime-contracts.md)、[2026-12-27-shape-agent-delivery](../../issues/2026-12-27-shape-agent-delivery.md)、[2026-12-27-shape-evidence-harness](../../_archive/issues/2026-12-27-shape-evidence-harness.md)（owner 2026-12-27 批准 7→3 并合并）
> 结论：7 → 3：`shape-runtime-contracts`（W1A+W1B+shell seam）、`shape-agent-delivery`（W3A+W3B）、`shape-evidence-harness`（W2+W4）是最小合理值；不能压到 1–2。复查撤回三条旧断语：<v7 分支并非不可达（9 个测试文件、10 处仍设 v1..v6，含 M11 变异体杀手）；`isSupportedSchemaVersion('abc')` 不可达且 true 是 intended；`.json() as` 现 12 处不是 14。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [shape-issue-consolidation-audit.md](shape-issue-consolidation-audit.md) | 主报告：7 张卡现状、3 张 spine 的覆盖与理由、为什么不是 1–2、三条要撤回的断言、4 个高风险点与 promote 顺序 | 2026-12-26 |
| [2026-12-26-compat-recheck-ledger.md](2026-12-26-compat-recheck-ledger.md) | 证据台账：<v7 测试/阈值清单、isSupportedSchemaVersion 路径、12 处 response.json、死 API 引用面、settings 锁与 DTO 不可赋值证据 | 2026-12-26 |
| [2026-12-27-shape-runtime-contracts-design.md](2026-12-27-shape-runtime-contracts-design.md) | Design A：4 个 change 的边界/决定/验收（cockpit-contract-truth、state-truthful-types、write-path-atomicity、shell-touch-seam） | 2026-12-27 |
| [2026-12-27-shape-agent-delivery-design.md](2026-12-27-shape-agent-delivery-design.md) | Design B：3 个 change 的边界/决定/验收（agent-projection-levers、agent-surface-budget、subagent-receipts-and-h1-guard） | 2026-12-27 |
| [2026-12-27-shape-evidence-harness-design.md](2026-12-27-shape-evidence-harness-design.md) | Design C：4 个 repo-side change 的边界/决定/验收 | 2026-12-27 |

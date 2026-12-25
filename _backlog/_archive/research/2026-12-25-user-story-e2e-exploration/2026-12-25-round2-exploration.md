---
topic: e2e-quality
intent: 第二轮探索（旧研究未执行的 J20–J26 面）的经过与负结果：archive/restore/export/import、adopt、rerun、publish 拒绝、doctor
---

# 第二轮探索（2026-12-25，J20–J26 未跑面）

环境同第一轮：sandbox GUI / Chrome 或 `bsim` CLI（`DSH_HOME=runtime/workspaces/e2e-sandbox/home`），
工作副本在 `runtime/story-2026-12-25/round2/`。

## 前置：pack 身份漂移

第一轮修完 BUG-1200（`viewer-lock.ts`）后 pack 身份 digest 变了（version 仍 0.7.3）。所有旧 fixture 的
`agent_pack` 与新 digest 不匹配 → `bsim check` 先报 `agent pack mismatch`。对 round2 副本先 `bsim accept-pack`
再继续。这条观察促成了本轮落地的 `fixture-freshness` 守卫（见 issue `2026-12-25-e2e-exploration-measurement`）。

## 走过什么

| 面 | 动作 | 结果 |
|---|---|---|
| archive → restore | `bsim archive case-story-quick-closed --yes` → `.archive/<name>__<ts>` + `.json` sidecar → `bsim restore <dir>` | state 与原副本一致；`logs/checks.md` 追加 archive/restore 审计行；`.archive` 清理干净。**无缺陷** |
| export → import | `bsim export --out export.tar` → `bsim import export.tar case-imported` | 文件一致（仅空目录 `research` 未带过、state 增 `migrated_from`）；import 非空目标拒绝、export 目标已存在拒绝（无 --force）、restore 非 archive 拒绝。**无缺陷** |
| adopt | `bsim adopt <src> --workspace <ws>`；不带 `--slug` 时源目录名非 `case-` 被拒绝；带 `--slug adopted-one` | 目标 `runs/case-adopted-one`，state.run_id 不变（`list` 标 `renamed:true`）；gate 输出与原件一致。**无缺陷** |
| rerun | reviewed decision 副本 `bsim rerun --reason ...` | phase=basis、iteration=1、`history/iter-0`、active_decision=null。**无缺陷** |
| publish（失败态） | closed quick 副本 `bsim publish`（无 session_id） | 拒绝：`cannot publish: session_id not linked`。**无缺陷** |
| doctor | `bsim doctor --home <sandbox> --workspace round2/ws --no-port` | PASS。**无缺陷** |

## 结论

这一轮**没有新 bug**。J20–J26 里的这些面在 CLI 层走下来是干净的；真正有问题的仍是第一轮命中的
resume 流程（BUG-1200 已修，BUG-1201 修就绪）。剩下未走的面：多 run workspace 的 UI 会话绑定、
HITL 回答/egress/receipt、setup/clean 的坏输入、刷新/并发（需要 UI 或构造 session）。

下一轮如果要继续，优先「多 run workspace 的 UI 会话绑定」与「HITL」——它们最可能还有客户端/宿主边界缺陷。

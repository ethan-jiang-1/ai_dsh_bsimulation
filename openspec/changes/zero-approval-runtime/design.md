# Design

## Context

- DSH plugin plane: deterministic software plane（gate / probe 断言 / 文档载体）；不触碰 model-visible 面的现有文案（pack 载体当前零命中，约束是防未来漂移）。
- Checked rejected: `platform` 域 13 条 Active R 排查（`openspec:new` 输出）——R-001（vendor 只读，本 change 不触 vendor）、R-013（profile patch 归 DSH，不触）、R-059（`~/.dsh`/3080/profile 禁写，被 policy 引用强化）；`run` 域 R-029（产品内研究审批——policy 已划清其与 host 卡片的边界，不冲突）。无被重开的路线。
- 传感器现状：pack `src/lib/session-log.ts` 已统计 permission 事件（`/approval|permission/` → `counts.permissions`），`trace.ts` 已打印；e2e turn probe 已在用 `summarizeSessionLog` 出 summary——动态断言是给现有传感器加断言，不是新机制。

## Goals / Non-Goals

- Goals: 铁律升为 CHARTER 不变量（单一家庭）；边界与阀门进 policy；静态面进 `pnpm verify` 且能红；动态面挂在真实启动 + 一回合的 probe 上；host-boundary spec 承接可观察行为。
- Non-Goals: 动态断言升 blocking gate；新增 R-NNN；改 vendor；改产品 HITL 面；给 dev 机器的 `danger-full-access` 工件翻案（保持 P6 dev-only）。

## Decisions

1. **单一家庭 + 路由**：铁律的家是 CHARTER §17（invariant/owner/detector/anti-pattern 四件套）；policy 承载阀门口径与豁免；AGENTS.md 行只路由不复述（CHARTER §8）；dev-environment.md 只保留操作面并挂指针。
2. **静态 gate = token 扫描**：`checks/gates/zero-approval.ts` 扫 `packages/bizsim-pack/**`（除 `lib/`、`node_modules`、`CHANGELOG.md`）+ `_dist/安装手册.md`，违禁 token = `plugin_manager` / `danger-full-access` / `auto-approval` / `--permission-mode`。起点绿（基线零命中，落地前已核），红例在 `tests/checks/gates/zero-approval.test.ts`，登记 `checks/quality/gate-red-proofs.json`。放进 `GATE_LIST` 且不进 `COMMIT_SKIP_GATES`（扫描便宜，提交即拦）。
3. **动态断言挂在 e2e turn probe**：`probes/e2e/session.ts` 的 `TurnSessionSummary` 增加 `permissions`（复用 `counts.permissions`），成功判定前断言为 0，违规信息带 CHARTER §17 指称；`report.json` 即报告工件（CHARTER §5：失败留工件）。这是"真实启动 + 最小运行"的最低真实台阶；不动 release smoke（keyless 启动无会话可数）。
4. **阀门四条款**：对话内问（双语、讲因后果）、点名情形、留痕代谢、永不设计化——写进 policy 与 CHARTER 反模式；用户授权原话记入 proposal Approval。
5. **红色证明双向对账**：新 gate 同时登记 `gate-red-proofs.json` 与 `checks/README.md` gate 清单（两处都是 `GATE_LIST` 枚举对账，漏一即红）。

## Alternatives

- 只写 policy 不进 CHARTER：拒——铁律需要 invariant + detector 地位，CHARTER 才是不变量索引。
- 只改 AGENTS.md 规则：拒——无 detector、无 admission，靠人记必再撞（开发期已多次撞到）。
- 动态断言塞进 release profile-smoke：拒——keyless 冒烟不产生会话事件，数不出 permission 事件；留给 e2e turn probe（dev face），release face 待 smoke 具备会话时再挂。
- 升 `rejected/platform.md` R-NNN：暂不——admission 的 trap test 尚未有重提实证，先由 policy anti-pattern 承载（卡内未决 4 已决）。
- Promote to openspec/rejected/: no (anti-pattern 由 policy 承载，理由见上)

## Risks / Trade-offs

- token 扫描是文本面：未来合法语境（如文档转述禁令本身）会误报——豁免必须在 policy「Detection」层记录，不许静默加 allowlist。
- 动态断言只在 dev probe face（需 Chrome + model），CI 不跑——逃逸率数据攒够前不承诺 blocking。
- 阀门可能被滥用为通配：四条款 + 留痕代谢 + 反模式行三重约束；复审时检查每次"极端情况"是否留痕。

## Migration Plan

none: 纯增量，无既有 run/profile/spec 身份移动。

## Open Questions

none: 卡内四个未决已由 owner 决议（见 proposal What Changes「明确不做」与卡「未决问题」）。

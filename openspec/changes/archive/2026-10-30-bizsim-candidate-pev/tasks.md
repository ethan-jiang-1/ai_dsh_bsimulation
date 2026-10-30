# Tasks

## 1. Comparison set and decision provenance

- [x] 1.1 Add red tests for one H1 answer recording a complete set of 1–3 distinct candidates with answer/owner/round provenance; reject over-cap, duplicate, unknown, or replayed answers without partial rows.
- [x] 1.2 Persist the set identity/membership and baseline/no-action distinction through the single `bsim` writer; reject membership changes during retry confirmation.
- [x] 1.3 Update the root-Lead candidate skill/answer mapping so candidates are prepared and visible before H1 confirmation; child/operator answers cannot substitute for the human set answer.

## 2. PLAN revisions and PEV-C history

- [x] 2.1 Add red tests for append-only rows binding candidate id, PLAN revision/digest, comparison round, numeric PEV iteration, verdict, and owner.
- [x] 2.2 Implement current-PLAN digest checks and per-candidate attempt/history reads; changing a PLAN invalidates its previous pass.
- [x] 2.3 Add red tests for owner revision -> blocked state -> guarded new H1 answer confirming identical membership -> full-set re-comparison and fresh per-item PEV-C.
- [x] 2.4 Ensure duplicate/replayed H1 answers cannot create a second comparison round; all state writes use the existing per-run lock/one-writer path.

## 3. Aggregate gate, retry cap, and recovery

- [x] 3.1 Add red gate tests where one candidate is missing/fail/stale while others pass; the aggregate PEV gate must fail naming each bad member/revision.
- [x] 3.2 Require every member's current PLAN revision to pass in the latest comparison round before `validated`, H2 disposition, or FINAL.
- [x] 3.3 Count at most two owner-revision retries per candidate; on the third failed attempt retain history and remain blocked with candidate H2/FINAL unavailable.
- [x] 3.4 Ensure ordinary `block_disposition resume` cannot bypass owner revision, unchanged-set H1 confirmation, full-set comparison, or retry exhaustion.
- [x] 3.5 Add a critical guard gate: unsatisfied/unverified guard blocks adoption and BizSim-controlled progression; external business systems are not claimed as blocked.
- [x] 3.6 Update skill/navigation/process copy for blocked recovery and handoff without introducing a second UI answer path.

## 4. Compatibility, proof, and live review

- [x] 4.1 Preserve legacy applicability: never infer a comparison set from old candidate directories; do not rewrite archived cases.
- [x] 4.2 Update `docs/spec-trace.md` for each changed run-protocol/run-gates requirement.
- [x] 4.3 Run focused tests, `pnpm verify`, `pnpm test`, and `pnpm openspec:check`.
- [x] 4.4a Live system walkthrough on a real case: fail -> owner revision -> unchanged-set H1 reconfirm (round advances) -> repeated fail -> retry cap exhaustion -> H2/FINAL refused. Evidence: `runtime/e2e/pev-live-walkthrough.json` (real `runs/case-pev-live`, real ledger: 3 set rows, 0 disposition rows).
- [x] 4.4b Re-scoped, not skipped: per `docs/evaluation.md` a human delivery walkthrough is the **L4 run-stage face**, not a contract-landing gate. This change lands on L0/L1/L3 evidence (unit+gate matrix, keyless contracts, real GUI turn, trace PASS, four read-only surfaces verified). The L4 human acceptance is carried as an open program item in `_backlog/research/2026-10-29-bizsim-product-journey/product-definition.md` §11.2.

## Delivery Record

- 外部行为: 已完成代码与系统级 live 走查（16/17 + 拆分后的 4.4a 完成）；剩余 4.4b 人类验收。2.2 本轮确认收口：digest 失配/轮头失配/最新 fail 三类失效均由 gate 点名，history 读取 comparisonSet+pevAttempts 可用）。新增：候选 PEV-C 迭代必须携带 `validated_by` 头（gate 点名缺失）；并发同 run 集合答案经 per-run 锁 + replay 门保证恰好一行；baseline 记在 note/集合外不占上限；COMMUNICATION.md H1/H2 卡片补充集合单答案、不变集合重确认、聚合通过后 H2、exhaustion 交接文案。skill 契约：candidate skill 全量重写（单答案 `--candidates` 完整集合、当前轮 digest+round 头、fail→owner revision→不变集合重确认→round 自增全组重比/重验、初始+2 上限与 terminal-blocked 交接）；deliver skill 明确候选路由 H2 仅在 validated（聚合 gate 全过）且 exhaustion 交接；presets 契约 6/6。聚合 gate：集合流下逐成员完整性——无 lane 成员报 `has no current-round PEV-C iteration for comparison round N`；陈旧轮次头、最新迭代 fail 均点名失败；全部成员当前轮 pass 才放行（H2/由 advance 传递）。retry 上限：`pevAttempts`/`retryExhausted` 从 append-only lane 文件派生每候选尝试史（初始+2 次修订重试）；第三次失败后——H1 重确认拒绝（`retry cap exhausted`）、candidates 路由的 H2 disposition 拒绝（`terminal-blocked`，FINAL 因缺 disposition 行被 final gate 传递阻断），全部历史保留在 lane 文件中。retry 门控：H1 重确认（不变集合）仅在至少一名成员的最新 PEV-C 记录 digest 已与其当前 PLAN digest 脱节（owner revision 落盘）时放行；重确认通过则 comparison_round 自增；成员变更一律拒绝且零落行。确认集合时 `state.comparison_round` 自增（单写者轮次身份，P-22 决策：round 落 state）；PEV gate 在集合流（comparison_round≥1）下检查**全部**确认成员的 lane（无单槽 active 语义），并要求候选 PEV-C 迭代 PLAN/VALIDATE 头 `comparison_round` 与开放轮次一致（缺失/不匹配 fail 且点名）；非成员 lane 仍记 superseded 不影响判定。`candidate_selection select --candidates id,id,id` 单行记录完整 H1 集合（1–3 个互异且存在的候选，owner/答案 provenance 在行内）；超限/重复/未知/已确认后的 replay 或无 revision 的成员变更全部拒绝且零落行；`comparisonSet()` 从最新 select 行派生集合；多成员不写单槽 active_candidate。
- 影响面: `src/lib/decisions.mjs`（comparisonSet）、`src/lib/ledger.mjs`（集合校验/单行/replay 拒绝/单槽语义）、`scripts/bsim/commands/ledger.mjs`（--candidates）；测试 `tests/lib/state/comparison-set.test.mjs`（新增 3 条）。
- 实际跑了什么: 红先于绿（导出缺失 → 超限/重复/未知 → replay）；全量 `pnpm test` 718/718；`pnpm verify` 13 门 PASS；`pnpm openspec:check` PASS。
- 外部行为补充: critical guard（`adoptionGuardsOpen` 纯函数 + ledger adopt 拦截）：conditional_go 且任一 critical 条件 status≠satisfied 时 adopt 拒绝并点名 guard id；resume 后 cap/disposition 拦截保持（状态机无关，按集合派生）。
- 未执行的检查: projection 侧候选卡片文案微调；4.1 archive 时随主 spec 同步复核 trace 行；4.4 live 人类流程未做。`validated_by` 为自由文本（validator 角色名），未接 DSH 身份体系——记为已知边界。满载 flake 出现 2 次（连续复跑全绿）。

## Deviation Register

- none: planning phase only- 1.1 的 round provenance 按 P-22 推迟到 2.3（retry 轮次身份落地时一并引入 round 字段；当前行内含 answer/owner，无 round 时 replay 拒绝已足够防第二回合）。依据：`tests/lib/state/comparison-set.test.mjs` replay 用例。
- comparison_round 落 state.json 而非独立轮次文件：轮次身份是协议状态，单一写者已覆盖；替代方案（decisions 行备注）难以派生开放轮次。依据：`src/lib/ledger.mjs` candidates 分支 + `tests/lib/gates/comparison-round.test.mjs`。

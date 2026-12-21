# Proposal: 2026-12-21-round2-case-truth-hardening

## Why

Round 2 动态猎虫在 2026-12-21 新报 33 张卡：BUG-859..891（28 P0/P1 + 5 P2）。用户明确要求把 OpenSpec change 的数量压到最少（每个 change 成本很高），因此 33 张卡作为一个 cluster 进入本 change，共享契约是：

> **case truth 必须 bounded、contained、single-owned 且 fail closed**：每个 gate 读 hostile artifact 都返回 contained data；每个 untrusted 解析器不越预算；每个 writer 的输出能过自己的 reader；每个派生视图等于权威谓词；每个状态序列原子提交。

33 张卡不是同一个窄规则，而是这个不变量的 8 个 owner 子族（design.md 的 Bug cluster 表逐卡列出触发、症状、永久回归）：

- **gate 读取 totality**（866, 867, 868, 869, 886, 887, 888）：hostile shape 下 gate 抛错、`gate crashed:`、泄漏 errno/绝对路径、unreadable 误报 missing。
- **有界解析**（860, 861, 862, 863, 864）：zstd 聚合预算、PDF bfrange/对象扫描、OOXML 闭合标签、tail 窗口误伤合法帧。
- **路径与容器 containment**（859, 865）：caseFiles.read 词法读路径、tar 完整大小写折叠。
- **状态/证据序列**（874, 877, 878, 879）：takeover journal 回滚、rerun watermark 跨 session、rerun invalidation 事务、reviewed H2 后切路由。
- **投影/谓词一致**（873, 875, 876, 883）：detail=process 路径泄漏、research approved 漂移、publish.verified 任意 receipt、v8 gate 列表。
- **写者→读者 roundtrip**（881, 882, 884, 885）：research record 反引号、前导空白 heading 问题、brief pending label、closed Gate 行。
- **CLI / 工具链**（870, 871, 872, 889, 890）：setup 残留、archive 早退、pre-push rename、未知命令 --help、feedback/block pack guard。
- **shell guard**（880, 891）：ANSI-C quoting `$'...'` 与反斜杠+换行 line continuation 绕过写边界。

## 可观察断言

- 入口: `bsim check` / `bsim init` / `bsim rerun` / `bsim session --takeover` / `bsim publish` / `bsim setup` / `bsim feedback` / `bsim block`；cockpit `/bizsim/projection?detail=process`；host bash tool guard；`pnpm openspec:archive`；pre-push router。
- 看到: 33 张卡的永久回归（design.md Bug cluster 表）在修复后全部通过；`runGate`/direct gate 在 hostile shape 下只返回 contained data（无 throw、无 `gate crashed:`、无 errno/绝对路径）；解析器在预算内；writer→reader 与 projection↔谓词一致；失败的命令不留下已提交状态。
- 反例: 回退任一卡的最小修复 hunk → 该卡的永久回归必须变红（`pnpm backlog:prove-red <card>` 逐卡 RED→GREEN）。

## What Changes

按 owner 文件分组（细节见 design.md 的 Decisions 与 Bug cluster 表）：

- **read/containment**（859, 867, 888）：`caseFiles.read` 用 canonical target；`finalFile` 把 EACCES 分类为 contained 错误；`exists` 区分 missing 与 unreadable。
- **parser budgets**（860-865）：zstd 跨帧聚合预算；PDF bfrange 索引/对象扫描线性化；OOXML 闭合标签线性扫描；tail 窗口不丢合法大帧；tar 碰撞用完整 case-fold。
- **gate totality**（866, 868, 869, 886, 887, 885）：structure 的 basisDigest 错误分类；8 个 direct gate 包成数据返回；legacy v9 agent_pack wrong-type 防御；`runGates` 默认参数；深嵌套 DECISION.json；closed Gate 行重新派生。
- **state/evidence**（874, 877, 878, 879）：takeover 回滚 journal；watermark 跨 session fail-closed；rerun invalidation 并入事务；H2 之后的路由/比较集重新校验。
- **projection**（873, 875, 876, 883）：process detail 相对路径；research approved 用 `researchApprovalOf`；publish verified 用真实 FINAL receipt；phaseGates 传 schema version。
- **roundtrip**（881, 882, 884, 885）：research `escapeMdCell` 处理 backtick/反斜杠；init 拒前导空白 heading 问题；brief placeholder 谓词与 writer 对齐；closed Gate 行。
- **CLI/tooling**（870, 871, 872, 889, 890）：setup 创建 workspace 的回滚；archive-change 先验证 change id；pre-push rename 展开旧+新路径；未知命令的 --help 优先级；feedback/block 接 assertAgentPack。
- **shell guard**（880, 891）：解析 bash ANSI-C quoting 与反斜杠+换行 line continuation 后，写边界/角色守卫按真实 bash 语义判断。
- 明确不做：不改 `vendor/dsh`；不新增 spec 条款（全部 `x-conforms-to` 既有 requirement）；不做 drive-by 重构；不重开已归档 Round 1 卡。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/read.ts`, `session-log.ts`, `ingest-pdf.ts`, `ingest-ooxml.ts`, `case-tar.ts`, `case-export.ts`, `digest.ts`, `state.ts`, `pack-id.ts`, `check.ts`, `brief-core.ts`, `research.ts`, `init.ts`, `decisions.ts`, `publish.ts`, `present-receipt.ts`, `gates/{structure,record,basis,scenario,panel,pev,trace,plan,brief,final}.ts`, `cockpit/{process,projection,projection-enrichment}.ts`, `host/workspace.ts`, `lib/shell.ts`, `hitl/egress.ts`, `hitl/role-guard.ts`, `scripts/bsim/{cli-main.ts,commands/{setup,rerun,ledger}.ts}`, `tools/openspec/archive-change.ts`, `tools/dev/pre-push.ts`
- Compatibility: 不改 API 形状；错误文案/投影诊断更准确；v8 投影 gate 列表与 `phaseGates` 对齐；hostile 输入返回数据而非抛错。
- Acceptance: 33 条永久回归（design.md Bug cluster 表）；`pnpm test:spec`、`pnpm test:e2e`、`pnpm test:checks`、`pnpm verify`、`pnpm verify:closeout` 全绿；33 张卡各自 `prove-red` RED→GREEN。

## Decomposition

- source_issue: `BUG-859-casefiles-read-lexical-symlink-escape`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-860-zstd-multiframe-total-budget`, `BUG-861-pdf-bfrange-lazy-quadratic`, `BUG-862-pdf-object-scan-quadratic`, `BUG-863-ooxml-unclosed-text-quadratic`, `BUG-864-session-tail-frame-over-window`, `BUG-865-tar-unicode-casefold-collision`, `BUG-866-structure-gate-basis-source-crash`, `BUG-867-deliverables-eacces-path-leak`, `BUG-868-direct-gates-throw-hostile-artifacts`, `BUG-869-legacy-v9-agentpack-type-crash`, `BUG-870-setup-create-workspace-leftover`, `BUG-871-openspec-archive-unknown-change-archived-card`, `BUG-872-prepush-rename-destination-only`, `BUG-873-process-detail-absolute-path-leak`, `BUG-874-takeover-journal-rollback-incomplete`, `BUG-875-projection-research-approved-drift`, `BUG-876-projection-publish-verified-any-receipt`, `BUG-877-session-takeover-drops-rerun-watermark`, `BUG-878-rerun-invalidation-not-transactional`, `BUG-879-route-switch-after-reviewed-h2`, `BUG-880-ansi-c-quoting-shell-guard-bypass`, `BUG-881-research-record-backtick-sources-g11`, `BUG-882-question-leading-whitespace-heading-g8`, `BUG-883-projection-v8-brief-gate`, `BUG-884-brief-pending-option-label-roundtrip`, `BUG-885-closed-gate-line-edit-unchecked`, `BUG-886-rungates-plural-throws-hostile-artifact`, `BUG-887-deep-nested-decision-json-gate-crash`, `BUG-888-unreadable-parent-dir-reported-missing`, `BUG-889-unknown-command-help-exits-zero`, `BUG-890-feedback-block-skip-agentpack-assert`, `BUG-891-bash-line-continuation-write-fence-bypass`
- why_this_many: user 明确要求把 change 数压到最少（每个 change 成本高）；33 张卡共享「case truth bounded / contained / single-owned / fail closed」这个不变量及其 8 个 owner 子族，一个 landing 覆盖全部。
- not_split_because: 同一 Round 2 猎虫 wave、同一 case-truth 不变量与同一组测试资产；拆成 8 个 change 会把 proposal/design/tasks/review/archive 成本乘 8，与用户要求相反。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/read.ts`
- seam: gate
- bounded question: 33 张卡各自的 hostile input / sequence / roundtrip 是否都回到「bounded、contained、single-owned、fail closed」的 case truth？
- adjacent contracts: `openspec/specs/run/gates/spec.md`, `run/lifecycle/spec.md`, `run/evidence/spec.md`, `run/protocol/spec.md`, `cockpit/projection/spec.md`, `artifacts/decision-brief/spec.md`, `artifacts/basis/spec.md`, `platform/deployment/spec.md`, `platform/host-boundary/spec.md`, `run/legacy/spec.md`
- evidence seam: `tests/lib/gates/hostile-artifact-matrix.spec.ts`; 各 WP 的 round2-* 测试
- not in scope: `vendor/dsh`；新 spec 条款；Round 1 已归档卡；drive-by refactor
- triggered policies: `openspec/rejected/run.md` R-019, R-020, R-021, R-022 (checked; no route revived)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/read.ts`
- discovery entry: `tests/lib/gates/hostile-artifact-matrix.spec.ts`
- earliest capture layer: `tests/lib/gates/hostile-artifact-matrix.spec.ts`

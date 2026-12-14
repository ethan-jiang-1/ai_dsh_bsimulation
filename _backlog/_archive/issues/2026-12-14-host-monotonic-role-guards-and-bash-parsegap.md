---
status: 已结
opened: 2026-12-14
type: Feature
review: agent
reviewed: 2026-12-14
reviewer: subagent:p1-rev
review_note: Re-audit PASS (subagent:p1-rev). AC1: tests/hitl/bash-differential.e2e.ts (initial 12 FN / 4 FP RED -> 40 samples 0/0 GREEN); AC2: tests/lib/host/host-role-guards.spec.ts (prepend bypass, unconditional subagent fail-closed, glob/grep blind-read, sessionless panelist, reviewed+H2 & PEV-A/PEV-C parity); AC3: migrated 5 host/HITL suites + docs/architecture/traces-and-feedback.md + pnpm build:pack && pnpm verify --strict-warnings (32/32) && pnpm test:spec (145/1499) && pnpm test:checks (101/835).
---

# Issue: Host monotonic 5-role ctx.tools.guard() and Bash ParseGap differential closure

> 来源研究：[single-agent-harness-borrowing](../../research/2026-12-14-single-agent-harness-borrowing/README.md)（实证矩阵：[empirical-experiments-and-action-matrix.md](../../research/2026-12-14-single-agent-harness-borrowing/empirical-experiments-and-action-matrix.md)）

## 问题与期望结果

### 问题

1. **`tools/pre-execute` 可覆写 + 全 5 角色能力隔离停留在提示词层**：当前 `packages/bizsim-pack/src/index.ts` 把 `answersWriteDecision`/`shellEgressDecision`/`webEgressDecision` 挂在 `ctx.on('tools/pre-execute', ...)`，一旦同级插件用 `{ prepend: true }` 返回 `{ kind: 'allow' }` 即可 100% 绕过（Exp 2A）。同时，虽然 `analyst`/`critic`/`panelist`/`validator` 均不挂载 `tool-bash`（仅挂 `tool-fs` 与 `tool-skill`），宿主却未用 `ctx.tools.guard()` 对 `tool-fs` / `present` / `bash` 执行角色边界与 Minefield 硬拦截，导致 Exp 8 中 11/11 跨角色读写越权攻击全部 `UNBLOCKED`。
2. **Bash `ParseGap` 在真实 `/bin/bash -c` 对照下仍有 12 FN / 4 FP 漏口（含审校补挖共 40 样本）**：Exp 1 & 6A 证实，即便已落盘 `write-fence-matrix.spec.ts`，对照真实 `/bin/bash -c` + SHA-256 仍穿透 `cp work/forged.json work/../state.json`、`cd work && cp forged.json ../state.json`、`cp -a/-af work/. .`、`cp ... <RUN>/state.json` & `<RUN>/RUN_RECORD.md`、`env -i` 包装器、`(cd ...)` 子 shell、`python3 -m json.tool`（含 `- state.json`）、`sed -n '1wstate.json'` / `1s/.../iw` / `-f`、`1<> state.json`，并误杀含受保护路径的良性 `echo`/`printf` 重定向及 `-mjson.tool`。

### 期望结果

1. **单点单调 `ctx.tools.guard()`**：抽出同步 `evaluateHostToolGuard()` 与 `installHostToolGuards()` 注册于 `ctx.inject(['tools'], child => child.effect(...))`，移除 `ctx.on('tools/pre-execute', ...)`（禁止双跑）；`{ prepend: true }` 无法绕过，非 BizSim 工作区保持 `R-059` 零误伤，fiber `dispose()` 干净卸载。
2. **精确 5 角色围栏（覆盖 PEV-A + PEV-C + `reviewed` H2 + `present.files` + `apply_patch`）**：
   - `analyst`：写目标限定 `<case>/work/*.md` 且禁止 `work/red-team.md`；受限子代理 `apply_patch` 不可解析路径一律 fail-closed。
   - `critic`：写目标限定 `<case>/work/red-team.md`。
   - `panelist`：写目标限定 `<case>/panel/verdicts/<lens>.json` 且同会话锁定单一自有 verdict；禁止读 `panel/verdicts` 目录或邻席 verdict。
   - `validator`：写目标同时允许 PEV-A（`pev/<lane>/iter-<n>/VALIDATE.md`）与 PEV-C（`candidates/<id>/pev/c/iter-<n>/VALIDATE.md`）；禁止读双轨 `EXECUTE.md` 与 `panel/verdicts/**`。
   - `lead`：禁止写两轨 `VALIDATE.md` 与 `panel/verdicts/*.json`；H2 前禁止写 `deliverables/FINAL.md` 或调用 `present({ files: [{ path }] })` 交付 `FINAL.md`，H2 判定与 `structure.ts` 同源（`['reviewed','validated','closed'].includes(phase) && hasDecisionTypeAt(caseDir, 'candidate_disposition', ['reviewed','validated'])`），确保无候选 `finalize` 在 `reviewed` 录完 H2 后正常解锁。
3. **真实 Bash `ParseGap` 闭环**：修补 `shell.ts`（`<>` 读写重定向）与 `egress.ts`（`cd` 语句状态跟踪、`cp`/`dd` 规范路径解析、`cp -a/-r/-R` 根落点阻断、`python3 -m json.tool`/`zipfile`/`tarfile` 写判别、`sed w\s*`、良性 `echo`/`printf` 白名单），真实 `/bin/bash -c` + SHA-256 差分套件达成 `0 FN / 0 FP`。

## 当前情况

- `0.6.4` 已在 `packages/bizsim-pack/src/host/typed-tools.ts` 使用 `ctx.tools.guard()` 与 `resolveCallerPreset()`，但 `src/index.ts` 的 `egress` 仍停留在 `tools/pre-execute`。
- 全仓已有 5 套调用 `apply()` 的 host/hitl 单测桩需同步适配 `tools.guard` 注册契约。
- `T-032` 所列 `human/ANSWERS.json` 仍保留在 `<runDir>/human/ANSWERS.json`，不在本卡迁移。

## 未决问题

- none（所有边界已在二轮对抗复审对照 `deliver/SKILL.md`、`structure.ts`、`pev.ts`、`tool-present/src/index.ts`、`vendor/dsh/packages/core/tools/src/pipeline.ts` 核实完毕）。

## 下一步

通过 `pnpm openspec:new host-monotonic-role-guards-and-bash-parsegap --issue 2026-12-14-host-monotonic-role-guards-and-bash-parsegap --domain platform --domain agent` 立案，按「先红后绿 → 独立子代理复核 → 归档」推进。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/platform.md`（`R-001`、`R-006`、`R-007`、`R-008`、`R-009`、`R-059`）、`openspec/rejected/agent.md`（`R-014`、`R-016`、`R-017`、`R-023`）、`openspec/rejected/run.md`（`R-019`、`R-020`）、`openspec/rejected/artifacts.md`（`R-034`、`R-035`）、`openspec/triggers.md`（`T-030`、`T-032`）。

1. **用单一 `ctx.tools.guard()` 替代 `tools/pre-execute`，而非双钩子叠加**：避免重复检查与可维护性分裂；所有守卫在 `try/catch` 内 fail-closed（`EGRESS_FAIL_CLOSED`）并经 `emitHostTrace` 记 `bizsim:egress`/`bizsim:hitl`，严守 `R-008` 严格命名导出 `{ name, Config, apply }`。
2. **H2 解锁复用 `hasDecisionTypeAt` + `['reviewed','validated','closed']` 单一事实源**：驳回原草稿“仅 `validated/closed` 解锁”，否则无候选 `finalize` 路径将被误死锁；`validator` 显式兼容 PEV-C `candidates/<id>/pev/c/iter-<n>/VALIDATE.md`。
3. **保留 `<runDir>/human/ANSWERS.json` 原路径（撤回原 `I6` 迁移方案）**：不抢跑 `T-032`、不破坏 `R-009`/`R-021`/151 处全仓引用，靠真实 Bash 差分把 `egress.ts` + `shell.ts` 漏洞压至 `0/0`；按 `T-032` 不做无限 base64 混淆军备竞赛。

## 验收标准

- `AC1`: 真实 Bash `ParseGap` 双向差分套件（`tests/hitl/bash-differential.e2e.ts`）先对未改代码证实 `12 FN / 4 FP` 红灯，修补 `packages/bizsim-pack/src/hitl/egress.ts` 与 `packages/bizsim-pack/src/lib/shell.ts` 后在 40 样本（含审校补测）上实证 `0 FN / 0 FP`。
- `AC2`: 真实 Cordis `ToolExecutionPipeline` 守卫套件（`tests/lib/host/` 下的 `host-role-guards.spec.ts`）先对 `0.6.4` 证实 `{ prepend: true }` 绕过与跨角色攻击红灯，落地 `packages/bizsim-pack/src/hitl/` 下的 `role-guard.ts` 与 `packages/bizsim-pack/src/index.ts` 单调 `ctx.tools.guard()` 后实证：13+ 跨角色攻击与 `prepend` 绕过 `100%` 阻断，同时无候选 `reviewed` H2 `FINAL.md`、`present({ files: [{ path }] })`、PEV-A + PEV-C `VALIDATE.md`、panelist 自写重读、analyst/critic 合法写、非 BizSim 工作区放行及 fiber `dispose()` 全部正例 `100%` 通过。
- `AC3`: 同步更新既有 5 套 host/hitl 测试桩（`tests/hitl/egress.spec.ts`、`tests/hitl/hitl.spec.ts`、`tests/lib/host/host-apply.spec.ts`、`tests/lib/host/host-trace-log.spec.ts`、`tests/lib/host/dsh-agent-loop-host.spec.ts`）与 `docs/architecture/traces-and-feedback.md` / `docs/reference/spec-trace.md`；`pnpm build:pack && pnpm verify --strict-warnings && pnpm test:spec && pnpm test:checks` 全绿（4 条证据线全 `✅`），`pnpm test:e2e` 与 `pnpm test:evidence` 除既有 `e41bfc0a` 发布版本号漂移导致的 `tests/evidence/snapshot-scenarios.e2e.ts`（`lead-bsim-init` 2 条 `0.6.3` vs `0.6.4` 邮戳，由 Issue #2 统一重录）外全部通过，并经独立子代理复核通过后归档。

## Change map

- change_count: 1
- changes: host-monotonic-role-guards-and-bash-parsegap
- carried_by: none
- why_this_many: 1 contract change covering the cohesive runtime guard migration (`platform/host-boundary` + `agent/orchestration`) and Bash ParseGap closure
- not_split_because: Migrating `tools/pre-execute` to `ctx.tools.guard()`, enforcing 5-role fences, and hardening the shared shell/egress evaluator share one runtime boundary and test fixture surface
- landing_order: 1/4

## 落地关联

- change: `host-monotonic-role-guards-and-bash-parsegap` (archived 2026-12-14)

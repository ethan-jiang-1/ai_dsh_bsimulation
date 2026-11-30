# Tasks

## 1. Author `agent/orchestration` delta spec

- [x] 1.1 Write `specs/agent/orchestration/spec.md` (`## ADDED Requirements`) adding `Subagent collaboration enforces one-way messaging and role write boundaries` and `Case manual and shipped skills stay self-contained and machine-aligned with CLI and gates` (<=500 chars/req, zero pollution)

## 2. Extend dual-track carrier consistency tests & falsifiers

- [x] 2.1 Add 5-preset tool-face isolation, one-way `send_message` / no `bash sleep`, and `validator` `VALIDATE.md` / no-`EXECUTE.md` contract test + negative falsifier in `tests/contracts/carrier-consistency.spec.mjs`
- [x] 2.2 Add 11-skill + 40-scaffold CLI (`COMMANDS`) / gate (`GATES`) machine-derived alignment & zero repo-leak test + negative falsifier (`--gate bogus_gate`, `bsim bogus-cmd`, `openspec/specs/...`) in `tests/contracts/carrier-consistency.spec.mjs`
- [x] 2.3 Add L1+L2 graded carrier/replay-schema tests for 5-line phase summaries / single-card checkpoints and durable run goal / HITL yield in `tests/contracts/carrier-consistency.spec.mjs`, and refresh `checks/test/suite-census.json`

## 3. Sync `spec-trace.md`, verify, review, and archive

- [x] 3.1 Replace the 2 legacy `human:` rows in `docs/reference/spec-trace.md` with the new deterministic tests, run `npx openspec validate --all --strict`, `pnpm test:spec`, `pnpm test:checks`, and `pnpm verify:fast`
- [x] 3.2 Run independent `subagent` review, archive via `pnpm openspec:archive` (merging the 2 delta requirements), add the 2 new `spec-trace.md` rows (140/140), and re-verify `pnpm test:spec`, `pnpm test:checks`, and `pnpm verify:fast`

## Delivery Record

- 外部行为: 通过标准 OpenSpec delta + archive 向 `agent/orchestration` 补齐 2 条模型可见面契约（8→10 条，全仓 138→140 条）：子代理单向协作与写权限边界、案件手册/技能自包含与 CLI/门禁代码真值对齐；扩展 `carrier-consistency.spec.mjs` 覆盖全部 5 Preset / 11 Skill / 40 份 Scaffold 文档的机器交叉校验及负例 falsifier，并将 `spec-trace.md` 中原 `human:` 静态备注升级为 L1 载体 + L2 回放 schema 确定性证明
- 影响面: `tests/contracts/carrier-consistency.spec.mjs`, `docs/reference/spec-trace.md`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: contract
- 选层理由: 本变更验证全部 5 Preset、11 Skill、40 份 Scaffold 与 `COMMANDS`/`GATES` 真实代码导出及 L2 `lead-short` 固定 schema 的静态与回放一致性，`tests/contracts/carrier-consistency.spec.mjs` + `pnpm test:spec` + `pnpm verify:fast` 是无需在线 API key 的最低确定性观测层（L3.5 真模型遵从由 `pnpm probe:eval` 独立覆盖）
- 台阶: n/a
- 实际跑了什么: `npx openspec show agent/orchestration --type spec --json --no-scenarios`, `npx openspec instructions specs --change agent-surface-spec-and-dual-track-sync --json`, `npx openspec validate --all --strict`, `node --test tests/contracts/carrier-consistency.spec.mjs`, `pnpm test:census -- --write`, `pnpm test:checks`, `pnpm test:spec`, `pnpm verify:fast`
- 证据坐标: `tests/contracts/carrier-consistency.spec.mjs` (11/11 PASS, incl. falsifiers for `--gate bogus_gate`, `bsim bogus-cmd`, `openspec/` leak, worker CLI invocation, and `dsh-tool-bash`/`dsh-tool-subagent-control` on workers); `openspec validate --all --strict` (18/18 PASS); `pnpm verify:fast` (21/21 PASS); `pnpm test:checks` & `pnpm test:spec` PASS
- 先红检查: 首跑 `carrier-consistency.spec.mjs` 暴露 `findForbiddenWorkerTools` 正则 `\b` 误将 `dsh-tool-subagent-control` 双重匹配为 `dsh-tool-subagent` 报红；收紧为 `(?![a-z0-9-])` 后 11/11 全绿，且全部负例 falsifier 均确认报红
- 未执行的检查: `pnpm probe:eval`（L3.5 有 key 评测，按 `openspec/policies/agent-eval-and-harness.md` 不进入无 key 门禁）；`pack-artifact`/`pack-install`（`verify:fast` 跳过，因未触碰 `packages/bizsim-pack/`）

## Deviation Register

- none: standard OpenSpec delta + archive landed cleanly on the Phase 1 control plane and Phase 2 nested spec baseline

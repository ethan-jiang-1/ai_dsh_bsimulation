---
status: 已结
opened: 2026-12-29
type: Task
review: agent
reviewed: 2026-12-29
reviewer: subagent:review-public-seam-skills
review_note: AC1: packages/bizsim-pack/scripts/bsim/commands/check.ts + tests/cli/check-json-hints.e2e.ts | AC2: packages/bizsim-pack/src/lib/basis-render.ts + tests/cli/projection-levers.e2e.ts | AC3: packages/bizsim-pack/src/lib/gate-hints.ts + tests/contracts/preset-instruction-truth.spec.ts | AC4: packages/bizsim-pack/presets/lead/skills/intake/SKILL.md + packages/bizsim-pack/presets/lead/skills/basis/SKILL.md + packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md + snapshots/surface/assembled.json | AC5: pnpm probe:eval -- --self-check --track organic PASS 7 (7ecc1d0be484); legacy PASS 29 (84ffbc3ae624); pnpm verify:fast 30 PASS
---

# Issue: Round 3 第二张：Lead 的公开 seam 仍不回答 WHAT

> 来源研究：[2026-12-28-what-and-eval-round3-unanswered-ask](../_archive/research/2026-12-28-what-and-eval-round3-unanswered-ask/README.md)（主文档 §2.2 / §6、residual audit §4）
> 序列：第一张 `round3-unanswered-ask`（pending ask 合法终态）已 `已结`；本卡是同一研究 §6 的后续。

## 问题与期望结果

第一张卡之后，W2 残余失败里还剩一组真实的「模型越界读」根因：**Lead 的公开 seam 不回答它需要知道的 WHAT**。W2 的 basis T3 在 `bsim check --gate sources` 打出 `unknown kind/requirement/state` 后下一调用就 `grep node_modules/dsh-bizsim-pack`（minefield）；h0 T1 被 `intake/SKILL.md:51` 的字面 `human/ANSWERS.json` 引去读答案；validator T1/T2/T3 在找到 `pev/a/iter-1/PLAN.md` 前有 12/5/3 次 `FsError`；basis T2 写 `schema_version` 撞 `basis/sources.json schema must be 1`（36 calls 才改对）。

五处缺口（file:line 见 residual audit §4）：

- **G1** `bsim check` 默认文本输出只打 `FAIL` + errors，不调 `deriveGateHints()`（`packages/bizsim-pack/scripts/bsim/commands/check.ts:84` 仅 JSON；`:87-92` 文本）。
- **G2** `writeBasisProjection` 只投影 `## Basis Items`，不投影 `## Sources`（`src/lib/basis-render.ts:202-245`）；改完 `sources.json` 再 `basis --write` → `SRC-1 owner disagrees`。
- **G3** `intake/SKILL.md:51` 字面点名 `human/ANSWERS.json`（粉红大象）。
- **G4** validator 只写 `pev/<lane>/iter-<n>/PLAN.md`，不说 lane 是 `a`；候选道 `candidates/<id>/pev/c/...` 更未写（`presets/validator/skills/pev-validate/SKILL.md:8`）。
- **G5** `sources.json` 顶层 `schema: 1` 无 case 可见载体；`--seed-sources` 要已有 `basis/BASIS.md`（`gates/sources.ts:138`；`gate-hints.ts` 无 `schema` 规则；`basis/SKILL.md` 只列字段名）。

期望结果：**公开 seam 自证契约**——错误回执自带合法枚举（G1）、一个事实只有一个投影来源（G2）、skill 不再点名禁读文件（G3）、地址写进导航（G4）、schema 在 case 可见载体里（G5）。不改 oracle，不新增 gate。

## 当前情况

- 第一张卡 `round3-unanswered-ask` 已归档（`openspec/changes/archive/2026-12-29-eval-pending-ask-terminal`）；pending ask 现在是 opt-in stage slice 的合法终态。
- 五处缺口全是第二轮 Phase A 的余项，A1 只落了 oracle 三处；二轮 Phase B–E 蓝图在 `openspec/triggers.md` / live backlog 无入口（orphaned）。
- `sources.json` 的 `schema` 缺口是二轮**没有点名**的新证据：`basis/SKILL.md` 教 `basis.json` 的 `schema_version: 1`，而 sources gate 要顶层 `schema === 1`；唯一示例在 shipped `specimens/cafe-payback/basis/sources.json`，读它要跨出 case。
- 相关 spec：`openspec/specs/run/gates/spec.md` 的「bsim check evaluates one named gate and audits failures」；`openspec/specs/artifacts/basis/spec.md` 的「Every Basis source has an id and a ledger」；`openspec/specs/agent/orchestration/spec.md` 的「Lead maintains one durable run goal that yields at human checkpoints」。
- 未重跑真模型（无凭据，`BLOCKED`）。

## 未决问题

- 无。

## 下一步

1. `pnpm backlog:move 2026-12-29-round3-public-seam-truth --status 待落地`；开 `public-seam-cli`（delta：`run/gates` + `artifacts/basis`）→ 归档 → 开 `public-seam-skills`（`skip_specs` + `x-conforms-to: agent/orchestration::Lead maintains one durable run goal that yields at human checkpoints`）→ 归档。
2. 按 AC1–AC5 改代码/测试/skill；surface snapshot 重录；跑 `pnpm verify:fast`、organic/legacy `--self-check`。
3. 收口后归档本卡与（已归档的）研究题引用。

## 方案与取舍

- 已排查 `openspec/rejected/`：`R-015`（不把完整流程塞进 resident prompt → 本轮只改 skill 的事实/地址，不加流程）；`R-054`（eval 诚实 → 不动 oracle）；`R-062`（无 ablation 不砍 prompt → 本轮不是砍 guardrail，是删一条点名禁读文件的错字）；`R-034`（单一事实源）；`T-034`（可学习字段面）是相关 active trigger。
- 取舍 A：**G1 文本 hint 只复用 `deriveGateHints()`**，不新建第二套枚举/格式；最多 5 条，与 `--json`/`bizsim_check` 同源。
- 取舍 B：**G2 的单一 owner 是 `basis/sources.json`**——`writeBasisProjection` 只从它重新渲染 `## Sources`（不存在则跳过）；`## Coverage` 是作者判断，不动。
- 取舍 C：**G3/G4/G5 只改 case-visible skill 的事实与地址**，不加新禁令、不加 prompt 段落；不写新 gate。
- 取舍 D：不动 `probes/eval`、不动 `legacy`、不动 `vendor/dsh/`、不新增 gate。

## OpenSpec 落点

- capability: `run/gates` + `artifacts/basis`（`public-seam-cli` delta，2 个 capability）；`agent/orchestration`（`public-seam-skills`，skip_specs + x-conforms-to）
- 入口: `./bin/bsim check <run> --gate <gate>` 默认文本输出；`./bin/bsim basis <run> --write`；Lead `intake`/`basis` skills；validator `pev-validate` skill
- 看到: 文本 check 失败在 errors 后带 `deriveGateHints()` 的 hint；`basis --write` 同步 `## Sources`（改 sources 后不再 owner disagrees）；intake 不再出现 `human/ANSWERS.json`；validator skill 写出 `pev/a/iter-<n>` 与 `candidates/<id>/pev/c/iter-<n>`；`basis/SKILL.md` 带 `sources.json` 最小 schema（`"schema":1`）与 `--seed-sources` 前置
- 反例: 去掉文本 hint 的调用 → `tests/cli/check-json-hints.e2e.ts` 新断言红；去掉 sources 投影 → 新 basis 测试红；`gate-hints` 的 `schema` 规则缺失 → 新单测红；skill 文本回退 → 新 contract 断言红；surface snapshot 不重录 → surface gate 红
- 证据面: `tests/cli/check-json-hints.e2e.ts`、`tests/cli/projection-levers.e2e.ts`、`tests/lib/gates/...` 或 `tests/lib/method/...` 的 hint 单测、`tests/contracts/presets.spec.ts` / `surface` snapshot、`pnpm probe:eval -- --self-check --track organic`
- 明确不做: 不改 oracle / legacy / vendor；不新增 gate；不动 Phase B–E；不改 `plain-summary` fixture；不加 operator 模拟器

## 验收标准

- [ ] AC1: `bsim check` 默认文本输出在 errors 后附上至多 5 条 `deriveGateHints()` 的 hint（与 `--json` / `bizsim_check` 同源）；e2e 断言文本输出包含 hint 且 `--json` 不变。
- [ ] AC2: `bsim basis <run> --write` 同时把 `basis/sources.json` 投影进 `## Sources`（缺 sources 文件则跳过）；改 sources 后 `basis --write` 不再报 `owner disagrees`；新测试红→绿。
- [ ] AC3: `gate-hints.ts` 对 `basis/sources.json schema must be 1` 给出顶层 `schema` 键的 hint；单测覆盖。
- [ ] AC4: `intake/SKILL.md` 不再出现 `human/ANSWERS.json`；validator skill 写清 `pev/a/iter-<n>` 与 `candidates/<id>/pev/c/iter-<n>`；`basis/SKILL.md` 带 `sources.json` 最小 schema 与 `--seed-sources` 前置；surface snapshot 重录。
- [ ] AC5: 证据：targeted tests 先红后绿；`pnpm verify:fast` 绿；`pnpm probe:eval -- --self-check --track organic` PASS 7 与 legacy PASS 29 不变。

## Change map

- change_count: 2
- changes: public-seam-cli, public-seam-skills
- why_this_many: 两处不同 spec 路由的公开 seam 面：CLI/gate+投影（contract delta，2 个 capability）与 model-visible skills（skip_specs + x-conforms-to）
- not_split_because: 五处都是同一个「公开 seam 不回答 WHAT」契约，按 spec 机制拆两次落地，而不是按文件拆
- landing_order: public-seam-cli → public-seam-skills

## 落地关联

- change: `public-seam-cli` (archived 2026-12-29)
- change: `public-seam-skills` (archived 2026-12-29)

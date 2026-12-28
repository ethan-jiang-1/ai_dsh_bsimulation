# Proposal: public-seam-cli

## Why

第一张卡 `round3-unanswered-ask` 之后，W2 残余失败里还剩一组「Lead 的公开 seam 不回答 WHAT」的真实根因：`bsim check` 默认文本输出只打 `FAIL` + errors，不调 `deriveGateHints()`（`scripts/bsim/commands/check.ts:84` 仅 `--json`；`:87-92` 文本）——basis T3 在 `unknown kind/requirement/state` 后立刻 `grep node_modules/dsh-bizsim-pack`（minefield）；`writeBasisProjection` 只投影 `## Basis Items`，不投影 `## Sources`（`src/lib/basis-render.ts:202-245`），改完 `sources.json` 再 `basis --write` → `SRC-1 owner disagrees`；`sources.json` 顶层 `schema: 1` 无 case 可见载体，`deriveGateHints` 也没有 `schema` 规则（W2 basis T2 写 `schema_version` 撞 `basis/sources.json schema must be 1`）。本 change 修 CLI/gate 侧的这三处；skill 侧（intake 点名、validator lane、basis schema 载体）留给 `public-seam-skills`。

## 可观察断言

- 入口: `./bin/bsim check <run> --gate <gate>` 的默认文本输出；`./bin/bsim basis <run> --write`
- 看到: 文本 check 失败在 errors 后附上至多 5 条 `deriveGateHints()` 的 hint（与 `--json`/`bizsim_check` 同源）；`basis --write` 从 `basis/sources.json` 重新投影 `## Sources`（缺 sources 文件或缺 `## Sources` 节则跳过，坏 JSON/schema 失败关闭）；`sources.json schema must be 1` 的 hint 点名顶层 `schema` 键。
- 反例: 去掉文本分支的 `deriveGateHints()` 调用 → `tests/cli/check-json-hints.e2e.ts` 新断言红；去掉 `## Sources` 投影 → `tests/cli/projection-levers.e2e.ts` 新断言红；去掉 `schema` hint 规则 → gate-hints 测试红。

## What Changes

- `packages/bizsim-pack/scripts/bsim/commands/check.ts` 文本分支在 errors 后追加 `deriveGateHints(result.gate, result.errors, result.parts ?? [])`（最多 5 条，格式化：file :: section_or_key + allowed + command）。
- `packages/bizsim-pack/src/lib/gate-hints.ts` 的 `SOURCES_HINT_RULES` 增加 `schema` 规则（指向 `basis/sources.json` 顶层 `schema`）。
- `packages/bizsim-pack/src/lib/basis-render.ts` 的 `writeBasisProjection` 在投影 `## Basis Items` 之后，若 `basis/sources.json` 存在则用同一 `renderSourcesTable` 重投影 `## Sources`；缺 sources 文件跳过，坏 JSON/schema 失败关闭。
- 测试：`tests/cli/check-json-hints.e2e.ts`、`tests/cli/projection-levers.e2e.ts`、`tests/contracts/preset-instruction-truth.spec.ts`（schema hint）。
- 明确不做：不动 skill（另一 change `public-seam-skills`）；不改 `probes/eval` / oracle / legacy / `vendor/dsh/`；不新增 gate。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/gates`: `bsim check` text output appends the same capped `deriveGateHints()` hints; a `sources.json schema` error hint names the top-level `schema` key.
- `artifacts/basis`: `bsim basis --write` re-projects `## Sources` from `basis/sources.json` (single owner), leaving it unchanged when the ledger is absent.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/check.ts`, `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/src/lib/basis-render.ts`, `tests/cli/check-json-hints.e2e.ts`, `tests/cli/projection-levers.e2e.ts`, `tests/contracts/preset-instruction-truth.spec.ts`
- Compatibility: no schema-version change; legacy eval and `PINNED_LEGACY_SHA` untouched; `vendor/dsh/` untouched
- Acceptance: targeted tests, `pnpm verify:fast`, organic/legacy `--self-check`

## Decomposition

- source_issue: `2026-12-29-round3-public-seam-truth`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: 五处公开 seam 缺口同属「公开 seam 不回答 WHAT」，按 spec 机制拆两次落地：CLI/gate+投影（本 change，2 个 capability 的 delta）与 model-visible skills（`public-seam-skills`，skip_specs + x-conforms-to）
- not_split_because: 按文件拆会让同一「可学习面」契约半修复；本 change 先把 gate/CLI 回执与单一投影修好，再由 skill change 补 case 可见载体
- landing_order: public-seam-cli → public-seam-skills

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/check.ts` + `src/lib/{gate-hints,basis-render}.ts`
- seam: gate
- bounded question: 默认 CLI 回执能不能自己说出契约（hint），并让 `sources.json` 成为 `## Sources` 的唯一 owner？
- adjacent contracts: `R-034` single-owner projection; `T-034` learnable gate fields
- evidence seam: `tests/cli/check-json-hints.e2e.ts`, `tests/cli/projection-levers.e2e.ts`, `tests/contracts/preset-instruction-truth.spec.ts`
- not in scope: skills、probes/eval、oracle、legacy、vendor、new gate
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run/gates/spec.md` + `openspec/specs/artifacts/basis/spec.md`
- discovery entry: `./bin/bsim check <run> --gate sources` 的默认文本输出
- earliest capture layer: `tests/cli/check-json-hints.e2e.ts` / `tests/cli/projection-levers.e2e.ts`

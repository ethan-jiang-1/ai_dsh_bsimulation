# Tasks

## 1. 门禁消重、冷启动与提示词裕量收口

- [x] 1.1 在 `tests/checks/gates/lint-and-dup.test.ts` 将 `checkDup` / `checkDupAsync` 接入红→绿双态反证，并在 `tests/checks/gates/static-shapes.test.ts` 新增 `checkStaticShapesAsync({ noWrite: true })` 零写盘回归
- [x] 1.2 消除 5 处 `jscpd` 克隆（`openspec.ts`、`static-shapes.ts`、`pack.ts`、`brief-not-ready.tsx`），新增并注册 `checks/gates/dup.ts` 到 `checks/gates/index.ts`、`checks/quality/gate-red-proofs.json`、`checks/README.md`，并在 `verify.ts`/`typecheck.ts`/`static-shapes.ts` 支持 `--no-write`
- [x] 1.3 新增 `.nvmrc`（`24.23.0`）并登记进 `docs/engineering/repo-hygiene.md`（`human:2026-12-13`），同步更新 `AGENTS.md` 与 `docs/engineering/testing.md`，精简 `presets/lead/preset.patch.yml` 并重录 `snapshots/surface/assembled.json`，清理 `runtime/` 20 个孤儿

## 2. Sighting

- [x] 2.1 Real entry: `pnpm dup` 返回 0 clones，`pnpm verify -- --strict-warnings` 与 `pnpm verify -- --no-write --strict-warnings` 均运行全套 32 个门禁并输出 `PASS dup`，`tsx checks/release/profile-smoke.ts --record-surface` 实装验证 `lead.patchBytes=5717`
- [x] 2.2 Falsifier: `tests/checks/gates/lint-and-dup.test.ts` 中 `checkDup` 对 >=6 行 / >=60 token 重复代码块返回红灯失败；`static-shapes.test.ts` 证明 `noWrite: true` 不写入 `runtime/cache`

## Delivery Record

- 外部行为: 无产品功能变更；结构守卫 `dup` 正式接入 `pnpm verify`，根目录 `.nvmrc` 自动对齐 Node `24.23.0`，`verify`/`typecheck` 支持 `--no-write` 只读模式，`lead` 提示词取得 483 B 安全余量
- 影响面: `.nvmrc`, `AGENTS.md`, `checks/README.md`, `checks/gates/dup.ts`, `checks/gates/index.ts`, `checks/gates/openspec.ts`, `checks/gates/static-shapes.ts`, `checks/quality/gate-red-proofs.json`, `checks/verify/typecheck.ts`, `checks/verify/verify.ts`, `docs/engineering/repo-hygiene.md`, `docs/engineering/testing.md`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, `tests/checks/gates/lint-and-dup.test.ts`, `tests/checks/gates/static-shapes.test.ts`, `tools/build/pack.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / prompt / ui
- 选层理由: `dup` 门禁与消重由 `checks` 策略单测 + `verify` 门禁直接捕获（低于慢速 E2E）；`brief-not-ready.tsx` 由 `whole-client` + `dom-replay.ts` + `coverage` 捕获；`lead` 提示词由 `presets.spec.ts` + `executive-language.spec.ts` + `surface-source` 捕获
- 台阶: 4
- 实际跑了什么: `pnpm dup` (0 clones), `pnpm lint` (exit 0), `pnpm typecheck -- --no-write` (PASS), `pnpm verify -- --no-write --strict-warnings` & `pnpm verify -- --strict-warnings` (32 gates PASS incl. `dup` & `pack-install`), `pnpm test:coverage` (299 files / 2795 cases PASS; host 105 files & client 44 files coverage PASS), `pnpm test:client:whole` (6 files / 43 cases PASS), `pnpm exec tsx probes/e2e/dom-replay.ts --out runtime/e2e/dom/replay.png` (PASS)
- 证据坐标: `tests/checks/gates/lint-and-dup.test.ts :: checkDup fails RED on >=6-line / >=60-token TS duplication and passes clean files`; `tests/checks/gates/static-shapes.test.ts :: checkStaticShapesAsync with noWrite skips creating runtime/cache build-info files`
- 先红检查: 修改前 `pnpm dup` 实跑红灯（Found 5 clones，exit 1）；`checkDup` 负例对 10 行重复 TS 文件返回 `ok: false`（`jscpd failed`）
- 未执行的检查: `pnpm test:mutants`（需在归档并提交干净工作树后运行；待归档提交后补跑闭环）

## Deviation Register

- none: 遵守现有门禁、测试层级与 `vendor/dsh` 只读边界，无契约偏离

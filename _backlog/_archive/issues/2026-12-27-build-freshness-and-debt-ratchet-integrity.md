---
status: 已结
opened: 2026-12-27
type: Task
review: agent
reviewed: 2026-12-27
reviewer: subagent:50a573de-e262-424b-9e98-f819b0890fb0
review_note: AC1: tools/build/pack.ts + npm pack --dry-run (manifest excluded); AC2: checks/gates/pack.ts + tools/dev/gui.sh + tests/checks/gates/framework.test.ts; AC3: checks/quality/document-debt.baseline.json + checks/quality/baseline-guard.ts + tests/checks/gates/baseline-guard.test.ts; AC4: tools/openspec/archive-change.ts + docs/engineering/{repo-hygiene,evaluation}.md + verify 32/32 & test 396/3759 PASS (531f708a).
---

# Issue: build-freshness-and-debt-ratchet-integrity

## 问题与期望结果

审计发现三项门禁保真与多体对齐缺口：
1. `tools/build/pack.ts --check`、`checks/gates/pack.ts`、`tools/dev/gui.sh#ensure_pack_lib` 仅对 `lib/client.js` 做字节一致性校验；`lib/index.js`、`lib/bsim-cli.js`、`lib/types/**` 仅校验文件存在，导致修改 `src/index.ts` 或 `scripts/bsim/cli-main.ts` 后未重编仍可通过门禁和启动器。
2. `checks/gates/document-only.ts` 中的 `MAX_PACK_LINT_ALLOW = 42` 与 `ERROR_SWALLOW_CEILINGS` 硬编码在源码中，未被 `checks/quality/baseline-guard.ts` 保护，`document-only.test.ts` 也仅断言整数 `> 0`。
3. `tools/openspec/archive-change.ts`、`docs/engineering/repo-hygiene.md`、`docs/engineering/evaluation.md` 关于 `test:coverage` 运行位置（CI vs release preflight vs 手动）的措辞不一致；同时 `task-530` 实测 `coverage-baseline.json` 有 36 host + 12 client 误差（含 33 缺失文件与 24 漂移文件），将在紧随 Wave 3 的 `coverage-ledger-zero-relaxation-parity` 变更中一次零松弛收口（避免对 Wave 3 要修改的 `routes.ts`/`publish.ts`/`state.ts` 重复补测）。

期望：
- `lib/.build-manifest.json` 绑定 host/CLI/dts 输入输出 SHA-256（不含 `package.json`，且排除出 npm tarball），被 `tools/build/pack.ts`、`checks/gates/pack.ts`、`tools/dev/gui.sh` 统一消费。
- `checks/quality/document-debt.baseline.json` 作为单一事实源供 `document-only.ts` 读取并受 `baseline-guard.ts` 单向防松弛保护（安全处理 bootstrap 基线 commit 尚无该文件的情况）；`GATE_LIST` 维持 32 项不变。
- 统一 `test:coverage` 文档表述（CI 禁用；`release:preflight` 默认运行，除非 `--skip-coverage`；其余按需手动）。

## 当前情况

- `packages/bizsim-pack/lib/` 当前仅检查存在性（`lib/client.js` 除外）。
- `checks/quality/baseline-guard.ts` 仅覆盖 `coverage`、`mutants`、`complexity`、`lintRuleset` 四份 JSON。
- `checks/quality/coverage-baseline.json` 缺失 23 个 host 与 10 个 client 文件。

## 未决问题

无。

## 下一步

通过 `--no-spec` 变更 `build-freshness-and-debt-ratchet-integrity` 一次落地，经独立评审后归档。

## 方案与取舍

- 已核查 `openspec/rejected/repo.md`：`R-053`（CI 禁用 `test:coverage`，保留手动与 release preflight）。
- `lib/.build-manifest.json` 不含 `package.json`（避免破坏 `framework.test.ts` 在复制树上篡改 `package.json` 的既有测试）。
- 不新增第 33 项 gate（直接复用 `pack` 与 `baseline-guard` + `document-only`）。

## OpenSpec 落点

- capability: none: repo-side build freshness, baseline-guard ratchet, coverage ledger parity, and doc alignment (`seam: gate`)
- 入口: `pnpm build:pack --check` / `checks/gates/pack.ts` / `tools/dev/gui.sh` / `pnpm check:baseline-guard` / `pnpm test:coverage`
- 看到: 篡改 `src/index.ts` 或 `scripts/bsim/cli-main.ts` 后未重编即红；抬高 `document-debt.baseline.json` 中任一阈值或删除键即红；`coverage-baseline.json` 覆盖全量 host/client 文件且文档口径一致。
- 反例: 删除或修改 `.build-manifest.json` / 源码未重编 -> `pack` FAIL；抬高 `maxPackLintAllow` / `emptyCatch` -> `baseline-guard` FAIL。
- 证据面: `tests/checks/gates/framework.test.ts`、`tests/checks/gates/baseline-guard.test.ts`、`tests/checks/gates/document-only.test.ts`、`pnpm test:coverage`、`pnpm verify:closeout`
- 明确不做: 不修改 `vendor/dsh`、不新增第 33 项 gate、不在 CI 启用 `test:coverage`（遵守 `R-053`）。

## 验收标准

- AC1: `pnpm build:pack` 生成 `lib/.build-manifest.json`，且 npm tarball 不包含该文件。
- AC2: `checkPack` 与 `gui.sh` 在 `src/index.ts` 或 `scripts/bsim/cli-main.ts` 过期时失败。
- AC3: `baseline-guard` 守护 `checks/quality/document-debt.baseline.json` 且 bootstrap 对缺失该文件的历史 base 仅跳过 `documentDebt` delta。
- AC4: `test:coverage` 文档口径一致（CI 禁用、`release:preflight` 默认运行、其余手动）；全量零松弛 `coverage-baseline.json` 收口在紧随 Wave 3 的 `coverage-ledger-zero-relaxation-parity` 中完成。

## Change map

- change_count: 1
- changes: `build-freshness-and-debt-ratchet-integrity`
- why_this_many: Single `seam: gate` governance change covering pack build freshness, unified debt ledger ratchet, and `test:coverage` doc alignment.
- not_split_because: All items sit on the repository build/judge surface with no runtime behavior changes.
- landing_order: 2

## 落地关联

- change: `build-freshness-and-debt-ratchet-integrity` (archived 2026-12-27)

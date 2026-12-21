# Proposal: 2026-12-21-proof-friction-reverse-patch

## Why

Round 1 的 E/F/G 三个 change 同批落地时，`影响面` 只能把三套文件并集写给每个 change（reviewer 记为 non-blocking，归属变粗）；`prove-red` 的 reverse patch 需手工按卡切 diff，`.trim()` 在末尾空白 context 上两次切坏 patch（BUG-840 修过）。Round 1 复盘 §5.7。

## 可观察断言

- 入口: `pnpm backlog:reverse-patch <card-id>` 和 `pnpm openspec:check` / `checkChangeShape` 的 Delivery Record 对账。
- 看到: 命令按卡输出经过 `git apply --check` 的 reverse patch（`--path` 可窄化，缺省用 change 的 `影响面`）；change 可用 Delivery Record `归属文件` 只声明自己的文件，`影响面` 不再被同批其它 change 的并集 diff 误报。
- 反例: 去掉 `changeFileManifest` 的窄化（或不写 `归属文件`）→ 共享 commit 的 change 报 `omits modified core file`；`reverse-patch` 在工作树被改后 `git apply --check` 失败并报错。

## What Changes

- 新增 `tools/backlog/reverse-patch.ts` + `pnpm backlog:reverse-patch`：从卡片 `fix:` 找 change 的 open commit，`git diff -R <open^>..HEAD -- <paths>`，`--path` 可窄化，缺省用 Delivery Record `影响面`；输出前 `git apply --check`。
- `checks/gates/openspec.ts` 新增 `changeFileManifest`：Delivery Record 可选 `归属文件` 只声明本 change 的文件（每个文件必须在该 change 的 git diff 里）；`checkChangeShape` 的 `影响面` / `x-conforms-to` / `skipSpecsRuntimeErrors` 对账改用该 manifest。
- 文档：tasks 模板加 `归属文件` 字段注释；`openspec/AGENTS.md` 与 `docs/engineering/dev-loop.md` 说明共享 commit 的归属。
- 测试：`tests/checks/backlog/reverse-patch.test.ts`（正反例、`--path`、不适用报错）与 `tests/checks/openspec/archive-change.test.ts` 的 manifest 用例。
- 明确不做：不改 `prove-red` 的运行时行为；不新增第二可信账本；不动 vendor。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/backlog/reverse-patch.ts`, `checks/gates/openspec.ts`, `tests/checks/backlog/reverse-patch.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `openspec/schemas/bizsim/templates/tasks.md`, `openspec/AGENTS.md`, `docs/engineering/dev-loop.md`, `package.json`
- Compatibility: `归属文件` is optional; without it behavior is unchanged.
- Acceptance: tests; `pnpm test:checks`; `pnpm verify`.

## Decomposition

- source_issue: `2026-12-21-proof-friction-reverse-patch`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 同一「修复证明机械摩擦」工具经济，一起改。
- not_split_because: 研究 §5.7 把两者列为同一候选；拆开是文件级切分。
- landing_order: 1/1

## Change Focus

- primary owner: `tools/backlog/reverse-patch.ts`
- seam: gate
- bounded question: 同批 change 的并集 diff 是否还能污染归属，按卡 reverse patch 是否还靠手切？
- adjacent contracts: `openspec/AGENTS.md`, `openspec/schemas/bizsim/templates/tasks.md`, `tools/backlog/prove-red.ts`
- evidence seam: `tests/checks/backlog/reverse-patch.test.ts`, `tests/checks/openspec/archive-change.test.ts`
- not in scope: `prove-red` runtime; second ledger; vendor
- triggered policies: `openspec/rejected/repo.md` R-049, R-052, R-053, R-057 (checked; no new rejected route)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/backlog/reverse-patch.ts`
- discovery entry: `docs/engineering/dev-loop.md` / `openspec/AGENTS.md` (归属文件)
- earliest capture layer: `tests/checks/backlog/reverse-patch.test.ts`

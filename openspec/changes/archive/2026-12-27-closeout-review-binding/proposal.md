# Proposal: closeout-review-binding

## Why

closeout 不验证评审看过的代码是否仍是当前树：评审后改一个 code 文件仍可直接 `--apply`。`--review-packet` 只有自由文本，缺机器可比的 `codeDigest` 与结构化 `Attention`/`Dropped`；`page-evidence` 绑 `source.commit`，纯文档/归档提交也会击穿页面证据；`closeoutLaneEvidenceErrors` 仍匹配 `tasks.md` 的散文子串，不能证明 lane 真跑过；research 归档的 `git mv` + banner + 双索引工序还缺机械命令。触发：[2026-12-27-shape-evidence-harness](../../../_backlog/issues/2026-12-27-shape-evidence-harness.md) change 1/4 / AC4。

## 可观察断言

- 入口: `pnpm closeout -- --review-packet <change>` → `pnpm closeout -- --apply <change> ...` / `pnpm openspec:archive <change>`；`pnpm test:page:dsh` / `pnpm release:page-evidence`；`pnpm research:archive <slug>`
- 看到: review packet 写 `review-binding.json`，评审后改 code 的 `--apply` 以 `review expired` 失败并指回重跑 review-packet；packet 有结构化 `## Attention` / `## Dropped`；只有 UI 文件变化才让 page evidence 失效（旧 v2 记录仍读）；shipped-code closeout lane 证据读 `codeDigest` 的 content-addressed receipt 而不是散文；`research:archive` 一条命令完成 `git mv` + banner + 双索引 + 相对链接，`--dry-run` 与重跑都安全。
- 反例: 删掉 `tools/openspec/review-binding.ts` 里对 `review-binding.json` 的 digest 比较 → 评审后改 code 仍可 `--apply`，新测试立刻红；删 `checks/release/page-evidence.ts` 的 UI digest 比较 → page-evidence 的新测试红；让 `closeoutLaneEvidenceErrors` 只读 `实际跑了什么` 散文 → receipt 测试红。

## What Changes

- `pnpm closeout -- --review-packet <change>` 在 change 目录写 `review-binding.json`（version、changeId、working/committed `codeDigest`、recordedAt）；`pnpm closeout -- --apply` 与 `pnpm openspec:archive` 共用的 `closeout()` 路径都调用 `reviewBindingErrors`，与当前 digest 比较，不等报 `review expired` 并指回 `--review-packet` + re-review。缺 digest 的旧记录 grandfather；`--isolated` 比 committed-scope digest；CI/`--no-cache` **不**豁免该比较。`created` ≥ 2026-12-27 的新 change 缺 binding 直接报错（旧 change 才 grandfather）。`review_note` 自然语言格式不变。
- `renderReviewPacket` 增 `## Attention`（`未执行的检查`、`失败类`、Deviation Register、Guard Decision Table、openTasks 的结构化列表）、`## Dropped`（`删除项`、`Change Focus.not in scope`）与 `## Review Binding`。
- `page-evidence` schema v3：probe 写 `source.uiDigest`（client UI 源 + `tsconfig.client.json` include 的 client-imported `src/shared` TS + locale、icon；跳过 `*.md`），`pageEvidenceProblems` 比较当前 `computePageUiDigest`；纯 docs/archive 提交不再失效，v2 记录 grandfather（仍按旧 source commit）。
- `closeoutLaneEvidenceErrors` 改为查当前 `codeDigest` 的 content-addressed receipt：`test:spec` + `test:e2e` 或 `test`（`verify:closeout` 记录的就是这些 lane），CI/`--no-cache` 跳过；不再读 `tasks.md` 散文。
- 新 `pnpm research:archive <slug> [--dry-run] [--date YYYY-MM-DD]`：`git mv` → `_backlog/_archive/research/<slug>/`，补 `> 归档：`，更新 live + archive 两个 README 索引，修正搬迁后相对链接；幂等、无研究判断。
- 明确不做：不改 product specs、不动 `vendor/dsh/`、不建新 ledger、不改 `review_note` 格式、不决定研究是否已定性、不碰其它三个 change 的 eval/e2e/test-debt 面。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/openspec/closeout.ts`, `tools/openspec/review-binding.ts`, `tools/openspec/archive-change.ts`, `tools/dev/closeout-receipt.ts`, `checks/gates/openspec.ts`, `checks/release/page-evidence.ts`, `checks/release/handoff.ts`, `tools/release/handoff.ts`, `probes/e2e/dsh-page.ts`, `tools/backlog/research-archive.ts`, `package.json`, tests 与 docs（见 归属文件）
- Compatibility: 无 digest 的旧 review（仅 2026-12-27 前创建的 change）与老 page-evidence v2 仍可读；既有 receipt 语义不变；`--isolated` 仍可用；CI/`--no-cache` 只 bypass 验证 receipt，不 bypass review binding；`review_note` 格式不变。
- Acceptance: `tests/checks/openspec/closeout.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/release/page-evidence.test.ts`, `tests/checks/release/handoff.test.ts`, `tests/checks/backlog/research-archive.test.ts`; `pnpm openspec:check`, `pnpm verify:fast`, `pnpm test:checks`.

## Decomposition

- source_issue: `2026-12-27-shape-evidence-harness`
- change_count: 4
- this_change: 1/4
- carried_issues: none
- why_this_many: 4 个互不依赖的 repo-side 证据面：评审绑定（tools/checks）、organic eval（probes/eval）、盲审/E2E 卫生（probes/e2e）、测试/变异体债（tests/**）；同一 issue 的 AC4 串起本 change。
- not_split_because: 同属 repo-side 证据底座且都为 `skip_specs`；本 change 的五个触点（review binding、packet 结构、page-evidence digest、lane evidence、research archive）共享「证据必须绑定实际代码」这一个不变量。
- landing_order: closeout-review-binding → eval-organic-and-explain → eval-blind-ab-and-e2e → repo-test-debt-and-mutants

## Change Focus

- primary owner: `tools/openspec/closeout.ts`, `tools/dev/closeout-receipt.ts`, `checks/gates/openspec.ts`, `checks/release/page-evidence.ts`, `tools/backlog/research-archive.ts`
- seam: tooling
- bounded question: 评审/页面/lane/研究归档的证据能否绑定到它声称证明的那份代码，同时继续兼容旧记录与 CI/`--no-cache` 的 receipt bypass？
- adjacent contracts: `R-061`（不手抄可派生字段）、`R-053`（receipt 只按内容寻址）、`openspec/AGENTS.md` closeout 顺序、`_backlog/research/README.md` 归档约定
- evidence seam: `tests/checks/openspec/closeout.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/release/page-evidence.test.ts`, `tests/checks/release/handoff.test.ts`, `tests/checks/backlog/research-archive.test.ts`
- not in scope: `eval-organic-and-explain`, `eval-blind-ab-and-e2e`, `repo-test-debt-and-mutants`, product specs/`packages/bizsim-pack/src`, `vendor/dsh/`
- triggered policies: none: repo-side tooling, no runtime policy surface

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/openspec/closeout.ts`, `tools/dev/closeout-receipt.ts`, `checks/gates/openspec.ts`, `checks/release/page-evidence.ts`, `tools/backlog/research-archive.ts`
- discovery entry: `pnpm closeout -- --review-packet` / `pnpm closeout -- --apply` / `pnpm research:archive` / `pnpm release:page-evidence`
- earliest capture layer: `tests/checks/openspec/closeout.test.ts`, `tests/checks/release/page-evidence.test.ts`, `tests/checks/backlog/research-archive.test.ts`

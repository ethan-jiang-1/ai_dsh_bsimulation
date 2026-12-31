# Proposal: release-flow-and-ci-green

## Why

0.7.5 的 tag CI 仍红：dsh-page 探针 wait 回归（bisect → `76975e50c`；在该提交
上只回退 `probes/e2e/page-replay.ts` 即 PASS）、annotated-tag CI 警告
（actions/checkout 对 tag push 用 `--no-tags` 按 sha 拉，本地建 lightweight
ref）、whole-client reconnect 间歇失败。

同时 `release:preflight` 的设计仍在重复劳动：`openspec:check` 与 verify 的
openspec gate 是同一个函数；`release:smoke` 再跑一遍 99 个变异体；默认
`test:coverage` 跑的是 R-053 已关掉的门禁（ledger 12-27 失修 → 39 条超标 →
只收紧不放宽 → 发布时修不回来）；`release-status` 测试读最新 git tag →
必须先 tag 再预检；`export-dist -- --check` 不在 preflight 里（0.7.4 的 CI 红
正是它抓到的）。

## 可观察断言

- 入口: `pnpm release:preflight` 与 0.7.6 的 tag CI（release-canary）
- 看到: tag CI 全绿；`pnpm release:preflight` 只跑发布事实（page-evidence、
  verify --strict-release、export-dist --check、home-canary、upgrade-smoke），
  可在打 tag 前判定。
- 反例: `release-status` 测试要最新 tag 才过；preflight 默认 `test:coverage`；
  tag checkout 的 lightweight tag 警告；page-replay 的 wait 让 dsh-page 失败。

## What Changes

- `probes/e2e/page-replay.ts` 的 wait 回归定位并修复（dsh-page 本地与 CI 恢复 PASS）。
- tag checkout 后恢复 annotated tag 对象（workflow），tag CI 的 `verify --strict-warnings` 不再报 lightweight。
- whole-client reconnect 间歇失败：根因与修复。
- `checks/release/preflight.ts` 瘦身为发布事实：去掉 test/coverage/mutants 重复、
  去掉 openspec:check 重复，加入 `export-dist -- --check`。
- `tests/checks/release/release-status.test.ts` 从 package.json 版本推期望。
- `docs/distribution/release.md` 的 Cutting a release 顺序按可执行顺序重写。
- 明确不做：不改产品 UI；不放宽 strict warnings / 基线；不重切 0.7.4/0.7.5。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: skip_specs — 工具/门禁维护，无产品行为变化

## Impact

- Owner files: `probes/e2e/page-replay.ts`, `checks/release/preflight.ts`,
  `tests/checks/release/release-status.test.ts`, `docs/distribution/release.md`,
  `.github/workflows/release-canary.yml`
- Compatibility: 不改产品运行时
- Acceptance: 0.7.6 tag CI 绿（keyless、client-and-mutants、real DSH page）

## Decomposition

- source_issue: `2027-01-01-release-evidence-in-the-loop`
- change_count: 1
- this_change: 1/1
- carried_issues: `2027-01-01-ci-red-remediation`
- why_this_many: 同一次发布/CI 修复，一次 tag CI 绿验收
- not_split_because: 拆开无法验收 tag CI 绿
- landing_order: 1

## Change Focus

- primary owner: `checks/release/preflight.ts`
- seam: gate
- bounded question: 如何让 0.7.6 的 tag CI 绿，并让 release:preflight 只做发布事实、不重复 CI？
- adjacent contracts: `docs/distribution/release.md`, `.github/workflows/release-canary.yml`
- evidence seam: `probes/e2e/dsh-page.ts`, `tests/checks/release/release-status.test.ts`
- not in scope: `vendor/dsh`, 产品 UI, 已推 tag
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/release/preflight.ts`
- discovery entry: `docs/distribution/release.md`
- earliest capture layer: `tests/checks/release/release-status.test.ts`

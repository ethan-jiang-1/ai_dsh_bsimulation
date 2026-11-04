---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: fast verify skips exactly pack-artifact/install and reports skipped; tiered pre-commit + pre-push + CI cover the full surface; the install test reuses a fresh same-tree verify report and still falls back to the real gate; 987 tests pass.
---

# Issue: 本地门禁分层：fast commit、full push、一次 install

## 问题与期望结果

2026-11-04 的 15 个提交里，open/archive 这类纯文档提交也跑了完整
`pnpm verify` + `pnpm test`；`pnpm test` 里的 `install-gate.test` 又把
`verify` 的 `pack-install`（45–250s）重跑一次。机器被外部负载压到 load 266 时，
一次提交可到 18 分钟。

期望：本地门禁分层，但不降低 push 前的证明面：

- **commit（文档/意图/归档）**：`pnpm verify:fast`（除 `pack-artifact`/
  `pack-install` 外的全部 gate）；
- **commit（代码/测试/配置）**：完整 `pnpm verify` + `pnpm test`；
- **push**：完整 `pnpm verify` + `pnpm test`（新增 pre-push）；
- **CI**：不变，仍是 `verify` + `test` + `test:coverage`；
- `pnpm test` 的 install 测试复用 `verify` 对同一 staged tree 的新鲜 report
  （30 分钟窗口）；常见 pre-commit/pre-push 路径只执行一次真实 install，
  `pnpm test` 单独跑时仍执行 `checkPackInstall`。

## 当前情况

- `dev/hooks/pre-commit` 无条件跑 `pnpm verify` + `pnpm test`；
- `tests/checks/install-gate.test.mjs` 直接调 `checkPackInstall`，与
  `verify` 的 `pack-install` 重复；
- 最新低负载耗时：`pack-install` 14.6s、`pnpm test` 46s；高负载时
  `pack-install` 45–250s；
- `.github/workflows/release-canary.yml` 已在 push/PR 跑完整三件套；
- `git config core.hooksPath=dev/hooks`，新增 pre-push 会被直接拾取。

## 未决问题

- 文档提交是否连 `verify` 都跳过？——不；`verify:fast` 保留除 pack 外的全部
  gate，docs/terms/openspec 仍会红。
- 代码提交是否也走 fast？——不；代码/测试/配置走完整 verify+test，避免把测试
  漏到 push。
- 删除 install-gate 测试是否降低 `pnpm test` 的独立性？——会；spec-trace 的
  `distribution` proof 也会消失。因此保留测试、改为复用 report；`pnpm test`
  单独跑仍走真实 gate。
- 没有 CI 的克隆怎么办？——pre-push 兜底；hook 未安装时文档写明
  `core.hooksPath`。

## 下一步

1. `checks/verify/verify.mjs --skip-pack` + `pnpm verify:fast`；报告记录 skipped；
2. `dev/hooks/pre-commit` 按 staged paths 分流；新增 `dev/hooks/pre-push`；
3. 保留 `tests/checks/install-gate.test.mjs`，改为读取 verify report 的
   `pack-install` 结果（同 tree + 30 分钟）；更新 `tests/README.md` 与
   `checks/README.md` 的表述；
4. 新测试 `tests/checks/local-gates.test.mjs` 钉住 hook 文本/可执行位、
   `runAllGates` 的 skip、以及 install 的 report 复用路径；
5. 更新 `dev/README.md`、`docs/guides/60-dev-loop.md`、`AGENTS.md`、
   `docs/guides/64-repo-hygiene.md` 的 local gate 表述。

## 方案与取舍

- **分层 + pre-push（选中）**：文档提交从 ~66s 降到 ~20s，代码提交保持完整；
  push 前一次完整证明，CI 不变。
- **只删 install-gate 测试**：省 15s（高负载 250s），但文档提交仍跑全量 test；
  不够。
- **只加 pre-push、不改 pre-commit**：没有减少 commit 成本。
- **按 staged path 选测试文件**：需要维护路径→suite 映射，容易漏；不选。
- **缓存 pack-install 结果**：复杂且可能隐藏环境变化；不做。

## Change map

- change_count: 1
- changes: `2026-11-04-fast-local-gates`
- carried_by: none
- why_this_many: 一个本地门禁策略 + hook + 一个重复测试的移除，同一验收面；
  无产品行为 delta，走 `skip_specs`。
- not_split_because: 删除重复 install 与 pre-push 必须同落，否则 `pnpm test`
  在本地没有一个 install 证明，或 push 前缺少完整兜底。
- landing_order: none

## 验收标准

- `pnpm verify:fast` 跳过 `pack-artifact`/`pack-install`，其余 gate 全跑，报告
  写明 skipped；
- 文档-only staged 走 fast；代码/测试/配置 staged 走 full；
- pre-push 存在、可执行，跑完整 `pnpm verify` + `pnpm test`；
- `pnpm test` 在 fresh report 下不执行 install；无 fresh report 时仍调用
  `checkPackInstall`，`pack-install` 仍由 `verify` 产生；
- 新测试覆盖 hook 分流、skip、install 单点；`pnpm test` 全绿；
- 文档不再声称“pre-commit 跑完整 test”或“pnpm test 覆盖 install”。

## 落地关联

- change: `2026-11-04-fast-local-gates` (archived 2026-11-04)

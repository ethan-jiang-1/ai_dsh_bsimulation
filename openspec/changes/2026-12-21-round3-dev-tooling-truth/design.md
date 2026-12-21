# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-923 | `openspec:archive change-b --issue <archived BUG-001>`（无 `--close`） | exit 0 改写归档卡 `fix:` change-a → change-b | `tests/checks/openspec/archive-change.test.ts` :: a link-only --issue refuses an archived card |
| BUG-924 | `run-silent.sh --timeout 1 sh -c 'sleep 20 & … wait'` | exit 124 但 grandchild 仍活着 | `tests/checks/dev/run-silent.test.ts` :: --timeout stops the whole process group |
| BUG-925 | `git mv` 被变异文件后 `mutants --changed-since` | git diff 只报目的路径 → 0 mutant selected，exit 0 | `tests/checks/quality/mutants.test.ts` :: --changed-since selects a renamed mutated file from its old path |
| BUG-926 | `coverage:gate --update` + 1 文件 lcov | ledger 121→1，exit 0；baseline-guard 不报删条目 | `tests/checks/quality/coverage-gate.test.ts` :: coverage --update refuses a partial lcov and leaves the ledger intact |
| BUG-927 | `checks/test/run.ts --lane spec --lane checks` | 过滤失效，4 lane 全跑（e2e/entry 也跑） | `tests/checks/test/suite-discovery.test.ts` :: multiple --lane flags run only the selected lanes |

## Context

- deterministic software plane；纯工具链（`tools/`、`checks/`、`tests/checks/**`），不触 shipped pack → `skip_specs: true`（`--no-spec`，无 x-conforms-to）。
- Checked rejected: `openspec/rejected/repo.md` R-030/R-054, `platform.md` R-001 — 无一条被复活。
- 依据: `_backlog/_archive/AGENTS.md`（history only）, `docs/engineering/testing.md`（baseline anti-relaxation / runner）, `tools/dev/run-silent.sh` 头注释的 timeout 契约。

## Goals / Non-Goals

- Goal: 5 条永久回归通过；工具只报告实际跑过/实际存在的证据，不静默放宽，不改归档历史。
- Goal: 修复在 owner 工具内；不触产品 spec / 不改 vendor/dsh。
- Non-Goal: 不改产品代码；不修其他 cluster；不做 drive-by 重构。

## Decisions

- **BUG-923**：`closeout()` 在任何 `--issue` 分支先拒 archived card（不只 `--close` 分支）；`linkCard` 不写归档卡。
- **BUG-924**：timeout 分支用独立 process group（`setsid` 或等价）+ `kill -- -PID`；等待子进程组结束；保留 exit 124 与 stderr 语义。
- **BUG-925**：`defaultChangedFilesSince()` 用 `--no-renames`（或展开 rename 两侧），旧+新路径都进 selectMutants。
- **BUG-926**：`--update` 在 lcov 覆盖不全时 fail closed、不写 ledger；`baselineRelaxationProblems` 报缺失的 per-file entry。
- **BUG-927**：`checks/test/run.ts` 的 targets 取选中 lane 的并集，不是全部 `files`。
- 全 5 卡：先写红测试（在未修树上断言失败），再改代码；不弱化现有测试。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| archive archived-card guard | live card link 正常 | archived card + --issue → 拒，不改历史 | 归档 change 的 issue 也拒 | 新 change 正常 | n/a | 幂等 |
| coverage --update guard | 完整 lcov 正常更新 | 部分/空 lcov → 拒、ledger 不变 | 旧 ledger 同判 | 新 ledger 同判 | n/a | 幂等 |
| mutants changed-since | 无 rename 正常选 | rename 旧+新路径都选 | n/a | n/a | n/a | 幂等 |
| runner lane filter | 单 lane 正常 | 多 lane 只选所选 lane | n/a | n/a | n/a | 幂等 |
| run-silent timeout | 正常完成 | 超时杀整个进程组 | n/a | n/a | n/a | 幂等 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| coverage ledger / runner | 不跟随 symlink（既有） | 不可读 → 报错、不改 ledger |

## Alternatives

- 拆成 5 个 change：用户明确要求少 change，且 5 卡共享同一 tooling-truth 规则；不采用。
- 只在文档提醒：没有 red test，不算修复；不采用。
- Promote to openspec/rejected/: no (local repair of existing requirements; no rejected route revived)

## Risks / Trade-offs

- 工具链修改可能影响现有测试：先跑 `pnpm test:checks` 全量，保留既有 green 行为。
- `run-silent.sh` 改 process group 要兼容 macOS/Linux：用标准 shell 构造。
- `--update` 收紧可能影响正常流程：完整 lcov 路径保持。

## Migration Plan

none

## Open Questions

none

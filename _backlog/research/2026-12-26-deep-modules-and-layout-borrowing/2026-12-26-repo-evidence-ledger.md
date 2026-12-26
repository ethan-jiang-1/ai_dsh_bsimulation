---
topic: deep-modules-and-layout-borrowing
intent: 记录本轮 02-deep-modules-and-layout 研究的三项只读实验、复跑命令、精确计数与主控复核结果，作为主报告与映射矩阵的证据底座
---

# 2026-12-26 证据台账：import graph · 热点 · 导航体检

> 基线 commit：`e3525694`（2026-12-26，`dsh-bizsim-pack@0.7.3`）。
> 本轮只读：未改产品源、测试、`openspec/`、`docs/`；未立 issue/change；未跑 `pnpm test` / live 模型。
> 命令默认在仓库根执行。三份脚本在 [candidates/](candidates/)。

## 1. 基线计数

| 维度 | 实测 | 命令 |
|---|---|---|
| `packages/bizsim-pack/src/**/*.{ts,tsx}` | **163 文件 / 64,115 行** | `git ls-files packages/bizsim-pack/src \| grep -E '\.(ts\|tsx)$' \| wc -l`；`... \| xargs wc -l \| tail -1` |
| 注册门禁 | **32**（`GATE_LIST`） | `checks/gates/index.ts:159-192` |
| `docs/**` 首屏 `Read when` | 0 缺失 | `for f in $(find docs -name '*.md'); do head -5 "$f" \| grep -q 'Read when' \|\| echo "$f"; done`（无输出） |
| 文档预算占用 | AGENTS **54**/100、`_backlog/AGENTS.md` 53/55、`openspec/AGENTS.md` 56/60（非空行） | `grep -cve '^[[:space:]]*$' <file>`；预算在 `checks/gates/process.ts:128-142` |
| `export *` barrel | **0** | `rg -n '^export \*' packages/bizsim-pack/src --glob '*.ts' --glob '*.tsx'` |
| `src/index.ts` 被源码 import | 0（唯一 src 提及是 `hitl/egress.ts:66` 的注释；25 个测试文件 import 它） | `rg -l "src/index\.ts" packages/bizsim-pack/src` |
| 本轮 churn 窗口 | `since 2026-12-01` = **1397 commits** | `git log --since='2026-12-01' --oneline \| wc -l` |

## 2. E1 · import graph（`candidates/import-graph-scan.mjs`）

```
node _backlog/research/2026-12-26-deep-modules-and-layout-borrowing/candidates/import-graph-scan.mjs
```

实测输出（首两行）：

- **value-only**（不含 `import type`）：`files=163 edges=944 SCCs=3 sizes=37,2,2`
- **all-static**（含 `import type`）：`files=163 edges=1015 SCCs=3 sizes=40,2,2`

三个 SCC（含 type 版）：

1. 40 文件的 `lib` 大块 —— 含 `state.ts`、`navigation.ts`、`check.ts`、`brief-*.ts`、所有 `gates/*.ts`、`ledger.ts`、`trace.ts`、`methods/*.ts` 等（完整列表由脚本打印）。
2. `host/session-link.ts ↔ host/ask-receipts.ts`（2）。
3. `host/typed-tools.ts ↔ host/retry-breaker.ts`（2）。

顶层目录边（all-static）Top：`lib→lib 449`、`client→client 280`、`cockpit→lib 81`、`host→lib 49`、`lib→shared 27`、`host→host 24`、`hitl→lib 19`、`cockpit→cockpit 18`、`client→shared 14`、`index.ts→host 11`。完整矩阵由脚本打印。

**反向边只有 4 条**：

```
lib/tamper-audit.ts -> host/trace-log.ts
lib/trajectory-diagnose.ts -> cockpit/process.ts
lib/trajectory-diagnose.ts -> cockpit/studio.ts
lib/trajectory-diagnose.ts -> host/trace-log.ts
```

读法：client 以外没有已宣布的顶层层规则；要加「lib 不得向上 import」今天就会红 4 条边 / 2 个文件；要加 no-circular 今天就会红 3 个 SCC、其中 40 文件的大块。**这不是一个可直接挂零债门禁的 before 状态**。

## 3. E2 · 热点（`candidates/hotspot-churn.sh`）

```
bash _backlog/research/2026-12-26-deep-modules-and-layout-borrowing/candidates/hotspot-churn.sh
```

`git log --since='2026-12-01' --format= --name-only -- 'packages/bizsim-pack/src/**'` → 只保留现存的 `.ts/.tsx`：

| # | 文件 | 改动次数 |
|---|---|---|
| 1 | `packages/bizsim-pack/src/hitl/egress.ts` | 32 |
| 2 | `packages/bizsim-pack/src/lib/state.ts` | 25 |
| 3 | `packages/bizsim-pack/src/host/workspace.ts` | 25 |
| 4 | `packages/bizsim-pack/src/cockpit/routes.ts` | 24 |
| 5 | `packages/bizsim-pack/src/lib/shell.ts` | 22 |
| 6 | `packages/bizsim-pack/src/cockpit/projection.ts` | 22 |
| 7 | `packages/bizsim-pack/src/shared/contracts.ts` | 21 |
| 8 | `packages/bizsim-pack/src/lib/ledger.ts` | 19 |
| 9 | `packages/bizsim-pack/src/lib/gates/panel.ts` | 19 |
| 10 | `packages/bizsim-pack/src/index.ts` | 18 |

交叉窗口（最近 250 个 commit，2026-12-22..26）Top 10 的顺序基本一致（`egress 32`、`state 25`、`workspace 25`、`routes 24`、`shell 22`、`projection 22`、`contracts 21`、`ledger 19`、`panel 19`、`index 18`）。两个窗口同向，说明热点不是窗口伪影。

**同触两文件的证据**（候选 1）：

```
comm -12 <(git log --format=%H --since='2026-12-01' -- packages/bizsim-pack/src/lib/shell.ts | sort) \
         <(git log --format=%H --since='2026-12-01' -- packages/bizsim-pack/src/hitl/egress.ts | sort) | wc -l
# 16
```

## 4. E3 · fresh-context hotspot walk

一次 `subagent hotspot-walk-02`（fresh context，非 fork，只读）。其逐候选报告在 [2026-12-26-hotspot-walk.md](2026-12-26-hotspot-walk.md)。

主控用 TypeScript AST 复核的计数：

- `shell.ts` 顶层 export 29 个（`rg '^export '`/AST）。
- `hitl/egress.ts` 从 `../lib/shell.ts` import **18** 个名字；`hitl/role-guard.ts` 1 个（`scanShellWriteTargets`）；`host/trace-log.ts` 1 个（`shellWriteTargets`）；`lib/tamper-audit.ts` 1 个（`shellWriteTargets`）。
- **egress-only = 18 − 1 = 17**（subagent 原报 15，已更正）。
- 测试直接 import 内部 helper：`tests/hitl/shell-parser-edge-cases.spec.ts:7-16` import 9 个（`SHELL_EXPANSION_OVERFLOW_WORD`, `ansiCQuoteEnd`, `pythonModuleWriteInfo`, `shellCodeOnly`, `shellLiteralFileWrites`, `shellScriptFilesOfStatement`, `shellStageOutputText`, `shellStatements`, `shellWriteTargets`）；`tests/hitl/round8-shell-guard.spec.ts:6` 直接 import `shellHeredocParts`。
- 关键坐标已点验：`shell.ts:60/497/732/1873/2040/2409`；`egress.ts:123/1229-1341/1497`；`role-guard.ts:467-469`；`openspec/rejected/run.md:107-113`（R-060 只管「不再扩静态 Bash 模拟器」）。
- 候选 2 坐标：`projection.ts:95`、`shared/contracts.ts:248,377`、`cockpit-surface-parity.spec.ts:132,242,299,331`（存在）。
- 候选 3 坐标：`workspace.ts:147,547,714,1056,1079,1132,1152,1195`（7 个公开解析入口 + `ownershipRefusalReason` 存在）。

## 5. 附加实验 · `brief.ts` facade 到底有没有被用

```
node _backlog/research/2026-12-26-deep-modules-and-layout-borrowing/candidates/brief-facade-imports.mjs
```

实测：`brief.ts: all=12 nonTest=4`；`brief-core.ts: 17/8`；`brief-readiness.ts: 7/3`；`brief-render.ts: 11/1`；`brief-crosscheck.ts: 2/1`。

- facade 的非测试 importer 4 个：`cockpit/cases.ts`、`lib/pack.ts`、`probes/eval/fixtures.ts`、`scripts/bsim/commands/brief.ts`。
- 非测试直接 import `brief-core` 的 8 个：`cockpit/projection.ts`、`hitl/egress.ts`、`brief-crosscheck.ts`、`brief-readiness.ts`、`brief-render.ts`、`brief.ts`、`gate-hints.ts`、`ledger.ts`。
- 17 个测试文件直接 import `brief-*` 内部；另有 8 个测试文件 import facade（`brief.ts: all=12`）。

读法：facade 的 "public brief surface" 注释没有被任何机械门禁保护，也不是实际唯一入口。候选，不是 bug；本轮不改。

## 6. 导航体检的临时命令（未存脚本）

- `AGENTS.md` 的 pnpm 命令：提取 `pnpm ([a-z][\w:-]*)`，14 个命令里 13 个能在 `package.json#scripts` 找到同名脚本；`pnpm install` 是内建命令。
- 全仓 Markdown（遍历 `docs/` / `openspec/` / `packages/` / `_backlog/research` 及根；排除 `node_modules`、`vendor`、`_backlog/_archive`、`runtime`；本轮 4 份新材料加入前为 567 篇）：本地链接 0 孤儿（每篇都被某篇链接）。该检查是临时 Python 扫描，未入仓、未作为门禁。
- docs 的 hop distance 从 `AGENTS.md` 算：1 跳 15 篇、2 跳 16 篇（经 `docs/README.md`）；无 >2 跳。

## 7. 本轮没跑什么

- 没跑 `pnpm test` / `pnpm test:mutants` / live Eval：本轮未改产品源，且不把静读当行为判定。
- 写完研究文件后跑过 `pnpm openspec:check`（PASS）与 `pnpm verify:fast`（30 gates PASS；skip `pack-artifact`、`pack-install`）。这两条只覆盖文档形状与静态门；不证明任何行为。
- 没跑 Design It Twice（没有人类锁定的 interface）。
- 没有用 web 搜索；02 的外部 GitHub 链接本轮未访问。

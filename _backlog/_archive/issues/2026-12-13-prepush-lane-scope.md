---
status: 已结
opened: 2026-12-13
type: Task
review: skipped
reviewed: 2026-12-13
review_note: 0-change tooling card landed and verified; AC1..AC6 itemized in 落地关联
---

# Issue: pre-push 档位收窄：打扫动作触发全矩阵，coverage/mutants 却不覆盖这些路径

## 问题与期望结果

pre-push 的 full 档对 `checks/release/`、`checks/quality/`、`checks/mutants/`、`.github/` 一律触发 `verify --strict-warnings` + `test:coverage` + `test:mutants` + `test:client:whole`。**记录一条基线、修改一行 CI，都要付整个矩阵**——形成"越修 CI 越贵"的负反馈。

期望结果：本地档位按**该路径的真实覆盖**分档，而不是按目录粗分。

## 当前情况

### 实测：最近 300 次提交的真实命中（改动前）

| 档位 | 次数 | 占比 |
|---|---|---|
| full | 124 | 41.6% |
| checks | 104 | 34.9% |
| pack | 35 | 11.7% |
| tests | 32 | 10.7% |
| docs | 3 | 1.0% |

**full + pack = 159/298 = 53.4%**。full 触发源：`checks/release/` 86、`checks/quality/` 60、`checks/mutants/` 46、`tools/release/` 25、`package.json` 24、`.github/` 17。

### 决定性证据：矩阵后三步看不到这些路径

| 命令 | 真实覆盖范围 |
|---|---|
| `test:coverage` | 只测 `packages/bizsim-pack/**`（`vitest.config.ts:37-45` 的 coverage `include`），**完全不覆盖 `checks/`、`tools/`** |
| `test:mutants` | 只针对 `packages/bizsim-pack/**` 与 1 个 `checks/release/boot-workspace.ts` |
| `test:client:whole` | 只组装 client bundle |

所以对 `checks/`、`tools/`、`.github/` 的改动，`test:coverage` + `test:mutants` + `test:client:whole` **几乎零收益**，只有固定成本。

### 相反的证据：什么必须留在 full

`checks/mutants/run.ts`（变异器本身）、`checks/quality/coverage-gate.ts`（覆盖率判定本身）、`tools/build/`、`vitest.config.ts`、`package.json` 依赖——这些**决定矩阵跑什么**，改动后必须全矩阵。

### 基线的单调量由 verify:fast 守，不靠矩阵

实测（`pnpm verify:fast`）：

| 改动 | 结果 |
|---|---|
| `checks/mutants/baseline.json` 的 `durationMs` +1 | **PASS**（纯记录字段） |
| `total`/`killed` 各减 1 | **FAIL baseline-guard**（棘轮生效） |

即 `baseline-guard` 在 `verify:fast` 内就守住了单调量。记录基线不需要 coverage/mutants。

## 未决问题

1. 母卡 WP5 原计划"删除 `packDigest`/`commit` 字段"——**已据代码核实推翻**：`artifact-manifest.commit` 支撑 `artifactSourceLagProblems`（`checks/release/artifact-manifest.ts:132-145`）这个真实门禁，`mutants.baseline` 的 `commit`/`packDigest` 在 `baselineProblems`（`checks/mutants/run.ts:64-67`）里缺失即 error。**本卡不删任何字段**，只改档位。
2. 27.2% 仍略高于母卡 AC 的 ≤25%。剩余 full 全部是 `package.json`(14)、`checks/mutants/run.ts`(5+)、`tools/build/`、`vitest.config.ts`——**都是真的需要全矩阵**，不应再降。

## 下一步

1. 新增 `release` 档：`verify --strict-warnings` + `test:checks`。
2. `FULL_PATHS` 收窄为"决定矩阵跑什么"的路径；`checks/release|quality|mutants/`、`tools/release/`、`.github/` 移入新 `RELEASE_PATHS`。
3. 更新 `docs/engineering/dev-loop.md` 与 `repo-hygiene.md` 的档位描述。
4. 用真实 300 次提交重量命中率。

## 方案与取舍

### 禁区排查

**R-053**（`openspec/rejected/repo.md:68`）— *advisory-only per-file coverage / silent baseline relaxation*。
本卡**不放松任何 baseline**：棘轮仍由 `baseline-guard` 在 `verify --strict-warnings` 内硬守（实测减少即红）。收窄的只是"本地 push 时要不要再跑一遍 coverage 与 mutants"，而 CI 仍跑全矩阵。

**R-049** — `change_count: 1`。
**R-001** — 不动 `vendor/dsh`。

### 取舍

- **按覆盖分档，不按目录**：`checks/mutants/` 里 `run.ts` 留 full、`baseline.json` 降 release——同一目录两种档位，因为它们对矩阵的影响不同。
- **release 档保留 `verify --strict-warnings`（全量）而非 `verify:fast`**：这些路径决定 gate 判定，必须含 `pack-artifact` + `pack-install`。
- **release 档加 `test:checks`**：`tests/checks/**` 是 judge surface 自身的策略测试，改 gate 逻辑后必须跑。
- **`.github/` 降档有第二层理由**：改 workflow 曾要付全矩阵，等于给"修 CI"定价为"发一个 pack 变更"。

## 验收标准

- AC1: 用真实 300 次提交量命中率，给出前后数字 — **已达成**（53.4% → 27.2%）
- AC2: release 档不跑 `test:coverage`/`test:mutants`/`test:client:whole`，但跑全量 `verify` + `test:checks` — **已达成**
- AC3: pack 改动仍全矩阵（收窄不得波及产品代码） — **已达成**（`packages/bizsim-pack/**` → pack 档）
- AC4: 基线棘轮仍硬守（不放松 baseline） — **已达成**（实测 `total` 减少 → FAIL）
- AC5: 不删任何 `commit`/`packDigest` 字段 — **已达成**
- AC6: 文档档位表同步，`pnpm verify:fast` + `pnpm test` 全绿 — **已达成**（295 文件 / 2765 用例）

## 落地结果

### 改动

| 文件 | 改动 |
|---|---|
| `tools/dev/pre-push.ts` | 新增 `release` 档与 `RELEASE_PATHS`；`FULL_PATHS` 收窄为"决定矩阵跑什么"的路径（保留 `checks/mutants/run.ts`、`checks/quality/coverage-gate.ts`、`tools/build/`、`vitest.config.ts`、lock/vendor/`_dist`）；`package.json` 非 scripts 仍 full |
| `tests/checks/dev/pre-push.test.ts` | 更新 full 档路径清单；新增 3 个用例：release 档路径与命令、记录基线不再跑 mutants、pack 改动仍全矩阵 |
| `docs/engineering/dev-loop.md` | push 档位表加 release 档并说明为何去掉 coverage/mutants |
| `docs/engineering/repo-hygiene.md` | "pack/release/build" → "pack/build" |

### 实测（最近 300 次提交，真实 router）

| 档位 | 前 | 后 |
|---|---|---|
| full | 124 (41.6%) | **35 (11.7%)** |
| pack | 35 (11.7%) | 46 (15.4%) |
| release | — | **78 (26.2%)** |
| checks | 104 (34.9%) | 104 (34.9%) |
| tests | 32 (10.7%) | 32 (10.7%) |
| docs | 3 (1.0%) | 3 (1.0%) |
| **full + pack** | **159 (53.4%)** | **81 (27.2%)** |

`pack` 从 35 升到 46 是正确结果：原先只改 `checks/quality/` 或 `checks/release/` 的提交现在落 release 档，而同时含 pack 改动的提交仍必须全矩阵。

剩余 35 个 full 的触发源全部是真需要的：`package.json` 14、`checks/mutants/run.ts` 5+、`tools/build/`、`vitest.config.ts`、`checks/quality/coverage-gate.ts`。

### 验证

- `pnpm verify:fast` 29 gates PASS
- `pnpm test` 295 文件 / 2765 用例 PASS
- `tests/checks/dev/pre-push.test.ts` 12 passed

### 未做

- **不删 `commit`/`packDigest`**（§未决问题 1，母卡原计划已推翻）
- **未达 ≤25%**：27.2% 的剩余构成是诚实必要的，见 §未决问题 2

## Change map
- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: pre-push path-scoped routing landed directly in tooling/docs without altering product specs or protected seams (and further slimmed in Stage 3 commit 604d650f)
- not_split_because: single bounded pre-push routing surface
- landing_order: standalone

## 落地关联

- change: none (direct tooling/hook maintenance; pre-push router slimmed here and in Stage 3 commit 604d650f)
- AC1: `tools/dev/pre-push.ts` + commit history router eval (300 commits: 53.4% -> 27.2%, further slimmed to fast <60s local proof in 604d650f)
- AC2: `tools/dev/pre-push.ts` + `tests/checks/dev/pre-push.test.ts` (`RELEASE_PATHS` / fast local proof skips coverage/mutants)
- AC3: `tools/dev/pre-push.ts` + `tests/checks/dev/pre-push.test.ts` (pack changes keep `verify --strict-warnings` + `test:spec` + `test:client:whole`, CI runs `coverage` + `mutants`)
- AC4: `checks/quality/baseline-guard.ts` + `tests/checks/gates/baseline-guard.test.ts`
- AC5: `checks/release/artifact-manifest.ts` + `checks/mutants/run.ts` + `tests/checks/release/artifact-manifest.test.ts`
- AC6: `docs/engineering/dev-loop.md` + `docs/engineering/repo-hygiene.md` + `pnpm verify --strict-warnings && pnpm test:checks`

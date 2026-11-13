---
status: 已结
opened: 2026-11-13
type: Task
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: Naming seam: spec/e2e/entry/test suffixes, non-overlapping; 113 renames; runner + docs agree; red control = spawn in a spec.
---

# Issue: 测试资产命名对齐 DSH：文件名就是证据类型

> 立卡：2026-11-13 ｜ 类型：Task ｜ 来源：research [dsh-test-strategy](../research/2026-11-13-dsh-test-strategy/README.md)
>
> **一句话**：人和 agent 只看文件名就该知道这是哪一类证据——`.spec` 是进程内、`.e2e` 是真实进程、`.entry` 是真实入口、`.test` 是门禁自己的测试；不靠目录猜、不靠打开看。
>
> **授权边界**：只改测试文件的命名、车道表与由此产生的引用；不改测试内容、不改产品行为、不改 vendor。

## 问题与期望结果

现在的后缀是 `*.test.mjs` / `*.proc.test.mjs` / `*.entry.test.mjs`，其中 `proc` 是自造词，`.proc.test.mjs` 还以 `.test.mjs` 结尾——一个朴素的 `*.test.mjs` glob 会把进程套件也选进来，必须靠 runner 的"最长后缀胜出"兜住。这与 DSH 的做法只算"形似"：DSH 的 `.spec.ts` / `.e2e.ts` / `.snapshot.ts` 是不重叠的，后缀自己就能选中车道，名字本身就说清了证据类型。

**期望结果**：后缀与 DSH 的词表对齐，且不重叠、自解释：

| 文件后缀 | 证据类型 | 命令 | 对应 DSH |
|---|---|---|---|
| `*.spec.mjs` | 进程内单元/契约 | `pnpm test:spec` | `*.spec.ts`（vitest unit） |
| `*.e2e.mjs` | 起真实进程（`bsim`、CLI、子进程） | `pnpm test:e2e` | `*.e2e.ts`（含 keyless built/process 套件） |
| `*.entry.mjs` | 真实浏览器 / 真 profile / 真 tarball | `pnpm test:entry` | DSH 的 web/built 入口面（按路径选） |
| `*.test.mjs`（仅 `tests/checks/`） | 门禁/政策自身的测试 | `pnpm test:checks` | `.github/**/*.test.mjs`（node:test 政策测试） |
| `*.snapshot.mjs`（未来） | 录制回放 | `pnpm test:snapshot` | `*.snapshot.ts` |
| `*.expected.e2e.mjs`（未来） | owner-local 期望输出 | `pnpm test:expected` | `*.expected.e2e.ts` |
| `*.perf.mjs` / `*.stress.mjs` / `*.bench.mjs`（未来） | 诊断/压力/基准，不进 required | 手动 | 同名 |

非重叠：`.spec.mjs`、`.e2e.mjs`、`.entry.mjs`、`.test.mjs` 互不包含；`.test.mjs` 只由 `tests/checks/` 路径拥有，且该路径下的文件必须用这个后缀。

## 当前情况

- 60 个 unit 文件、46 个 proc 文件、40 个 checks 文件（含 7 个 `.proc.test.mjs`）。
- `checks/test/lanes.mjs` 的车道 id 是 `unit` / `proc` / `entry` / `checks`；`package.json` 暴露 `test:unit` / `test:proc` / `test:entry` / `test:checks`。
- 改名会牵动：`docs/testing.md`、`tests/README.md`、`docs/spec-trace.md`、设计文档、live 卡、`tests/checks` 里的路径断言、`tests/contracts/client-harness.spec.mjs` 的套件清单、`doc-structure.spec.mjs` 的后缀推导。
- 归档区（`openspec/changes/archive`、`_backlog/_archive`）是历史，不重写。

## 未决问题

1. `pnpm test` 是否保持"跑全部车道"？DSH 的 `pnpm test` 只跑 unit。保持"全部"更安全（CI/pre-push 不会静默漏车道），并在政策页写明差异；如果要对齐，需要同时改 CI、pre-push 和文档。
2. `tests/checks/` 是否只允许 `.test.mjs`？建议是：路径拥有 + 后缀固定，两者一致，错配即红。
3. 未来的 `.snapshot.mjs` / `.expected.e2e.mjs` / `.perf.mjs` 现在只登记，不建空车道。

## 下一步

- 本卡 `待落地` 后开 change `test-asset-naming`：车道表、runner、113 个 `git mv`、脚本、文档、断言一次落。
- 改名是纯机械的：内容零变化，引用在同一 change 内更新。

## 方案与取舍

- **为什么不是只把 `.test` 改成 `.spec`**：那修不好重叠，也修不好"`proc` 是什么"；一次把四个后缀定清楚，比两次改名便宜。
- **为什么 `.e2e` 而不是 `.proc`**：DSH 的 e2e 车道本来就收 keyless 的 built/Loader/process 套件；`.e2e` 是它的原词，`proc` 是自造词。
- **为什么 `.entry` 不叫 `.entry.e2e`**：会与 `.e2e.mjs` 重叠，重蹈今天的覆辙；`.entry.mjs` 短、唯一、自解释。
- **为什么 `.test.mjs` 只留给 checks**：DSH 的 node:test 政策测试就是 `.test.mjs`；门禁测试与产品测试是两种资产，同名不同类才是混淆。
- **不做的**：不迁 vitest、不改测试内容、不建未来的空车道、不重写归档。

## 验收标准

1. 四个后缀互不重叠；`checks/test/lanes.mjs` 的 `LANES` 与 `docs/testing.md` 的表逐行一致。
2. `pnpm test:spec` 不含任何 `*.e2e.mjs` / `*.entry.mjs`；`pnpm test:e2e` 只含 `.e2e.mjs`；`pnpm test:checks` 只含 `tests/checks/*.test.mjs`。
3. 把一个 spawn 套件从 `.e2e.mjs` 改回 `.spec.mjs` → discovery 门红并指出 `calls bsim()`；改回绿。
4. `pnpm test` 仍 1,132 用例、0 skipped；`pnpm test:coverage` 仍 PASS；`pnpm verify:fast` 15 gates PASS。
5. 所有 live 引用（文档、spec-trace、卡、测试内的路径）指向新名字；归档区不动；`docs-links` 与 `openspec:check` 绿。
6. issue `test-evidence-shape` 的验收文字同步为 `.e2e.mjs` / `.entry.mjs`（它还是 `待落地` 的 live 卡）。

## Change map

- change_count: 1
- changes: `test-asset-naming`
- why_this_many: 一个命名面（后缀、车道表、命令、引用）必须同一 diff 落；拆开会出现"文件已改名、文档还指旧名"的过渡期。
- not_split_because: 后缀、runner 与文档是同一份契约的三种投影；分批只会让中间态的 glob 与门禁说谎。
- landing_order: `test-asset-naming`

## 落地关联

- change: `test-asset-naming` (archived 2026-11-13)

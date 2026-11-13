---
topic: dsh-test-strategy
intent: 给主分析的每个数字一条复算命令，并把 2026-11-12/13 波次的 bug 按"哪条检查本该红"归类，作为差距判断的原始证据
---

# 时点实测（2026-11-13）

两把尺子：DSH 侧锚在 `vendor/dsh` 的 `0.2.1-rc.5`（我们真正跑的宿主版本，不引二手转述）；我方锚在 HEAD 与其 JUnit/lcov 报告。所有命令在仓库根执行，`DSH` 指 `vendor/dsh`。

## 1. DSH 侧账本（实测，非转述）

| 层 / 资产 | 选择器 | 规模 | 复算 |
|---|---|---|---|
| Unit spec | `*.spec.{ts,tsx}`（packages/apps/scripts/website） | **2,150 文件 / 27,756 条 `it`/`test`** | `find packages apps scripts website -name '*.spec.ts*' \| wc -l`；`grep -rhE '^\s*(it\|test)(\.(skip\|each\|skipIf))?[({]' --include='*.spec.ts*' packages apps scripts website \| wc -l` |
| Real-API e2e | `*.e2e.ts`（排除 `*.expected.e2e.ts`、`client-browser.e2e.ts`） | 110 文件 | `find packages/*/*/tests apps/cli/tests apps/desktop/tests -name '*.e2e.ts' -not -name '*.expected.e2e.ts' \| wc -l` |
| Owner-local expected | `*.expected.e2e.ts` | 29 驱动 | `find apps/cli/tests apps/web/tests -name '*.expected.e2e.ts' \| wc -l` |
| Snapshot | `snapshots/**/snapshot.yml` | **250 场景 / 1,675 常规文件 + 7 符号链接** | `find snapshots -name snapshot.yml \| wc -l`；`find snapshots -type f \| wc -l`；`find snapshots -type l \| wc -l` |
| Web browser | `apps/web/tests/**/*.e2e.ts` | 190 文件 | `find apps/web/tests -name '*.e2e.ts*' \| wc -l` |
| Benchmarks | `*.bench.ts` / `*.bench.client.ts` | 10 文件 | `find benchmarks -name '*.bench*.ts' \| wc -l` |
| 运行配置 | `vitest*.config.ts` | 8 + `shared` | `ls vendor/dsh/vitest*.ts` |
| 覆盖门 | per-file 100%（statements/branches/functions/lines，`packages/*/*/src`） | `vitest.config.ts` 内联 thresholds | `grep -n "thresholds" vendor/dsh/vitest.config.ts` |
| 事故记录 | `docs/postmortem/0001..0004` | 4 篇 | `ls vendor/dsh/docs/postmortem/*.md` |
| 决策记录 | `.agents/notes/implemented/testing/` | **54 篇** | `ls vendor/dsh/.agents/notes/implemented/testing \| wc -l` |
| 成文政策 | `vendor/dsh/docs/testing.md` | **55 行 / 9 节** | `wc -l vendor/dsh/docs/testing.md` |

复算口径：`it`/`test` 行计数是声明点，`it.each` 展开后更多，所以是"可复现的近似规模"。上表与 `_digested/test-strategy` 的基线数字基本一致：该文写 2,150 文件 / 27,757 条 / 250 场景 / 1,682 个快照文件；我们数到 27,756 条（声明点口径的 ±1）与 1,675 常规 + 7 符号链接 = 1,682。**本表才是我们宿主版本的数**。

政策原文的三句关键句（`vendor/dsh/docs/testing.md`）：

- "How this repo tests, tier by tier, and the rules that keep a green suite meaningful."
- "Only the process is isolated... Own each acquired resource through teardown. A spec passing only alone has a test defect, not an unstable runner."
- "Every non-trivial model-, protocol-, or human-visible change adds or updates a keyless recorded-session scenario in the same PR; package, e2e, mock-only, and rationale evidence does not replace the assembled transcript."

## 2. 我方账本（HEAD + 报告实测）

| 层 / 资产 | 选中的方式 | 规模 / 实测 | 复算 |
|---|---|---|---|
| 全部测试 | `node --test` 一个 glob，五条目录前缀 | **153 文件 / 1,119 条 `test()` / 20,785 行** | `find tests -name '*.test.mjs' \| wc -l`；`grep -rh '^test(' tests --include='*.test.mjs' \| wc -l`；`wc -l tests/**/*.test.mjs` |
| 运行结果 | `pnpm test`（2026-11-13） | **1,126 通过 / 0 skip / 41.2s wall** | 见 `runtime/reports/test/junit.xml` 与命令输出 |
| 覆盖 | `pnpm test:coverage` | **lines 97.16 / branches 85.96 / functions 98.27；87 个产品文件；105s wall** | `runtime/reports/test/lcov.info` + `node checks/verify/coverage.mjs` |
| 覆盖门 | 总分支地板 85.5 + known 列表只要求"有记录" | **83 个文件在 known 列表** | `checks/quality/coverage-baseline.json`、`checks/quality/coverage-gate.mjs:60-90` |
| 客户端 | `src/client/**` **6,240 行 `.js`**（`client.js` 3,120 + `parts/` 17 个文件 3,120） | 不在插桩、不在 `static-shapes`；占产品 17,709 行的 **35%** | `wc -l packages/bizsim-pack/src/client/client.js packages/bizsim-pack/src/client/parts/*.js`；`checks/gates/product-files.mjs:29` 显式 filter |
| 模型可见面 | presets/skills/scaffold `.md`/`.yml` | **53 个文件；0 个组装快照** | `find packages/bizsim-pack/presets packages/bizsim-pack/scaffold -name '*.md' -o -name '*.yml' \| wc -l` |
| 会话夹具 | `snapshots/session/lead-l1.v1.jsonl` | 1 个合成夹具，只用来测**读取器** | `tests/lib/evidence/replay.test.mjs`、`tests/contracts/session-trace.test.mjs` |
| 仓库门 | `checks/` 17 个门（fast 15 + 2 个 pack 门） | `pnpm verify:fast` 15 PASS（2026-11-13） | `node checks/verify/verify.mjs --skip-pack` |
| CI | `release-canary.yml`：keyless（ubuntu+macOS）、dom-smoke（PR/dispatch）、dsh-page（仅 dispatch）、windows canary（非阻断） | 1 个 workflow / 4 个 job | `.github/workflows/release-canary.yml` |
| 需求→证据 | `docs/spec-trace.md`：176 条 requirement，逐条一行 | 由 `tests/contracts/spec-trace.test.mjs` 守 | `grep -c '^### Requirement:' openspec/specs/*/spec.md`（逐文件求和） |

补充口径：测试里"产品源"含 client 时，`client.js` 本身是加载器壳 + 生成物，`parts/` 是手写半；两者都不进覆盖与形状门，只有 `dom-smoke` 探针在真实浏览器里碰它们。

## 3. 成本：层是文档，不是结构

JUnit 的 `time` 是每个文件的 CPU 时间；同一轮 wall 是 41.2s（Node 并行跑文件），所以**文件时间之和 295.9s 才是真实工作量**。

| 观测 | 数值 | 复算 |
|---|---|---|
| 文件耗时中位数 | 0.118s | 解析 `junit.xml` 的 `<testsuite time>` |
| 单文件 >1s | 52 个 | 同上 |
| 单文件 >5s | 16 个 | 同上 |
| 最贵 10 个文件占总量 | 153.4s / 295.9s（**52%**） | 同上 |
| 最贵单例 | 6.65s（`tests/cli/lifecycle.proc.test.mjs` 一个用例） | `junit.xml` `<testcase time>` |
| `lib/` 里起子进程的文件 | **24 / 60**（直接 `bsim(`/`spawnSync` 的是 21 个，见 `tests/lib/README.md` 的被门禁锁住的清单；经 helper 间接触发的另有 3 个：`cockpit/cockpit`、`cockpit/new-case`、`state/state`） | `grep -rlE "initViaCli\|advanceViaCli\|runCli" tests/lib`；`tests/contracts/doc-structure.test.mjs` 的 "the lib map names every suite that drives the CLI" |
| `cli/` 起子进程 | 19 / 21 | 同上，`tests/cli` |
| `contracts/` 起子进程 | 0 / 20（grep 的 1 个命中是 `doc-structure.test.mjs` 在**检查**这份清单，不是起进程） | 同上，`tests/contracts` |
| 测试里的固定 sleep | 6 处（650/650/620/620/320/150ms） | `grep -rn "new Promise((resolve) => setTimeout" tests` |

结论：目录名（lib/contracts/cli/checks/installation）分的是**关切**，不是**成本或入口**。`lib/gates/did-settlement` 一条用例 5.8s，因为它每个用例都 `initViaCli` + `advanceViaCli` 五次——它是进程级测试，却住在"unit 味道"的目录里。

## 4. 断言面：文本是我们的主断言类型

| 观测 | 数值 | 复算 |
|---|---|---|
| 断言总数 | 4,034（`assert.equal` 1,948 / `match` 1,168 / `deepEqual` 293 / `ok` 259 / `throws` 183 / `doesNotMatch` 118 / …） | `grep -rhoE '\bassert\.[a-zA-Z]+' tests \| sort \| uniq -c` |
| 读产品源/preset/scaffold 再断言的测试文件（grep 代理，含少量注释命中） | 80 / 153 | `grep -rl "src/client\|src/lib\|presets/\|scaffold/\|SKILL.md" tests` |
| 客户端 hooks 用量 | `useState` 26 / `useEffect` 22 / `useRef` 2 | `grep -rhoE "use(State\|Effect\|Ref\|Memo\|Callback)" packages/bizsim-pack/src/client` |
| 客户端测试运行时 | 两套并存：`hookedReact`（**effects 空实现**）与 `hooksRuntime`（effects 真跑，配 6 处真 sleep） | `tests/helpers/client-bundle.mjs:11-26`、`tests/helpers/client-hooks.mjs:1-20` |
| 测试自身过静态门 | 否：`static-shapes` 只查产品文件，且 `productFiles` 排除 `src/client/**`；仓库无 lint | `checks/gates/static-shapes.mjs`、`checks/gates/product-files.mjs` |
| 客户端导出形态守卫 | 无：没有 `'default' in` 断言，假 loader 也不 unwrap；真实路径是 `bootClient`→Loader→`unwrapExports`（优先 `.default`） | `tests/helpers/client-bundle.mjs`；`vendor/dsh/packages/client/web/src/boot-client.ts`；`vendor/dsh/vendor/loader/src/index.ts:201` |

`hookedReact` 的原文注释就是它的边界："state keeps its initial value, effects never run"——22 个 useEffect 行为在这套 harness 下**结构上不可达**。

## 5. 漏检归类：26 张卡与三个复发

2026-11-12（23 张）+ 11-13（3 张）共 26 张 bug 卡，按根因分类：

| 类 | 数量 | 卡 |
|---|---:|---|
| **A 客户端异步/生命周期** | 13 | `bind-failure-no-retry`、`locale-retry-stale-after-switch`、`settings-locale-retry-after-unmount`、`settings-locale-save-race`、`settings-locale-write-failure-not-retried`、`settings-read-failure-no-retry`、`settings-locale-failure-invisible`、`settings-null-locale-drops-recorded`、`settings-post-missing-settings-resets`、`settings-write-failure-leaves-temp`、`settings-workspace-stale-after-session-clear`、`run-settings-entry-label-static`、`cases-open-owned-case` |
| **B 守卫判据缺口**（说"检查了"，但谓词不成立） | 6 | `workspace-guard-accepts-run-bundle`、`session-binding-steals-run`、`session-link-settles-before-case`、`doctor-skill-root-missing`、`posture-duplicate-table-ignored`、`coverage-posture-floor` |
| **C 生命周期/原子性** | 3 | `init-question-failure-leaves-run-set`、`init-writes-before-validation`、`h0-stop-leaves-goal-active` |
| **D 跨边界契约**（UI→CLI→状态） | 2 | `h0-run-language-not-following-ui`、`run-settings-custom-not-consumed` |
| **E 测试/工具自身** | 2 | `test-hermetic-home`、`utc-date-in-cards` |

**三个复发**（同一条检查面，修过一次又漏）：

| 复发 | 前一次 | 后一次 | 间隔 |
|---|---|---|---|
| doctor 的 skill-root 检查 | `2026-11-03-doctor-skill-root-unchecked` | `2026-11-12-doctor-skill-root-missing` | 9 天 |
| init 在创建 run set 前不校验 | `2026-11-04-init-writes-before-validation` | `2026-11-12-init-question-failure-leaves-run-set` | 8 天 |
| 覆盖率门的口径 | `2026-11-03-coverage-floor-counts-test-code` | `2026-11-12-coverage-posture-floor` | 9 天 |

复算：`ls _backlog/_archive/bugs/`，逐卡读 `## 根因`/`## 症状`。A 类 13 张的根因都涉及 `src/client/parts/*.js` 的 effect/timer/store 路径（部分同时对位到 host/route）——恰好是 harness 结构上看不见的那一半。

## 6. 返工比例（最近 60 个提交）

| 观测 | 数值 | 复算 |
|---|---|---|
| 碰产品代码的提交 | 19 | 逐提交看 `--name-only`，产品 = `packages/bizsim-pack/**` 且不在 `tests/` |
| 其中同时改测试 | 14（74%） | 同上 |
| 每个产品提交改的测试文件数（中位数） | 3 | 同上 |
| 只改测试/门禁的提交 | 15（25%） | 同上；门禁 = `checks/**` |

口径：`git log --format=... --name-only -60` 后按前缀分类；"测试"含 `tests/**`，"门禁"含 `checks/**`。这是**改动面**的比例，不是"浪费"的比例——功能落地带测试是应该的；值得警惕的是 25% 的纯资产提交和同一文件的高频返工。

## 7. 口径边界

- DSH 的数字是**声明点/文件数**，不是运行时执行次数；我方 `1,126` 是真实执行用例数。两者不可直接相比，比的是**形状**（层数、选择机制、入口真实性），不是数量。
- 我方 `test:coverage` 的 87 个文件是 `packages/bizsim-pack/**` 的可执行 JS，不含 client；'产品覆盖率'不等于'产品被证明'。
- JUnit 时间在 Node 并行下不可相加为 wall；本页只在"谁占工作量"这个用途上用它。
- 本页不评价 bug 修复质量，只回答"它漏过了哪一类检查"。

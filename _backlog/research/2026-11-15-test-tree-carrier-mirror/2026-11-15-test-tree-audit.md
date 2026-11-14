---
topic: test-tree-carrier-mirror
intent: 2026-11-15 的时点测量：四棵树的规模、测试→carrier 的对应质量、搬动代价与 DSH 对照，全部可复算
---

# 2026-11-15 时点测量

口径：仓库根，HEAD 已跟踪文件。工作区当时有并发改动（`dist-refresh` 的 1 个新套件、`state.mjs` 锁令牌、`export-dist.mjs`），未计入；文末单列一项。

## 1. 四棵树的规模

| 树 | 文件 | 行 | 结构 |
|---|---:|---:|---|
| `packages/bizsim-pack/src` | 82 `.mjs` | 13 439 | `lib` 36 平铺 · `lib/gates` 17 · `cockpit` 6 · `host` 3 · `hitl` 2 · `client` 18（+ 生成 `client.js` 3 233） |
| `packages/bizsim-pack/scripts/bsim` | 24 | 2 417 | `cli/args/env/workspace/profile-patch` 5 + `commands` 19 |
| `packages/bizsim-pack/presets` | 16 | — | 5 个 role × preset + 11 个 skill |
| `packages/bizsim-pack/scaffold` | 45 | 1 157 | 手册 4 + `templates/run` 41 |
| `checks/` | 66 `.mjs` | 8 927 | 13 个目录（gates 21 · release 19 · backlog 5 · openspec 5 · verify 4 · test 4 · audit 3 · quality 1 · build/evidence/mutants/report 各 1 · 根 1） |
| `tests/` | 165 套件 | 25 449（含 helpers） | `lib` 63 · `cli` 23 · `contracts` 21 · `checks` 52 · `installation` 5 · `evidence` 1 |

复算：`find packages/bizsim-pack/src -name '*.mjs' | wc -l`；`cat $(find checks -name '*.mjs') | wc -l`；`git ls-files 'tests/**/*.spec.mjs' 'tests/**/*.e2e.mjs' 'tests/**/*.entry.mjs' 'tests/**/*.test.mjs' | wc -l`。

## 2. 测试目录 → carrier

| 测试目录 | 文件 | 覆盖的 carrier | 质量 |
|---|---:|---|---|
| `lib/state` | 12 | `lib/{state,run-settings,navigation}` + `hitl/answers` + `commands/ledger` | 近似（组名只等于一个模块） |
| `lib/gates` | 16 | `src/lib/gates` 17 + `lib/{posture,publish,present-receipt,decisions}` | 目录精确；16 个里 3 个测的是 lib 根模块 |
| `lib/evidence` | 7 | `lib/{trace,session-log,research}` + `hitl/egress` | 近似（合并两个目录） |
| `lib/case` | 7 | `lib/case-*` + `pack-id` + `compat` | 近似（前缀，不是目录） |
| `lib/host` | 6 | `src/host` 3 | 目录精确；文件名不精确：套件 {host-apply, host-directory, host-publish, host-receipt, host-session-link, host-workspace} 对模块 {receipts, session-link, workspace}，2/6 同名 |
| `lib/cockpit` | 5（+ `fixtures.mjs` helper） | `src/cockpit` 6 | 目录精确；文件名 2/5 同名（`new-case`、`cockpit-process`↔`process`） |
| `lib/core` | 10 | 36 个平铺模块里的 8 个 | 无（成员无共同实现） |
| `cli` | 23 | `commands` 19 + `cli/args/env/workspace/profile-patch` | 近似（动词 ≠ 文件：`bsim trace` 在 `ledger.mjs`） |
| `contracts` | 21 | `docs/` / `presets/` / `src/client` / README 面 | 无（没有 carrier 叫 contract） |
| `checks` | 52 | `checks/` 13 个目录 | 近似：42 落位，10 不落位 |
| `installation` | 5 | 假 host（无源码 carrier） | 例外 |
| `evidence` | 1 | `snapshots/session` | 孤儿目录，README 无行 |

模块覆盖：36 个 `lib` 模块中 30 个被某个套件点名；6 个从未被点名：
`brief-core` `brief-readiness` `case-create` `read` `setup-record` `value`。

复算：`grep -rl "src/lib/<m>.mjs" tests --include='*.mjs'`（逐模块）；或运行
`node --input-type=module -e "…"` 统计 `tests/lib/*/*.mjs` 的 import 目标。

## 3. `tests/checks` 的落位

按“它 import 的是哪个 `checks/` 目录的脚本”分类：

| 家族 | 套件（可跨家族） |
|---|---:|
| `gates/` | 16 |
| `release/` | 9 |
| `test/`（runner/framework） | 4 |
| `audit/` | 3 |
| `openspec/` | 3 |
| `backlog/` | 3 |
| `quality/` | 1 |
| 无家族 import | 14：`archive-authority` `coverage-scope` `dev-headless` `distribution-contract` `e2e-preflight` `engine-range-authority` `fresh-start` `install-surface` `manual-shape` `probe-report` `profile-patch-writer` `readme-facts` `readme-manual-commands` `terms` |

38 个已跟踪文件落在至少一个家族（16+9+4+3+3+3+1 = 39 个归属，1 个文件跨两个家族）；`terms.test.mjs` 只 import 根上的 `checks/terms.mjs`，所以计入“无家族”。

同名率：52 个里 19 个与 `checks/` 脚本同名（`complexity` `terms` `static-shapes`…），其余靠聚合文件或改名。

复算：`for f in tests/checks/*.test.mjs; do grep -o "checks/[a-z]*/[a-z-]*.mjs" $f | head -1; done`。

## 4. 搬动代价

| 位置 | 规模 | 复算 |
|---|---|---|
| `docs/spec-trace.md` | 182 行；77 个被点名的 proof 文件：lib 42 · cli 17 · contracts 8 · installation 3 · checks 7 | `grep -o 'tests/[^`]*\.mjs' docs/spec-trace.md \| sort -u \| wc -l` |
| `docs/` 里的 `tests/lib|tests/contracts` 引用 | 148 处，8 个文件 | `grep -rn 'tests/lib\|tests/contracts' docs --include='*.md' \| wc -l` |
| `package.json` 显式测试路径 | 7 个（`test:bilingual`） | `grep -n 'tests/' package.json` |
| `openspec/schemas/bizsim/schema.yaml` | 点名 `tests/checks/lane-ssot.test.mjs` | `tests/checks/lane-ssot.test.mjs` |
| `docs/testing.md` | lane 表写 `tests/checks/*.test.mjs` | 同上 |
| `tests/contracts/doc-structure.spec.mjs:142` | 写死七个组名 + 禁止 `tests/lib` 平铺 | 自证 |
| `doc-structure.spec.mjs:196-212` | 内联测试路径只查 **4** 份 README（`tests/README.md`、`tests/lib/README.md`、`packages/bizsim-pack/src/README.md`、`src/client/README.md`）；`docs/**` 不在其中 | 自证 |
| `docs/**` 与 `_backlog/research/**` 的内联 `` `tests/...` `` | 由 `docs-links` 走查（含活跃 openspec、tests、研究题；只排除 `_backlog/_archive`）；本页列出的现存路径在搬迁后会让它变红 | `checks/gates/docs-links.mjs` |
| `tests/contracts/client-harness.spec.mjs:9-15` | 写死 5 个 `tests/contracts/cockpit-*.spec.mjs` 路径；`contracts/` 解散时先断 | 它自己 |
| `tests/checks/lane-ssot.test.mjs:31` | 断言 `schema.yaml` 含 `tests/checks/lane-ssot.test.mjs`；搬进 `tests/checks/test/` 会同时打破断言与 schema | 它自己 + `schema.yaml` |
| `tests/contracts/spec-trace.spec.mjs:92-108` | 禁止 run-gates 的 proof 与 mutant suite 指向 `tests/lib/core/`；core 平铺后该正则不再命中任何文件，围栏失效 | 它自己 |
| `checks/test/lanes.mjs` | `tests/checks/` 是 path-owned 前缀；子目录由 `startsWith` 判定，**无需改 runner** | `sed -n 78,95p checks/test/lanes.mjs` |

## 5. 源码侧的重名与闭包

12 个重复 basename（`brief` `calc` `cases` `check` `compat` `ledger` `pack` `process` `research` `settings` `trace` `workspace`）；`workspace` / `brief` / `cases` 各 3 份。

沿 `import` 计算闭包（理解一个模块要打开的文件数）：`state` 10 · `ledger` 13 · `brief` 14 · `pack` 15 · `trace` 15 · `publish` 16。CLI 侧：`lifecycle` 49 · `check` 41 · 19 个动词的并集 76。

复算：对每个文件取 `/'\.\/([a-z0-9-]+)\.mjs'/g` 的内部依赖，递归求并集。

## 6. 与 DSH 的对照

- `packages/*/*` 下 337 个 `tests/` 与 `src/` 同级；`packages`/`apps` 下 1 997 个 `*.spec.ts*`，**0 个落在 `src/` 里**。
- 子目录镜像 `src` 的子目录：`webworker-runtime/tests/{client,compile,node,polyfill,shell,storage,transport}` ↔ `src/{client,compile,module-system,node,polyfill,shell,storage,transport}`；没有对应子目录的模块拍平成 `tests/<module>.spec.ts`。
- 仓库级脚本 `scripts/`：338 个文件平铺；141 个 `*.spec.ts` 中 106 个与同名模块并置，35 个跨脚本的留在 `scripts/` 根，只有 2 个用 `scripts/tests/` 这个孤儿池。
- lane 由配置 glob 选（`packages/*/*/tests/**/*.spec.ts` 等），不靠目录名。

复算：`find packages apps -maxdepth 3 -type d -name tests | wc -l`；`find packages apps -path '*/src/*' -name '*.spec.ts*' | wc -l`；`ls scripts/*.ts | wc -l`。

## 7. 复核记录（2026-11-15）

独立复核代理（subagent `3981d76c`）按“只报缺陷”复验，下列六条成立并已修：

1. **lane 不靠目录**：`assignLane('tests/gates/x.test.mjs')` 仍返回 checks——`.test.mjs` 是 suffix。原稿“留在 `tests/checks/` 才保住 lane”错误；已改为地址约定。
2. **doc-structure 只查 4 份 README**；`docs/**` 与 `_backlog/research/**` 的内联路径由 `docs-links` 查。
3. **lib 平铺不是 36↔36 双射**：63 个套件里 20 个与模块同名；残余 36 个里 15 个同名、21 个模块无同名套件。已改为“文件名 = subject + coverage 守卫”。
4. **计数与评级**：`tests/lib` 63；checks 家族静态 import 38/52（14 个不落，其中 2 个只 import 根 `terms.mjs`）；`lib/host`、`lib/cockpit` 只是目录精确，文件名 2/6、2/5 同名。
5. **spec-trace 围栏会失效**（`tests/lib/core/` 正则）——已列入代价表与阶段 3 风险。
6. **代价表漏项**：`client-harness` 写死 5 个契约路径；`lane-ssot` 与 `schema.yaml` 自引用。

复核同时确认为真、未改：`vendor/dsh` 337 个 `tests/`、`src/` 下 0 个 spec、1 997 个 spec；spec-trace 77 个 proof（42/17/8/3/7）；docs 148 处引用；七组钉死与禁止平铺。

## 8. 并发改动（未计入）

本页写作时工作区另有：`?? checks/release/dist-refresh.mjs`、`?? tests/checks/dist-refresh.test.mjs`、`M packages/bizsim-pack/src/lib/state.mjs`（锁令牌）、`M checks/release/export-dist.mjs`、`M checks/test/run.mjs`（spec lane 的 loader 预检）等 9 项。它们与目录议题无关，但 `tests/checks` 的计数会从 52 变成 53。

---
topic: gate-network-effectiveness-and-economics
intent: 记录 2026-12-09 这一时点的门禁/测试/变异资产实测基线、复算命令，以及两条可当场复现的“账本可自签”实验
---

# 门禁与回归资产实测基线（2026-12-09）

时点记录，不随代码演进更新。基线提交 `e32557dd`（`feat(gates): freeze the tracked root layout behind a human decision`），
工作树当时有一处未提交改动 `packages/bizsim-pack/src/cockpit/routes.ts`（不属于本轮，未触碰）。
所有数字都能用本页命令在目标提交上重算；读这页时请记住：**只要有分母，绿灯就还值钱。**

## 一、门禁层

`GATE_LIST` 注册 31 门，串行执行。`runtime/reports/verify/latest.json` 逐门 `durationMs` 合计 **29.5s**。

| 门 | 秒 | 门 | 秒 |
|---|---|---|---|
| `pack-install` | 11.74 | `pack-artifact` | 0.45 |
| `openspec` | 5.72 | `docs-links` | 0.38 |
| `static-shapes` | 4.59 | `document-only` | 0.34 |
| `lint` | 2.89 | `hygiene` | 0.34 |
| `node-next-types` | 1.36 | `verify-no-unknown-casts` | 0.33 |
| `export-jsdoc` | 0.50 | `surface` | 0.31 |

前三门占 74%。`verify:fast` 跳过 `pack-artifact` / `pack-install`，约 18s。

```sh
pnpm verify                                   # 写 runtime/reports/verify/<stamp>.json
node -e "const r=require('./runtime/reports/verify/latest.json');\
console.log(r.gates.length, r.gates.reduce((s,g)=>s+g.durationMs,0))"
```

已知的报告缺陷：`checks/verify/verify.ts` 把 `startedAt` 写成报告生成时刻，wall-clock 无法从报告恢复，只有逐门之和可信。

## 二、证据层

| 车道 | 套件 | 声明用例 | 执行用例 | 单趟 |
|---|---|---|---|---|
| `spec` | — | — | 1376 | 140.2s |
| `checks` | — | — | 688 | 141.7s |
| `e2e` | — | — | 568 | **745.2s** |
| `entry` | — | — | 1 | ~0s |

`checks/test/suite-census.json` 记 **277 个套件 / 2918 个声明用例**，用例数是用例级棘轮：少一个用例、改一条车道、
新增未登记套件都会红（`checks/test/lanes.ts` 的 `censusErrors`）。e2e 最贵的三个：`snapshot-scenarios` 79.5s、
`cli/concurrency` 54.9s、`cli/setup-data` 46.7s。

```sh
pnpm test:spec && pnpm test:checks && pnpm test:e2e
node -e "const c=require('./checks/test/suite-census.json').suites;\
console.log(Object.keys(c).length, Object.values(c).reduce((s,e)=>s+e.tests,0))"
```

## 三、变异与债账

| 资产 | 现状 |
|---|---|
| `checks/mutants/baseline.json` | `total 61 / killed 61 / survivors []`，`durationMs 394643`，记 `commit` + `packDigest` |
| `checks/quality/coverage-baseline.json` | `branchFloor 82` / `clientBranchFloor 66` / `lineAllowance 2`（client 5）/ **104 个文件的逐文件 `maxUncovered`** |
| 新文件预算 | host 8 行、client 12 行未覆盖（`baseline-guard.ts` 的 `NEW_FILE_MAX_UNCOVERED`） |
| `checks/quality/complexity-budget.json` | `max` + `allow` |
| `checks/quality/mjs-legacy-baseline.json` | `permanentJs` / `permanentSh` / `legacy` 闭集 |
| `docs/reference/spec-trace.md` | 157 行，需求 → `path :: title` 的精确证明，`tests/contracts/spec-trace.spec.ts` 守着 |

```sh
pnpm test:mutants -- --list
pnpm check:baseline-guard
```

## 四、抑制标记

在 `packages checks tools probes snapshots tests` 六个根下实测：

| 族 | 处数 |
|---|---|
| `oxlint-disable` | 0 |
| `v8 ignore` | 0 |
| `jscpd:ignore` | 0 |
| `@ts-expect-error` | 0（唯一命中在 `tests/checks/gates/static-shapes.test.ts` 的断言字符串里） |

```sh
git grep -nE 'oxlint-disable|v8 ignore|jscpd:ignore|@ts-expect-error' -- packages checks tools probes snapshots tests
```

禁绝来源是 `checks/gates/static-shapes.ts` 的 `FORBIDDEN_SUPPRESSION`：`@ts-ignore|@ts-expect-error|@ts-nocheck` +
`eslint-disable` 三形态。**这份名单不含 `oxlint-disable` / `v8 ignore` / `jscpd:ignore`**——0 处是“没人用”，
不是“用不了”。`.oxlintrc.json` 的 `reportUnusedDisableDirectives: "warn"` 只拦“没用上的豁免”。

## 五、Lint 规则集

`.oxlintrc.json`：`categories.correctness = off`（全量 `correctness` 默认关，只开显式清单），`typeAware: true`，
6 个 override，**101 条显式规则，92 条 error、9 条 off**。没有规则集指纹，任何一条 `error → warn/off` 都不会让 `lint` 门变红。

```sh
node -e "const c=require('./.oxlintrc.json');let n=0,l={};\
for(const o of c.overrides){const r=o.rules||{};n+=Object.keys(r).length;\
for(const v of Object.values(r)){const k=Array.isArray(v)?v[0]:v;l[k]=(l[k]||0)+1}}\
console.log(n,JSON.stringify(l))"
```

## 六、缺陷逃逸账本

`pnpm probe:escape-rate -- --days 400`（只读，不阻塞）：

- 698 张 bug 卡（全部已归档），P0/P1 355 张（50.9%）；
- 96.4% 能指到一条“本该红的检查”，96.4% 有永久回归，91.5% 有 prove-red / 变异证据；
- 逃逸屏障分布：`client-and-host-ui` 203、`test-blindspot-other` 127、`gates-and-contracts` 119、
  `containment-and-fs` 104、`cli-and-e2e` 71、`host-state-and-concurrency` 49、未归属 25。

这是 DSH 自认的“盲区③：有结果汇总、没有效力账本”，我们已经有；但它目前是 `show`，不进 `verify`。

## 可复现的绕过实验

### ① 受保护账本的放松检查没有接线

`checks/gates/index.ts` 第 130 行注册 `checkBaselineGuard(root)`，不传 `baseRef`；全仓无任何地方设置
`BSIM_BASELINE_BASE`（`grep -rn BSIM_BASELINE_BASE` 只有 `baseline-guard.ts` 实现处一处）。

```sh
# 造一份离线账本树，把 args.ts 的 maxUncovered 从 4 放宽到 44
mkdir -p /tmp/bg-demo/checks/{quality,mutants,test}
cp checks/quality/coverage-baseline.json checks/quality/complexity-budget.json /tmp/bg-demo/checks/quality/
cp checks/mutants/baseline.json /tmp/bg-demo/checks/mutants/
cp checks/test/suite-census.json /tmp/bg-demo/checks/test/
node -e "const fs=require('fs'),p='/tmp/bg-demo/checks/quality/coverage-baseline.json';\
const b=JSON.parse(fs.readFileSync(p,'utf8'));b.files['packages/bizsim-pack/scripts/bsim/args.ts'].maxUncovered=44;\
fs.writeFileSync(p,JSON.stringify(b,null,2))"

npx tsx checks/quality/baseline-guard.ts --root /tmp/bg-demo
# → baseline-guard: PASS      ← 这就是 pnpm verify / CI 走的路径

# 同一个输入喂给纯谓词（未被入口调用）
npx tsx -e "import {baselineRelaxationProblems} from './checks/quality/baseline-guard.ts'; \
const fs=require('node:fs'); \
const base=JSON.parse(fs.readFileSync('checks/quality/coverage-baseline.json','utf8')); \
const cur=JSON.parse(fs.readFileSync('/tmp/bg-demo/checks/quality/coverage-baseline.json','utf8')); \
console.log(baselineRelaxationProblems({base:{coverage:base},current:{coverage:cur}}))"
# → [ '... maxUncovered raised 4 -> 44 (protected baseline relaxation: ...)' ]
```

结论：**判断存在、判据正确、入口没接**。同一形状影响 `coverage-baseline.json`、`complexity-budget.json`、
`mjs-legacy-baseline.json`、`no-unknown-casts.baseline.json`、`plugin-entry-exports.baseline.json`、
`client-domain-graph.baseline.json`、`suite-census.json`、`mutants/baseline.json`。

### ② 抑制族只禁一半

`static-shapes` 的 `FORBIDDEN_SUPPRESSION` 不匹配 `oxlint-disable`。因此在产品文件里加一行
`// oxlint-disable-next-line sonarjs/no-identical-functions` 属于“有被用到的豁免”，`reportUnusedDisableDirectives`
不会报，`static-shapes` 不会报，`pnpm verify` 全绿。（本轮只做静态判定，未落盘，避免污染工作树。）

## 复算清单

```sh
pnpm verify
pnpm test:census
pnpm test:mutants -- --list
pnpm probe:escape-rate -- --days 400
git grep -nE 'oxlint-disable|v8 ignore|jscpd:ignore|@ts-expect-error' -- packages checks tools probes snapshots tests
grep -rn BSIM_BASELINE_BASE --include='*.ts' --include='*.yml' --include='*.sh' . | grep -v node_modules | grep -v vendor/
```

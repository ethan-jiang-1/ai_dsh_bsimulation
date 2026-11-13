---
topic: test-inventory
intent: 记录 2026-11-13 的测试资产与耗时基线，让后续"变快/变慢"能被复算，而不是靠印象
---

# 2026-11-13 测试资产盘点

> 环境：macOS（darwin），Node v22.23.1，pnpm workspace；`DSH_HOME` 由 shell 提供，
> 指向 `$HOME/.dsh`。所有命令在仓库根执行。
>
> 本页是**时点记录**，不是结论；结论与处置见 [test-asset-fence.md](test-asset-fence.md)。

## 1. 规模

| 目录 | 文件 | 用例 | 行数 |
|---|---:|---:|---:|
| `tests/lib/` | 60 | 531 | 9,349 |
| `tests/contracts/` | 19 | 155 | 2,983 |
| `tests/checks/` | 46 | 281 | 4,724 |
| `tests/cli/` | 21 | 192 | 3,350 |
| `tests/installation/` | 5 | 22 | 413 |
| **合计** | **151** | **1,122** | **20,819** |

`tests/lib` 分组：state 12 / gates 15 / evidence 7 / case 7 / host 6 / cockpit 5 /
core 8。

调用面：

- 41 个文件出现 `bsim([...])`，共 448 个调用点；
- 27 处 `spawnSync(` / `spawn(`；
- `tests/lib/README.md` 列出的"由 CLI 驱动的 lib 套件"有 23 个，由
  `tests/contracts/doc-structure.test.mjs` 守住清单与源码一致；
- 9 处 `setTimeout` / `sleep`，其中 5 处是 `cockpit-settings-client` 的 320–650ms
  真实等待（约 2.9s）；
- `loadBundle` 有 5 处定义（4 个契约文件各一份 + `client-hooks` helper 一份）；
  `textOf` 有 4 处（4 个契约文件各一份）；
- `tests/helpers/client-hooks.mjs` 只被 1 个文件使用。

## 2. 墙钟

同一台机器、同一套 1,122 个用例，各跑两次；每次 `pnpm test` 都会重写
`runtime/reports/test/junit.xml`，所以下表每次的数字来自当次运行的副本：

| # | 场景 | 墙钟 | JUnit 合计 | 最慢单用例 |
|---|---|---|---:|---:|
| 1 | 真实 home，冷 | 157.3s（2m37.260s） | 501.0s | 142.3s |
| 2 | 真实 home，热 | 122.9s（2m2.915s） | 430.9s | 105.7s |
| 3 | 空临时 home | 31.4s（Node duration；墙钟 32.4s） | 195.8s | 4.8s |
| 4 | 空临时 home，再跑 | 38.5s（Node duration；墙钟 39.3s） | 257.8s | 4.9s |

四次都是 `tests 1122 / pass 1122 / fail 0`。比值 3–5×；**不要引用单一 157s 或单一
5× 当常数**。

JUnit 的 `time` 语义：根节点 total = 各 `<testsuite>` 之和 = 各 `<testcase>` 之和，
三者相等；它按文件并行、区间重叠，所以大于墙钟（例如 501s vs 157s）。它适合回答
"哪两个用例最贵"，不适合回答"整轮多快"。

```sh
time pnpm test
# 真实 home：157.3s / 122.9s（两次）

EMPTY=$(mktemp -d)
time env DSH_HOME="$EMPTY" pnpm test
# 空 home：31.4s / 38.5s（Node duration）
```

单用例复现（背靠背，因果最干净）：

```sh
# 真实 home：68.3s 墙钟
node --test --test-name-pattern="writeTrace derives" tests/lib/evidence/trace.test.mjs

# 空 home：0.25s 墙钟（用例本身 0.14s）
env DSH_HOME="$(mktemp -d)" node --test --test-name-pattern="writeTrace derives" tests/lib/evidence/trace.test.mjs
```

两个热点用例：

| 用例 | 真实 home（冷 / 热） | 空 home |
|---|---:|---:|
| `tests/cli/surface.test.mjs` :: session link, feedback, trace, and the trace gate are wired | 142.28s / 105.71s | 0.91s |
| `tests/lib/evidence/trace.test.mjs` :: writeTrace derives TRACE.md in place | 138.17s / 104.22s | 0.04s |

两次真实 home 运行里，这两个用例合计 280.5s / 210.0s，占 JUnit 合计的 56% / 49%。

真实 home 下 ≥1s 的用例 65 个（第一次）/ 未知（第二次未单独统计），合计 399s；
空 home 下 52 个，合计 93.3s。剩余热点（空 home）：`did-settlement` 4.8s（8 个变体
各 spawn 一次）、`openspec-config` 4.1s、`cli/concurrency` 3.4s（2s 锁 deadline）。

另测一次 CLI 启动成本：`node packages/bizsim-pack/scripts/bsim/cli.mjs --help`
冷 0.456s、热 0.102s。448 个 spawn 调用点的 CPU 量级约 45–90s，但墙钟影响远小于
上表两个用例。

## 3. 真实 home 的规模（为什么慢）

| 观测 | 值 |
|---|---:|
| `~/.dsh/sessions` 下的组目录 | 43 |
| `session.v4.jsonl*` 文件 | 3,926 |
| 目录大小 | 3.6 GB |

`findWorkspaceSessions` 对每个日志做 `summarizeSessionLog`，读 cwd / preset /
父子关系；3.6 GB 的解压与解析就是单用例 40–68 秒的来源。不是测试逻辑慢，是输入
不可控。

同一个扫描也在产品路径上：

- `traceFacts()` 无条件调用 `childSessionsForRun()` → `findWorkspaceSessions()`；
- `freezeTraceSummary()` 在 run 转 `closed` 时调用（`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs:168`）；
- `bsim trace` / `check --gate trace` 走同一路径；
- `bsim trace --orphans`（`ledger.mjs:77`）本来就需要全量发现，优化时必须保留。

## 4. 覆盖

`pnpm test:coverage`（最近一次，2026-11-13 11:16）：

| 指标 | 值 | 门槛 |
|---|---:|---:|
| 行 | 97.17%（11,469 行） | 90% |
| 分支 | 85.97%（4,418 分支） | 85% |
| 函数 | 未汇总（由 lcov 提供） | 90% |
| 插桩文件 | 87 | — |

- 插桩范围 `packages/bizsim-pack/**`，排除生成的 `bsim-data-*` 夹具树；
- `packages/bizsim-pack/src/client/client.js` **不在**范围：以文本加载，客户端一半
  的产品代码无覆盖率数字；由 `client-parts` / `cockpit-*` 契约与 `dom-replay` 覆盖。
- 低分支文件（供后续选点，不是缺陷清单）：`start.mjs` 42.9%、`ledger.mjs` 64.7%、
  `setup.mjs` 71.1%、`profile-patch.mjs` 77.3%、`routes.mjs` 78.6%、
  `session-link.mjs` 88.2%。

## 5. 需求追踪

`docs/spec-trace.md` 当时 169 行（169 条需求）：

| 证明类型 | 条数 |
|---|---:|
| `tests/lib/**` | 103 |
| `tests/cli/**` | 37 |
| `tests/contracts/**` | 16 |
| `tests/checks/**` | 10 |
| `tests/installation/**` | 3 |
| `human:`（带理由） | 6 |
| probe / e2e | 0 |

`tests/contracts/spec-trace.test.mjs` 校验：需求与行一一对应；证明文件存在；文件
文本里含该测试名；`human:` 的理由至少 20 字符。它证明的是**可追溯**，不是
"测试真的覆盖了这条需求"——后者只能读测试。

## 6. 端到端与发布资产

| 资产 | 入口 | 需要 | 成本 |
|---|---|---|---|
| `probes/e2e/dom-replay.mjs` | `pnpm test:page` / PR `dom-smoke` | Chrome | 秒级 |
| `probes/e2e/dsh-page.mjs` | dispatch | 真 npm `dsh` + Chrome | 十秒级 |
| `probes/e2e/session.mjs` | 人工 | 真 Web 构建 + Chrome + 模型 | 分钟级 |
| `probes/e2e/page-replay.mjs` / `decision-signedin.mjs` / `cockpit-shot.mjs` | 人工 | Chrome / 会话 | 秒–分钟 |
| `probes/cdp/page-probe.mjs` | 人工 | Chrome | 秒级 |
| `probes/session/*` | 人工 | DSH / 模型 | 分钟级 |
| `pnpm verify` 的 `pack-artifact` / `pack-install` | pre-push / CI / release | 真 tarball / 临时 home | 十秒–分钟 |
| `pnpm release:preflight` | release | 真安装 / 升级 / 卸载 | 分钟级 |

CI（`.github/workflows/release-canary.yml`）：keyless 矩阵 ubuntu + macos 各跑
`pnpm verify` 与 `pnpm test:coverage`；`dom-smoke` 在 PR 跑 Chrome；`dsh-page` 在
dispatch；Windows 数据路径 canary 可选、不阻塞。

## 7. 复算片段

```sh
# 每个测试文件的耗时（JUnit）
node --input-type=module -e '
import fs from "node:fs";
const xml = fs.readFileSync("runtime/reports/test/junit.xml","utf8");
const re = /<testsuite name="([^"]*)" tests="(\d+)" failures="(\d+)" time="([0-9.]+)"/g;
const rows=[]; let m;
while ((m = re.exec(xml))) rows.push({file:m[1], n:+m[2], f:+m[3], t:+m[4]});
rows.sort((a,b)=>b.t-a.t);
for (const r of rows.slice(0,20)) console.log(r.t.toFixed(1), r.file);
'

# 单用例耗时
node --input-type=module -e '
import fs from "node:fs";
const xml = fs.readFileSync("runtime/reports/test/junit.xml","utf8");
const rows=[...xml.matchAll(/<testcase ([^>]*)\/>/g)].map(x=>{const a=x[1];return {
 name:/name="([^"]*)"/.exec(a)?.[1], file:/classname="([^"]*)"/.exec(a)?.[1],
 t:+(/time="([0-9.]+)"/.exec(a)?.[1]||0)};});
rows.sort((a,b)=>b.t-a.t);
for (const r of rows.slice(0,20)) console.log(r.t.toFixed(2), r.file, "::", r.name);
'

# 覆盖汇总
node --input-type=module -e '
import fs from "node:fs";
const t=fs.readFileSync("runtime/reports/test/lcov.info","utf8");
const sum=(k)=>{let n=0;for(const m of t.matchAll(new RegExp("^"+k+":(\\d+)$","gm")))n+=+m[1];return n};
console.log({line:100*sum("LH")/sum("LF"), branch:100*sum("BRH")/sum("BRF")});
'
```

## 8. 没测到的

- 未跑完整 `pnpm verify`（含 `pack-install`），所以 E 类的真安装耗时不在本页；
- 未跑任何 Chrome probe / 模型轮；D 类耗时引用的是其文档与 CI 配置，不是本次实测；
- 未在 Windows 或 CI runner 上复测；本页的空 home 数字（31.4–38.5s）是**本机**的，
  不能直接当作 CI 墙钟；
- 真实 home 的读取发生在本次实验里；没有逐一审计是否有测试写入该 home；
- 未做逐用例的覆盖率归因（无法回答"删掉这个测试会丢哪条行为"），所以"淘汰"结论
  只基于代码与断言的阅读，不是 mutations/差分覆盖；
- 未测产品侧关账扫描的端到端耗时（只从测试路径与调用链推断）。

## 9. 第二遍复核改了什么

- 第一版只有一次真实 home / 一次空 home；第二遍按相反顺序各再跑一次，发现比值是
  3–5× 而非固定 5×，并把所有引用改成区间。
- 第一版把两个热点用例的总和写成 280s / 56%（单次）；第二遍给出 210–280s /
  49–56% 的区间。
- 第二遍从 `writeTrace` 追到 `freezeTraceSummary` → 关账路径，新增产品侧同因
  （§3 末）；这让"只修测试"变成一个不完整的修法。
- 第二遍读了未覆盖分支的源码，把"补分支单元"从建议降为观察项；也实测了 CLI 启动
  成本，把"下沉试点"降为触发条件。

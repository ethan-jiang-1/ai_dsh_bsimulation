---
topic: ci-red-since-dec27
intent: 0.7.4/0.7.5 之后 CI 仍红的三项失败：证据、实验与未决线索。
---

# CI 从 2026-12-27 起一直红：三项失败

最后一次绿：master run 52071239937、tag run 52071240036（2026-12-27，commit
f35ca5187）。之后 109 个提交没 push（12-28..12-31），CI 没看过。

0.7.4 的 tag CI 在 `export-dist -- --check` 判红（tsc 增量声明生成的 union
顺序；已由 0.7.5 的 `tsc -b --force` 修复，见
`../2027-01-01-release-flow-evidence-in-the-loop/2027-01-01-artifact-reproducibility.md`）。

0.7.5 的 tag CI（run 53016424867）与 master CI（53016376618）在删掉坏
vendor-build 缓存并重跑后，还剩三项：

## 1. annotated tag 在 CI checkout 里变成 lightweight

`pnpm verify --strict-warnings` 报：

```
! tag 0.7.5: lightweight tag; release tags should be annotated
```

本地 `git cat-file -t 0.7.5` = `tag`（annotated）。CI 日志（actions/checkout）：

```
git -c protocol.version=2 fetch --no-tags ... --depth=1 origin +ee9cfdfe...:refs/tags/0.7.5
 * [new ref] ee9cfdfe... -> 0.7.5
```

checkout 对 tag push 用 `--no-tags` 按 **commit sha** 拉，再在本地建一个同名
ref → 本地 tag 是 lightweight（tag object 没拉下来）。`checks/gates/release.ts`
的 `annotated = git cat-file -t <name> === 'tag'` 于是为 false → 严格警告变红。

- master 的 run 没有这个警告（branch checkout 带 annotated tag 对象）。
- 修法候选：tag ref 的 checkout 后补 `git fetch --tags --force origin`（或
  `git fetch origin refs/tags/<tag>:refs/tags/<tag> --force` 不带 --no-tags），
  或在 gate 里对 `refs/tags/*` 的 `github.sha` 用 API 判 annotated。
- 注意：这属于「CI 环境把本地事实改写了」，不是 tag 真的 lightweight。

## 2. whole-client reconnect 测试（CI 才红，像 flake）

`tests/contracts/dsh-whole-client-reconnect.vitest.ts`：

```
(a) blank session matching no case stays idle with zero error banner
expected 'bound' to be 'idle'   (data-bind-state)
```

- tag rerun：1 failed / 59 tests（该文件 1 failed | 58 passed）
- master rerun：client-and-mutants job **success**（同代码）
- 本地 pre-push：`test:client:whole` 59/59 通过
- → 间歇性；具体触发条件未定（先记着，未继续挖）。

## 3. dsh-page 探针（本地可复现，确定失败）

`pnpm test:page:dsh` 现在本地也失败：

```
neither a rendered decision brief nor a Decision tab was found
directState: 这个会话还没有打开案件
```

- 16:13 UTC 本地跑过一次 **PASS**（source commit ead11576e，uiDigest
  a7107f6522e3…）；19:30/19:31 UTC 两次 FAIL，**uiDigest 完全相同**（同一份
  client 源码）→ 不是 UI 源码变了。
- 失败路径：`newSession.clicked=true` → `bind`（POST /bizsim/session/enter）
  对新建 session 返回 **200** `{run, retired:[]}` → rightSidebarOpened →
  bizsimClicked=false（两种 run 都是）→ 6.4s 等 direct brief → 空
  `directState`（no-case）→ throw。
- 通过的 16:13 run 有 `dialogDismissed/briefVisibleBeforeDismiss=true`；
  失败的 run 这两个字段不存在（根本没走到 brief）。

### 已排除的假设（本地实验）

| 假设 | 实验 | 结果 |
|---|---|---|
| lockfile peer 解析（vendor rc.4 link vs registry rc.5） | 用 56248eac1 的 lockfile（rc.5）`pnpm install --frozen-lockfile` 后跑 | 仍 FAIL → 不是它 |
| 版本号 0.7.5 引起 | 两个 package.json 改回 0.7.4 后跑 | 仍 FAIL → 不是它 |
| 等待 6.4s 太短（CI 慢） | 临时把 direct-brief 等待改成 30s | 仍 FAIL（耗时 43s）→ 不是超时 |
| Node 24.24 vs 24.23 | 本地 24.23 也失败；24.24 也复现同一 sha（先前实验） | 不是 Node |

### 未决线索（下一步）

- **stale lib 假设**：16:13 那次 PASS 之前没有 `pnpm build:pack`（export-dist
  在 16:16 才第一次重建 lib）。即 16:13 的 `lib/client.js` 可能还是 12-31 之前
  的旧构建 → PASS；之后 export-dist 重建 → FAIL。也就是说失败可能是 12-28..31
  的客户端改动带来的**真回归**，而不是环境。要确认：看 16:13 的 report 里
  有没有 12-31 新文案；或用 `git bisect` 在 f35ca5187..HEAD 上跑
  `pnpm build:pack && pnpm test:page:dsh`。
- 直接原因待查：bind 200 之后客户端仍是 no-case（`brief.noCase` /
  `no-run`）。看 `enterSession` → `workingDirectory.set` → 客户端 projection
  的 session→run 解析在哪一步断了。
- 另一个可能：`session/enter` 之后客户端需要刷新（reload）才重新读 projection；
  16:13 之前的行为可能不同。

## 复现

```sh
# dsh-page 探针（本地，确定 FAIL）
pnpm test:page:dsh

# 最新 report
cat runtime/e2e/dsh-page/report.json   # directState / bind / newSession
```

## 追加：git bisect 把 dsh-page 失败定位到 76975e50c（探针 wait 重构）

`git bisect start HEAD f35ca5187`（154 个提交，6 步），每步
`pnpm build:pack && pnpm test:page:dsh`：

| 提交 | 结果 |
|---|---|
| ef545763d | FAIL（bad） |
| 27b08b684 | FAIL（bad） |
| a7df774db | PASS（good） |
| 608eea549 | PASS（good） |
| 76975e50c | **FAIL（first bad）** |
| 89267fd5a | PASS（good） |
| 5962a572b | PASS（good） |

first bad = `76975e50c fix(e2e): replace blind sleeps with waitForCondition, fix
cockpit-shot JS syntax, and slim AGENTS.md`（2026-12-27 23:49）。它把
`probes/e2e/page-replay.ts` 的「sleep 后检查」循环换成 `waitForCondition`
（先检查、再 sleep），并改了 `cdp-harness.ts`、`cockpit-shot.ts`、`session.ts`。
**是探针/时序的回归，不是产品 UI 回归。**

追加实验：

- 在 `--new-session` 的 wait 之后补回旧的 2.5s sleep → 仍 FAIL（labels 变了：
  「历史案件」消失）。
- 30s 的 direct-brief 等待 → 仍 FAIL（已排除纯超时）。
- lockfile rc.5 / 版本 0.7.4 / Node 24.24 → 均仍 FAIL（前面已列）。

未决：在 76975e50c 内再分：把 `page-replay.ts` 回退到其父提交（保留其余文件）
跑一次；若 PASS → 问题在 page-replay 的 wait 语义（例如「先检查」把旧 sleep
的 settle 窗口吃掉了）。已知新 wait 的第一轮检查立即执行，旧循环是 sleep
在前；在 new-session 后 composer 已存在 → wait 立即通过 → 后续 bind 可能抢在
session 真正可绑定之前。需要继续验证。

## 追加：隔离到 page-replay.ts（不是 cdp-harness / session / cockpit-shot）

在 76975e50c 上，只把 `probes/e2e/page-replay.ts` 回退到其父提交（其余文件保持
76975e50c），`pnpm build:pack && pnpm test:page:dsh` → **PASS**（error null）。

→ 回归就在 page-replay.ts 的 wait 重构里，不在同提交的 cdp-harness.ts /
session.ts / cockpit-shot.ts。

下一步：在 page-replay 的 wait 变更里逐个定位。候选：`waitForCondition` 是
「先检查、后 sleep」，旧循环是「先 sleep、再检查」——第一轮立即检查会跳过
settle 窗口（例如 `--new-session` 后 composer 已存在 → wait 立即通过 → bind
抢在 session 真正可绑定之前）。注意：在 HEAD 上补回 new-session 后的 2.5s
sleep 仍 FAIL，但那是 HEAD 不是 76975e50c，需在 76975e50c 上再验。

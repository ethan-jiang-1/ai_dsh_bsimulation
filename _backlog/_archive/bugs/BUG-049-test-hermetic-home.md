---
status: 已修
opened: 2026-11-13
severity: P1
fix: test-hermetic-home
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: agent review: guard goes red at DSH_HOME=~/.dsh; pnpm test 1,124 pass/30.1s with the populated home; coverage 97.17/86.02 PASS; reporters and exit codes unchanged; no product code
---

# BUG-049: 测试套件读取开发者的 DSH home：pre-push 套件 122–157s，两个用例占一半

> 来源：[2026-11-13-test-asset-fence](../research/2026-11-13-test-asset-fence/README.md)
> 的 F1/F1b。不是产品缺陷；是测试围栏的可移植性与成本缺陷。产品侧同因另卡。

## 症状

在 `DSH_HOME` 指向真实 home（本机 43 个会话组、3,926 个日志、3.6 GB）的 shell 里：

- `pnpm test` 墙钟 **122.9–157.3s**；同一个套件、同一个空临时 home 是 **32.4–39.3s**。
  四次运行都是 1,122 pass / 0 fail。
- 两条用例各 **105.7–142.3s**：
  `tests/cli/surface.test.mjs` 的 session link/feedback/trace 一条，和
  `tests/lib/evidence/trace.test.mjs` 的 `writeTrace derives TRACE.md` 一条。
  它们合计占 JUnit 每文件耗时之和的 49–56%。
- CI 的 runner 通常没有这个 home（推断，未读 CI 日志），所以 CI 绿掩盖了本机 3–5×
  的慢，以及"测试读个人数据"这个可移植性问题。
- 至少是**读**；是否有测试在 ambient home 下写入（profile、session 链接）没有逐一
  审计。仓规要求"假设没有 `~/.dsh`"，这里正好相反。

## 根因

`writeTrace` / `traceRun` → `traceFacts` → `childSessionsForRun` →
`findWorkspaceSessions` → `sessionsRoot()` 读 `process.env.DSH_HOME`，并对 home 里
每个日志做 `summarizeSessionLog`。home 越大，这两条用例越慢。

测试侧的问题是**没有在套件级钉住环境**：

- `withHome(undefined, fn)` 只在回调内 unset；`writeTrace(runDir)` 在回调外跑，
  落回环境里的真实 home（`tests/lib/evidence/trace.test.mjs:239`）。
- `bsim()` 用 `{ ...process.env, ...env }` 起子进程；没显式传 home 的 `bsim trace`
  继承真实 home（`tests/cli/surface.test.mjs:193`）。
- 没有一条护栏断言"测试进程的 `DSH_HOME` 不是开发者的全局 home"。

## 复现

```sh
# 本机 shell 导出 DSH_HOME=~/.dsh
time pnpm test                      # 122.9–157.3s
time env DSH_HOME="$(mktemp -d)" pnpm test   # 32.4–39.3s

# 单用例：68.3s vs 0.25s
node --test --test-name-pattern="writeTrace derives" tests/lib/evidence/trace.test.mjs
env DSH_HOME="$(mktemp -d)" node --test --test-name-pattern="writeTrace derives" tests/lib/evidence/trace.test.mjs
```

## 本该红的检查

`tests/checks/test/test-home.test.mjs` 缺少“测试进程禁止落回全局 `~/.dsh`”的隔离护栏。

## 修好判据

- 永久回归: tests/checks/test/test-home.test.mjs :: a test process never runs against the developer global home

1. 在真实 home 下跑官方测试命令，墙钟不超过空 home 的 1.5×；上述两条用例各 < 1s；
   两种环境都是 1,122 pass / 0 fail。
2. `pnpm test` / `test:coverage` / `test:bilingual` 在**测试文件 spawn 之前**把
   `DSH_HOME` 指向本次运行创建的临时目录，并在结束时清理；测试文件与 `bsim`
   子进程都继承它。
3. 新增一条护栏：当 `DSH_HOME` 等于 `path.join(os.homedir(), '.dsh')` 且没有 runner
   标记时，报一条点名该 home 的失败；纯函数的负例证明它**能红**（不依赖改动本机
   环境）。直接 `node --test` 在"未设置 home"或"显式隔离 home"下仍然可用。
4. 报告器与退出码不变：JUnit 写到 `runtime/reports/test/junit.xml`，coverage 仍写
   lcov 并守住 90/85；失败仍以非零退出。
5. 不改产品代码；产品侧的全量会话扫描（关账 / trace）另卡，见研究 §7 C。

## 修复关联

- change: `test-hermetic-home`（1 个 tooling change，`skip_specs`）
- 研究：`_backlog/research/2026-11-13-test-asset-fence/test-asset-fence.md`
  的 F1 / §4 / §10

---
status: 调查中
opened: 2026-12-01
severity: P2
fix: none
---

# BUG-334: probe:eval --self-check 卡死无结论（30 小时前还是绿的）

## 症状

两次独立运行，`pnpm probe:eval -- --self-check` 均**长时间无任何输出、无结论**：

```text
$ node probes/eval/run.mjs -- --self-check      # 2026-12-01T06:45Z，5 分钟后仍无输出
$ node probes/eval/run.mjs --self-check --self-check-timeout 3000
self-check exceeded 3000ms; the run is stuck (no verdict).   # 退出码 1
```

对照：同一命令在 `runtime/logs/eval-self-check-final.log`（2026-11-30T00:23）是绿的：

```text
self-check PASS: 19 slices across 7 categories; evalSetSha=c9957e717644; replay=dsh-sdk-replay(events=15, turns=1)
```

`runtime/logs/bh-eval-selfcheck.log` 只有启动行（`$ node probes/eval/run.mjs -- --self-check`），
没有任何进度输出——即 `runSelfCheck()` 在首个 `process.stdout.write` 之前就没有返回。

采样（`sample <pid> 1`，卡住 5 分钟后）落在：
`uv_run → uv__io_poll → uv__async_io → uv__work_done →
MakeLibuvRequestCallback<uv_fs_s>::Wrapper → FileHandle::ClosePromise()::$_0::__invoke →
Builtins_AsyncFunctionAwaitResolveClosure`。

影响：这是本仓唯一的**无密钥** eval 自检口（`probes/eval/README.md` 的 `--self-check`
键控校验 + Gold/No-op 校准 + DSH replay smoke）。它卡死时，探索者拿不到任何结论，
而仓侧 `pnpm verify` / `pnpm test` 都不跑它，所以没有门禁会变红。

## 根因

**已定位并修复（探针侧）**。`runSelfCheck()` 的切片循环跑在调用方的环境里，
而本机 shell 的 `DSH_HOME=<home>`（日常全局 home）。gold 路径里的
`bsim check --gate pev` 会用 `state.session_id` 去解析会话日志，于是
`listChildSubagents` 在父会话不属于该 home 时**回退为扫描整个 sessions 根**，
并对每个候选**整份解压**日志：

- CPU profile（`--cpu-prof`，2 分钟 82120 样本）自耗前四：
  `feed`（`src/lib/session-log.mjs`）38.1%、`zlib processChunkSync` 22.8%、
  `buffer slice` 15.8%、GC 11.9% —— 即"解压 + 逐行 split/JSON.parse"，不是死等 I/O。
- 给 `fs.readFileSync` 加日志后抓到它读的是
  `<home>/sessions/--Users-bowhead-OpenSpec--/session-*.jsonl.zstd`（单文件 4.2MB）等**真实日常会话**。
- 因此耗时随"本机历史总量"增长：2026-11-30 还是绿的（当时历史小），之后变成"卡死"。

修复：`runSelfCheck()` 在切片循环期间把 `process.env.DSH_HOME` 指向切片自己的
`mkdtemp` 临时 home，结束后恢复并清理。切片是丢弃型 run，本来就不该读调用方的会话库。

证伪观察：若在 `DSH_HOME` 已指向临时空目录时仍卡死，本条根因不成立。

产品侧的**无界扫描**不在本条修复范围内，另立 BUG-335（同一触发点，契约不同）。

## 复现

```sh
cd <repo>
time node probes/eval/run.mjs -- --self-check        # 无输出、不返回
node probes/eval/run.mjs -- --self-check --self-check-timeout 5000
# → self-check exceeded 5000ms; the run is stuck (no verdict).  (rc=1；本次已加的看门狗)
```

```sh
# 复现无界扫描的规模（不依赖 eval）：让 DSH_HOME 指向真实 home，再让任一 run 解析
# 一个不属于该 home 的 session_id，观察 CPU 与读取的日志路径。
node probes/eval/run.mjs -- --self-check          # 修复前：5 分钟无结论
node probes/eval/run.mjs -- --self-check          # 修复后：4.4s，PASS 19 slices
```

修复后的实测（同一台机器、同一 shell）：

```text
[self-check] isolated DSH_HOME <tmpdir>
[self-check] 19 slices graded
[self-check] replay dsh-sdk-replay ok
self-check PASS: 19 slices across 7 categories; evalSetSha=c9957e717644; replay=dsh-sdk-replay(events=15, turns=1)
# real 0m4.4s
```

## 本该红的检查

没有：`--self-check` 自身没有任何超时/进度断言，仓侧也没有一条检查把它当输入
（`pnpm verify` 与 `pnpm test` 都不包含 `probe:eval`）。缺失面是**执行面**
（长任务的早停），不是逻辑或类型。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/probes/eval-self-check.test.mjs` :: `self-check reaches a verdict inside its budget`
  （起子进程跑 `--self-check --self-check-timeout <n>`，断言在预算内退出且 stdout 带
  `self-check PASS` 或明确的 `no verdict`，绝不出现"无输出不返回"。）
- 必须保持绿色: `--list`、`--compare`、`--case` 分支与 `probes/eval/README.md` 的命令行契约。

## 红绿证据

<!-- 已落修时补。 -->

## 修复关联

<!-- 已落修时补。 -->
